import { calcularSeleccionVarita } from "../../../services/tauriService";
import { applySelectionPng } from "../../../services/selectionService";
import { DrawingToolStrategy } from "./types";

export const wandTool: DrawingToolStrategy = {
  onPointerDown: async ({ state, coords, actions }) => {
    const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!activeLayer) return;

    // 🚀 AHORA USAMOS COORDENADAS GLOBALES DIRECTAMENTE
    const globalStartX = Math.round(coords.x);
    const globalStartY = Math.round(coords.y);

    // Evitamos enviar coordenadas negativas si el usuario hace clic fuera de la pantalla (por error)
    if (globalStartX < 0 || globalStartY < 0) return;

    try {
      console.log("🪄 Calculando selección de varita...");

      const { modifiers, canvasSize } = state;
      const modo = modifiers.shift ? "add" : modifiers.ctrl ? "subtract" : "replace";

      const res = await calcularSeleccionVarita(
        activeLayer.id,
        globalStartX,
        globalStartY,
        0.15,
        modo
      );
      if (!res.success) throw new Error(res.error);

      await applySelectionPng(res.data, canvasSize.width, canvasSize.height);
      actions.componerLienzo(false);
    } catch (error) {
      console.error("Error en la varita:", error);
    }
  },
  onPointerMove: () => false,
};

