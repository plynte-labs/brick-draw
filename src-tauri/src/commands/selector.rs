use std::sync::Arc;
use parking_lot::RwLock;
use tiny_skia::{BlendMode, Pixmap, PixmapPaint, PremultipliedColorU8, Transform};

use crate::state::{AppState, HistoryOp};

/// Maximum canvas dimension for flood fill — prevents OOM attacks
const MAX_FLOOD_FILL_DIMENSION: u32 = 8192;

fn color_distance(c1: PremultipliedColorU8, c2: PremultipliedColorU8) -> f32 {
    let r_diff = c1.red() as f32 - c2.red() as f32;
    let g_diff = c1.green() as f32 - c2.green() as f32;
    let b_diff = c1.blue() as f32 - c2.blue() as f32;
    let a_diff = c1.alpha() as f32 - c2.alpha() as f32;
    
    (r_diff * r_diff + g_diff * g_diff + b_diff * b_diff + a_diff * a_diff).sqrt()
}

#[tauri::command]
pub fn calcular_seleccion_varita(
    state: tauri::State<'_, Arc<RwLock<AppState>>>,
    id_capa: String,
    start_x: u32,
    start_y: u32,
    tolerancia: f32,
    modo: Option<String>,
) -> Result<Vec<u8>, String> {
    calcular_seleccion_varita_core(state.inner(), id_capa, start_x, start_y, tolerancia, modo)
}

// honest-concurrency-tests (CONC-5): plain core fn over `&Arc<RwLock<AppState>>` so tests drive it
// with a real Arc (no transmute). The `#[tauri::command]` wrapper is just the IPC boundary.
pub fn calcular_seleccion_varita_core(
    state: &Arc<RwLock<AppState>>,
    id_capa: String,
    start_x: u32,
    start_y: u32,
    tolerancia: f32,
    modo: Option<String>,
) -> Result<Vec<u8>, String> {
    let tolerancia = tolerancia.max(0.0).min(255.0);

    let (canvas_w, canvas_h, mask_pixmap) = {
        let state_lock = state.read();
        let canvas_w = state_lock.canvas_width;
        let canvas_h = state_lock.canvas_height;

        if start_x >= canvas_w || start_y >= canvas_h {
            return Err("Clic fuera del lienzo".to_string());
        }

        if canvas_w > MAX_FLOOD_FILL_DIMENSION || canvas_h > MAX_FLOOD_FILL_DIMENSION {
            return Err("Lienzo demasiado grande para selección".to_string());
        }
        
        let layer = state_lock.layers.iter().find(|l| l.id == id_capa).ok_or("Capa no encontrada")?;
        let pixmap = layer.buffer.read();

        let mut global_layer = Pixmap::new(canvas_w, canvas_h)
            .ok_or("Error reservando memoria para selección")?;
        global_layer.draw_pixmap(
            layer.x as i32, 
            layer.y as i32, 
            pixmap.as_ref(), 
            &PixmapPaint::default(), 
            Transform::identity(), 
            None
        );

        let target_color = global_layer.pixel(start_x, start_y)
            .ok_or("No se pudo leer el color del pixel")?;
        let max_distance = tolerancia * 510.0;
        
        let mut mask_pixmap = Pixmap::new(canvas_w, canvas_h)
            .ok_or("Error reservando memoria para máscara")?;
        let mut visited = vec![false; (canvas_w * canvas_h) as usize];
        let mut mask = vec![false; (canvas_w * canvas_h) as usize];
        let mut stack = Vec::with_capacity(10000);
        
        stack.push((start_x, start_y));

        while let Some((cx, cy)) = stack.pop() {
            let idx = (cy * canvas_w + cx) as usize;
            
            if visited[idx] { continue; }
            visited[idx] = true;

            if let Some(current_color) = global_layer.pixel(cx, cy) {
                if color_distance(target_color, current_color) <= max_distance {
                    mask[idx] = true;
                    
                    if cx > 0 { stack.push((cx - 1, cy)); }
                    if cx < canvas_w - 1 { stack.push((cx + 1, cy)); }
                    if cy > 0 { stack.push((cx, cy - 1)); }
                    if cy < canvas_h - 1 { stack.push((cx, cy + 1)); }
                }
            }
        }

        let pixels = mask_pixmap.pixels_mut();
        let mask_color = PremultipliedColorU8::from_rgba(255, 255, 255, 255)
            .ok_or("Error creando color de máscara")?;
        for i in 0..pixels.len() {
            if mask[i] { pixels[i] = mask_color; }
        }

        (canvas_w, canvas_h, mask_pixmap)
    };

    let (combined_mask, has_any_selection) = {
        let mut state_lock_mut = state.write();
        let prev_mask = state_lock_mut.active_selection.clone();
        let modo_str = modo.as_deref().unwrap_or("replace");

        let combined = match modo_str {
            "add" => match &prev_mask {
                Some(prev) => {
                    let mut target = Pixmap::new(canvas_w, canvas_h)
                        .ok_or_else(|| "Error reservando memoria para combinación de selección".to_string())?;
                    target.draw_pixmap(0, 0, prev.as_ref(), &PixmapPaint::default(), Transform::identity(), None);
                    target.draw_pixmap(0, 0, mask_pixmap.as_ref(), &PixmapPaint::default(), Transform::identity(), None);
                    target
                }
                None => mask_pixmap,
            },
            "subtract" => match &prev_mask {
                Some(prev) => {
                    let mut target = Pixmap::new(canvas_w, canvas_h)
                        .ok_or_else(|| "Error reservando memoria para combinación de selección".to_string())?;
                    target.draw_pixmap(0, 0, prev.as_ref(), &PixmapPaint::default(), Transform::identity(), None);
                    let sub_paint = PixmapPaint {
                        blend_mode: BlendMode::DestinationOut,
                        ..PixmapPaint::default()
                    };
                    target.draw_pixmap(0, 0, mask_pixmap.as_ref(), &sub_paint, Transform::identity(), None);
                    target
                }
                None => Pixmap::new(canvas_w, canvas_h)
                    .ok_or_else(|| "Error reservando memoria para combinación de selección".to_string())?,
            },
            _ => mask_pixmap,
        };

        let has_any_selection = combined.pixels().iter().any(|p| p.alpha() > 0);
        let next_mask = if has_any_selection {
            Some(combined.clone())
        } else {
            None
        };

        state_lock_mut.active_selection = next_mask.clone();
        state_lock_mut.history.record(HistoryOp::Selection {
            prev_mask,
            next_mask,
        });

        (combined, has_any_selection)
    };

    if !has_any_selection {
        return Ok(Vec::new());
    }

    match combined_mask.encode_png() {
        Ok(bytes) => Ok(bytes),
        Err(e) => Err(format!("Error codificando máscara: {}", e)),
    }
}

#[tauri::command]
pub fn limpiar_seleccion(
    state: tauri::State<'_, Arc<RwLock<AppState>>>,
) -> Result<(), String> {
    limpiar_seleccion_core(state.inner())
}

pub fn limpiar_seleccion_core(state: &Arc<RwLock<AppState>>) -> Result<(), String> {
    let mut state_lock = state.write();
    if state_lock.active_selection.is_some() {
        let prev_mask = state_lock.active_selection.take();
        state_lock.history.record(HistoryOp::Selection {
            prev_mask,
            next_mask: None,
        });
    }
    Ok(())
}

#[tauri::command]
pub fn obtener_seleccion_png(
    state: tauri::State<'_, Arc<RwLock<AppState>>>,
) -> Result<Option<Vec<u8>>, String> {
    obtener_seleccion_png_core(state.inner())
}

pub fn obtener_seleccion_png_core(state: &Arc<RwLock<AppState>>) -> Result<Option<Vec<u8>>, String> {
    let state_lock = state.read();
    match &state_lock.active_selection {
        Some(mask) => match mask.encode_png() {
            Ok(bytes) => Ok(Some(bytes)),
            Err(e) => Err(format!("Error codificando máscara de selección: {}", e)),
        },
        None => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::draw::{procesar_trazo_core, PuntoTrazo};
    use crate::commands::history::{deshacer_core, rehacer_core};
    use crate::commands::layers::anadir_capa_core;

    #[test]
    fn test_limpiar_seleccion_clears_and_unblocks_drawing_outside() {
        let state = Arc::new(RwLock::new(AppState::new()));
        anadir_capa_core(&state, "layer1".into(), 32, 32).unwrap();
        {
            let mut s = state.write();
            s.canvas_width = 32;
            s.canvas_height = 32;
            let mut mask = Pixmap::new(32, 32).unwrap();
            let mask_color = PremultipliedColorU8::from_rgba(255, 255, 255, 255).unwrap();
            for y in 0..16 {
                for x in 0..32 {
                    mask.pixels_mut()[(y * 32 + x) as usize] = mask_color;
                }
            }
            s.active_selection = Some(mask);
        }
        assert!(state.read().active_selection.is_some());

        limpiar_seleccion_core(&state).unwrap();
        assert!(state.read().active_selection.is_none());

        procesar_trazo_core(&state, "layer1".into(), vec![
            PuntoTrazo { x: 10.0, y: 24.0, p: 1.0 },
            PuntoTrazo { x: 20.0, y: 24.0, p: 1.0 },
        ], "brush".into(), "#ff0000".into(), 4.0, 1.0).unwrap();

        let s = state.read();
        let buf = s.layers[0].buffer.read();
        assert!(buf.pixel(15, 24).unwrap().alpha() > 0, "stroke outside old selection was drawn");

        drop(buf);
        drop(s);
        let undo = deshacer_core(&state).unwrap().unwrap();
        assert_eq!(undo.kind, "pixel");
        let undo2 = deshacer_core(&state).unwrap().unwrap();
        assert_eq!(undo2.kind, "selection");
        assert!(state.read().active_selection.is_some(), "selection is restored by undo");
    }

    #[test]
    fn test_calcular_seleccion_varita_add_and_subtract() {
        let state = Arc::new(RwLock::new(AppState::new()));
        anadir_capa_core(&state, "layer1".into(), 32, 32).unwrap();
        {
            let s = state.read();
            let mut buf = s.layers[0].buffer.write();
            for y in 0..32 {
                for x in 0..16 {
                    buf.pixels_mut()[(y * 32 + x) as usize] = PremultipliedColorU8::from_rgba(255, 0, 0, 255).unwrap();
                }
                for x in 16..32 {
                    buf.pixels_mut()[(y * 32 + x) as usize] = PremultipliedColorU8::from_rgba(0, 255, 0, 255).unwrap();
                }
            }
        }

        // 1. Select left half (red) with replace:
        let _ = calcular_seleccion_varita_core(&state, "layer1".into(), 5, 5, 0.1, Some("replace".into())).unwrap();
        {
            let s = state.read();
            let sel = s.active_selection.as_ref().unwrap();
            assert_eq!(sel.pixel(5, 5).unwrap().alpha(), 255);
            assert_eq!(sel.pixel(25, 5).unwrap().alpha(), 0);
        }

        // 2. Add right half (green) with "add":
        let _ = calcular_seleccion_varita_core(&state, "layer1".into(), 25, 5, 0.1, Some("add".into())).unwrap();
        {
            let s = state.read();
            let sel = s.active_selection.as_ref().unwrap();
            assert_eq!(sel.pixel(5, 5).unwrap().alpha(), 255, "left half preserved");
            assert_eq!(sel.pixel(25, 5).unwrap().alpha(), 255, "right half added");
        }

        // 3. Subtract left half with "subtract":
        let _ = calcular_seleccion_varita_core(&state, "layer1".into(), 5, 5, 0.1, Some("subtract".into())).unwrap();
        {
            let s = state.read();
            let sel = s.active_selection.as_ref().unwrap();
            assert_eq!(sel.pixel(5, 5).unwrap().alpha(), 0, "left half removed");
            assert_eq!(sel.pixel(25, 5).unwrap().alpha(), 255, "right half remains");
        }

        // 4. Undo restores back to added:
        deshacer_core(&state).unwrap();
        {
            let s = state.read();
            let sel = s.active_selection.as_ref().unwrap();
            assert_eq!(sel.pixel(5, 5).unwrap().alpha(), 255);
            assert_eq!(sel.pixel(25, 5).unwrap().alpha(), 255);
        }

        // 5. Redo reapplies subtraction:
        rehacer_core(&state).unwrap();
        {
            let s = state.read();
            let sel = s.active_selection.as_ref().unwrap();
            assert_eq!(sel.pixel(5, 5).unwrap().alpha(), 0);
            assert_eq!(sel.pixel(25, 5).unwrap().alpha(), 255);
        }
    }

    #[test]
    fn test_obtener_seleccion_png_and_empty() {
        let state = Arc::new(RwLock::new(AppState::new()));
        assert_eq!(obtener_seleccion_png_core(&state).unwrap(), None);

        {
            let mut s = state.write();
            s.active_selection = Some(Pixmap::new(16, 16).unwrap());
        }
        let png = obtener_seleccion_png_core(&state).unwrap();
        assert!(png.is_some());
        assert!(!png.unwrap().is_empty());
    }
}
