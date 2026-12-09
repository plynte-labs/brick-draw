// src/components/Toolbar/LayersPanel.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '../../store/useStore';
import { useLayerManager } from '../../hooks/useLayerManager';
import { Layer } from '../../store/types';
import { isTauri, moverCapa } from '../../services/tauriService';
import {
    FaEye,
    FaEyeSlash,
    FaPlus,
    FaTrash,
    FaLock,
    FaLockOpen,
    FaGripVertical,
    FaEdit,
    FaCrosshairs,
    FaEllipsisH,
    FaLayerGroup,
} from 'react-icons/fa';
import { DndContext, closestCenter } from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
    useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    LayerFilterTabs,
    LayerFilterValue,
    StudioTooltip,
    StudioOpacitySlider,
    StudioIconToggle,
    StudioLayerPopover,
    StudioScrollArea,
} from './primitives/layerPrimitives';

// --- DEFERRED THUMBNAIL PREVIEW (FPS-SAFE) ---
const LayerThumbnail: React.FC<{ layer: Layer; isActive: boolean }> = ({
    layer,
    isActive,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const triggerRender = useAppStore((state) => state.triggerRender);

    const updatePreview = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !layer.buffer) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Subtle dark checkerboard to indicate transparency
        const size = 5;
        for (let x = 0; x < canvas.width; x += size) {
            for (let y = 0; y < canvas.height; y += size) {
                ctx.fillStyle =
                    (x / size + y / size) % 2 === 0 ? '#222226' : '#161619';
                ctx.fillRect(x, y, size, size);
            }
        }

        // Draw scaled layer buffer centered in thumbnail
        try {
            const srcW = layer.buffer.width;
            const srcH = layer.buffer.height;
            if (srcW > 0 && srcH > 0) {
                const scale = Math.min(
                    canvas.width / srcW,
                    canvas.height / srcH
                );
                const dw = Math.round(srcW * scale);
                const dh = Math.round(srcH * scale);
                const dx = Math.round((canvas.width - dw) / 2);
                const dy = Math.round((canvas.height - dh) / 2);
                ctx.drawImage(layer.buffer, dx, dy, dw, dh);
            }
        } catch {
            // Buffer in transition or uninitialized
        }
    }, [layer.buffer]);

    useEffect(() => {
        updatePreview();
        // Deferred polling every 2.5s to protect canvas FPS
        const interval = setInterval(updatePreview, 2500);
        return () => clearInterval(interval);
    }, [updatePreview]);

    // Additional debounced refresh (1s) after canvas renders
    useEffect(() => {
        const timer = setTimeout(updatePreview, 1000);
        return () => clearTimeout(timer);
    }, [triggerRender, updatePreview]);

    return (
        <div
            className={`w-10 h-10 rounded-md bg-neutral-950 overflow-hidden flex-shrink-0 relative flex items-center justify-center shadow-inner transition-all ${
                isActive
                    ? 'ring-2 ring-sky-400/80 border border-sky-300/40'
                    : 'ring-1 ring-white/5 border border-neutral-700/80'
            }`}
        >
            <canvas
                ref={canvasRef}
                width={40}
                height={40}
                className={`w-full h-full block transition-opacity ${
                    layer.visible ? 'opacity-100' : 'opacity-35'
                }`}
            />

            {(!layer.visible || layer.locked) && (
                <div className="absolute inset-0 bg-neutral-950/55 flex items-center justify-center gap-1 pointer-events-none">
                    {!layer.visible && (
                        <FaEyeSlash className="text-neutral-300 text-[11px] drop-shadow" />
                    )}
                    {layer.locked && (
                        <FaLock className="text-amber-400 text-[10px] drop-shadow" />
                    )}
                </div>
            )}
        </div>
    );
};

// --- INDIVIDUAL SORTABLE LAYER ROW ---
interface SortableLayerItemProps {
    layer: Layer;
    zIndex: number;
    isEditing: boolean;
    onStartRename: (layer: Layer) => void;
    onCancelRename: () => void;
    onCommitRename: (id: string, nextName: string) => void;
    onResetOffset: (layer: Layer) => void;
}

const SortableLayerItem: React.FC<SortableLayerItemProps> = ({
    layer,
    zIndex,
    isEditing,
    onStartRename,
    onCancelRename,
    onCommitRename,
    onResetOffset,
}) => {
    const activeLayerId = useAppStore((state) => state.activeLayerId);
    const setActiveLayer = useAppStore((state) => state.setActiveLayer);
    const toggleLayerVisibility = useAppStore(
        (state) => state.toggleLayerVisibility
    );
    const toggleLayerLock = useAppStore((state) => state.toggleLayerLock);
    const setLayerOpacity = useAppStore((state) => state.setLayerOpacity);
    const removeLayer = useAppStore((state) => state.removeLayer);

    const [editName, setEditName] = useState(layer.name);
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => {
        if (isEditing) {
            setEditName(layer.name);
        }
    }, [isEditing, layer.name]);

    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: layer.id });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 100 : 'auto',
        opacity: isDragging ? 0.72 : 1,
    };

    const isActive = activeLayerId === layer.id;
    const hasOffset = layer.x !== 0 || layer.y !== 0;
    const opacityPercent = Math.round(layer.opacity * 100);

    return (
        <div
            ref={setNodeRef}
            style={style}
            onClick={() => setActiveLayer(layer.id)}
            className={`relative w-full flex flex-col gap-1.5 pl-2.5 pr-2 py-2 rounded-xl border transition-all cursor-pointer group overflow-hidden ${
                isActive
                    ? 'bg-gradient-to-r from-sky-950/60 via-neutral-800/80 to-neutral-900/90 border-sky-500/45 shadow-[0_4px_16px_rgba(14,165,233,0.12)]'
                    : 'bg-neutral-800/40 border-neutral-800/90 hover:bg-neutral-800/70 hover:border-neutral-700/80'
            } ${layer.locked ? 'opacity-85' : ''}`}
        >
            {/* Active layer vertical neon indicator bar */}
            {isActive && (
                <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.85)]"
                />
            )}

            {/* Top Row: Grip + Visibility + Thumbnail + Name/Badges + Lock + Popover */}
            <div className="flex items-center gap-1.5 w-full min-w-0">
                <StudioTooltip label="Arrastrar para reordenar" side="left">
                    <button
                        type="button"
                        {...attributes}
                        {...listeners}
                        onClick={(e) => e.stopPropagation()}
                        className="cursor-grab active:cursor-grabbing text-neutral-600 hover:text-neutral-300 p-1 flex-shrink-0 rounded hover:bg-neutral-700/40 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
                        aria-label={`Reordenar ${layer.name}`}
                    >
                        <FaGripVertical size={10} />
                    </button>
                </StudioTooltip>

                <StudioTooltip
                    label={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                    side="top"
                >
                    <StudioIconToggle
                        pressed={layer.visible}
                        onPressedChange={() => toggleLayerVisibility(layer.id)}
                        aria-label={
                            layer.visible
                                ? `Ocultar ${layer.name}`
                                : `Mostrar ${layer.name}`
                        }
                        tone="sky"
                        className="p-1"
                    >
                        {layer.visible ? (
                            <FaEye size={12} />
                        ) : (
                            <FaEyeSlash size={12} />
                        )}
                    </StudioIconToggle>
                </StudioTooltip>

                <LayerThumbnail layer={layer} isActive={isActive} />

                <div className="flex-1 min-w-0 px-1 flex flex-col gap-0.5">
                    {isEditing ? (
                        <input
                            autoFocus
                            value={editName}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) => setEditName(e.target.value)}
                            onBlur={() => onCommitRename(layer.id, editName)}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                    onCommitRename(layer.id, editName);
                                } else if (e.key === 'Escape') {
                                    onCancelRename();
                                }
                            }}
                            aria-label="Renombrar capa"
                            className="w-full bg-neutral-950 text-sky-300 text-xs font-semibold outline-none border border-sky-500 rounded-md px-1.5 py-0.5 shadow-inner"
                        />
                    ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span
                                className={`text-[9px] font-mono font-bold px-1 py-0.2 rounded flex-shrink-0 ${
                                    isActive
                                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                        : 'bg-neutral-900/90 text-neutral-500 border border-neutral-800'
                                }`}
                            >
                                #{zIndex}
                            </span>
                            <span
                                onDoubleClick={(e) => {
                                    if (!layer.locked) {
                                        e.stopPropagation();
                                        onStartRename(layer);
                                    }
                                }}
                                className={`text-xs font-semibold truncate select-none ${
                                    isActive
                                        ? 'text-sky-200'
                                        : 'text-neutral-200'
                                } ${!layer.visible ? 'line-through text-neutral-500' : ''}`}
                                title={`${layer.name}${layer.locked ? ' (Bloqueada)' : ' (Doble clic para renombrar)'}`}
                            >
                                {layer.name}
                            </span>
                        </div>
                    )}

                    <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[9px] font-mono text-neutral-500">
                            {layer.buffer.width}×{layer.buffer.height}
                        </span>
                        {hasOffset && (
                            <span className="text-[9px] font-mono px-1 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 truncate">
                                XY: {Math.round(layer.x)},{Math.round(layer.y)}
                            </span>
                        )}
                    </div>
                </div>

                {/* Lock Toggle */}
                <StudioTooltip
                    label={
                        layer.locked ? 'Desbloquear capa' : 'Bloquear capa'
                    }
                    side="top"
                >
                    <StudioIconToggle
                        pressed={layer.locked}
                        onPressedChange={() => toggleLayerLock(layer.id)}
                        aria-label={
                            layer.locked
                                ? `Desbloquear ${layer.name}`
                                : `Bloquear ${layer.name}`
                        }
                        tone="amber"
                        className="p-1"
                    >
                        {layer.locked ? (
                            <FaLock size={10} />
                        ) : (
                            <FaLockOpen size={10} />
                        )}
                    </StudioIconToggle>
                </StudioTooltip>

                {/* Quick Layer Actions Popover */}
                <StudioLayerPopover
                    open={menuOpen}
                    onOpenChange={setMenuOpen}
                    title={layer.name}
                    description={`Capa #${zIndex} · ${opacityPercent}% · ${layer.buffer.width}×${layer.buffer.height}`}
                    trigger={
                        <button
                            type="button"
                            aria-label={`Opciones de ${layer.name}`}
                            className="p-1 rounded-md text-neutral-500 hover:text-neutral-100 hover:bg-neutral-700/70 transition-colors cursor-pointer flex-shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
                        >
                            <FaEllipsisH size={11} />
                        </button>
                    }
                >
                    <div className="flex flex-col gap-1">
                        <button
                            type="button"
                            disabled={layer.locked}
                            onClick={() => {
                                setMenuOpen(false);
                                onStartRename(layer);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-left"
                        >
                            <FaEdit className="text-sky-400 text-[11px]" />
                            <span>Renombrar capa</span>
                        </button>

                        {hasOffset && (
                            <button
                                type="button"
                                disabled={layer.locked}
                                onClick={() => {
                                    setMenuOpen(false);
                                    onResetOffset(layer);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-left"
                            >
                                <FaCrosshairs className="text-indigo-400 text-[11px]" />
                                <span>Restablecer XY (0, 0)</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                toggleLayerLock(layer.id);
                                setMenuOpen(false);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-neutral-200 hover:bg-neutral-800 transition-colors cursor-pointer text-left"
                        >
                            {layer.locked ? (
                                <FaLockOpen className="text-amber-400 text-[11px]" />
                            ) : (
                                <FaLock className="text-amber-400 text-[11px]" />
                            )}
                            <span>
                                {layer.locked
                                    ? 'Desbloquear capa'
                                    : 'Bloquear capa'}
                            </span>
                        </button>

                        {!layer.locked && (
                            <button
                                type="button"
                                onClick={() => {
                                    setMenuOpen(false);
                                    removeLayer(layer.id);
                                }}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer text-left mt-0.5 border-t border-neutral-800 pt-2"
                            >
                                <FaTrash className="text-[10px]" />
                                <span>Eliminar capa</span>
                            </button>
                        )}
                    </div>
                </StudioLayerPopover>
            </div>

            {/* Bottom Row: Per-layer Opacity Slider + Monospace Readout */}
            <div
                className="flex items-center gap-2 pl-7 pr-0.5"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
            >
                <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-500 flex-shrink-0">
                    Op
                </span>
                <StudioOpacitySlider
                    compact
                    value={opacityPercent}
                    disabled={layer.locked}
                    ariaLabel={`Opacidad de ${layer.name}`}
                    onValueChange={(nextPercent) =>
                        setLayerOpacity(layer.id, nextPercent / 100)
                    }
                />
                <span
                    className={`text-[10px] font-mono w-8 text-right flex-shrink-0 tabular-nums ${
                        isActive ? 'text-sky-300' : 'text-neutral-400'
                    }`}
                >
                    {opacityPercent}%
                </span>
            </div>
        </div>
    );
};

// --- MAIN LAYERS PANEL ---
export const LayerPanel: React.FC = () => {
    const { layers, addLayer, sensors, handleDragEnd } = useLayerManager();
    const activeLayerId = useAppStore((state) => state.activeLayerId);
    const toggleLayerVisibility = useAppStore(
        (state) => state.toggleLayerVisibility
    );
    const toggleLayerLock = useAppStore((state) => state.toggleLayerLock);
    const setLayerOpacity = useAppStore((state) => state.setLayerOpacity);
    const removeLayer = useAppStore((state) => state.removeLayer);
    const renameLayer = useAppStore((state) => state.renameLayer);
    const setLayerPosition = useAppStore((state) => state.setLayerPosition);
    const forceRender = useAppStore((state) => state.forceRender);

    const [filter, setFilter] = useState<LayerFilterValue>('all');
    const [editingId, setEditingId] = useState<string | null>(null);

    const visibleCount = layers.filter((l) => l.visible).length;
    const activeLayerIndex = layers.findIndex((l) => l.id === activeLayerId);
    const activeLayer =
        activeLayerIndex >= 0 ? layers[activeLayerIndex] : undefined;

    const displayedLayers =
        filter === 'visible' ? layers.filter((l) => l.visible) : layers;

    const handleCommitRename = (id: string, nextName: string) => {
        const trimmed = nextName.trim();
        if (trimmed.length > 0) {
            renameLayer(id, trimmed);
        }
        setEditingId(null);
    };

    const handleResetOffset = async (layer: Layer) => {
        if (layer.locked) return;
        if (isTauri()) {
            const res = await moverCapa(layer.id, 0, 0);
            if (!res.success) {
                console.error('Error al restablecer posición en Rust:', res.error);
                return;
            }
        }
        setLayerPosition(layer.id, 0, 0);
        forceRender();
    };

    const activeHasOffset =
        !!activeLayer && (activeLayer.x !== 0 || activeLayer.y !== 0);
    const activeOpacityPercent = activeLayer
        ? Math.round(activeLayer.opacity * 100)
        : 100;

    return (
        <div className="w-full h-full flex flex-col gap-2.5 select-none min-h-0 flex-1">
            {/* 1. Studio Header: Counts, Filter Primitive & Create Button */}
            <div className="flex items-center justify-between gap-2 pb-0.5 flex-shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                    <LayerFilterTabs
                        value={filter}
                        onValueChange={setFilter}
                        totalCount={layers.length}
                        visibleCount={visibleCount}
                    />
                </div>

                <StudioTooltip label="Crear nueva capa" side="left">
                    <button
                        type="button"
                        onClick={addLayer}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white text-[11px] font-semibold shadow-[0_2px_10px_rgba(14,165,233,0.3)] hover:shadow-[0_4px_14px_rgba(14,165,233,0.45)] transition-all cursor-pointer flex-shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                    >
                        <FaPlus className="text-[9px]" />
                        <span>Nueva Capa</span>
                    </button>
                </StudioTooltip>
            </div>

            {/* 2. Active Layer Master Inspector Bar */}
            {activeLayer && (
                <div className="rounded-xl bg-neutral-950/75 border border-neutral-800/90 p-2.5 flex flex-col gap-2 flex-shrink-0 shadow-inner">
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 flex-shrink-0">
                                #{activeLayerIndex + 1}
                            </span>
                            <span className="text-xs font-semibold text-neutral-100 truncate">
                                {activeLayer.name}
                            </span>
                        </div>

                        <div className="flex items-center gap-0.5 flex-shrink-0">
                            <StudioTooltip
                                label={
                                    activeLayer.visible
                                        ? 'Ocultar capa activa'
                                        : 'Mostrar capa activa'
                                }
                                side="top"
                            >
                                <StudioIconToggle
                                    pressed={activeLayer.visible}
                                    onPressedChange={() =>
                                        toggleLayerVisibility(activeLayer.id)
                                    }
                                    aria-label="Alternar visibilidad de capa activa"
                                    tone="sky"
                                    className="p-1"
                                >
                                    {activeLayer.visible ? (
                                        <FaEye size={11} />
                                    ) : (
                                        <FaEyeSlash size={11} />
                                    )}
                                </StudioIconToggle>
                            </StudioTooltip>

                            <StudioTooltip
                                label={
                                    activeLayer.locked
                                        ? 'Desbloquear capa activa'
                                        : 'Bloquear capa activa'
                                }
                                side="top"
                            >
                                <StudioIconToggle
                                    pressed={activeLayer.locked}
                                    onPressedChange={() =>
                                        toggleLayerLock(activeLayer.id)
                                    }
                                    aria-label="Alternar bloqueo de capa activa"
                                    tone="amber"
                                    className="p-1"
                                >
                                    {activeLayer.locked ? (
                                        <FaLock size={10} />
                                    ) : (
                                        <FaLockOpen size={10} />
                                    )}
                                </StudioIconToggle>
                            </StudioTooltip>

                            <StudioTooltip label="Renombrar capa" side="top">
                                <button
                                    type="button"
                                    disabled={activeLayer.locked}
                                    onClick={() => setEditingId(activeLayer.id)}
                                    aria-label="Renombrar capa activa"
                                    className="p-1 rounded-md text-neutral-400 hover:text-sky-300 hover:bg-neutral-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                >
                                    <FaEdit size={11} />
                                </button>
                            </StudioTooltip>

                            {activeHasOffset && (
                                <StudioTooltip
                                    label="Restablecer posición (0, 0)"
                                    side="top"
                                >
                                    <button
                                        type="button"
                                        disabled={activeLayer.locked}
                                        onClick={() =>
                                            handleResetOffset(activeLayer)
                                        }
                                        aria-label="Restablecer posición a 0, 0"
                                        className="p-1 rounded-md text-indigo-300 hover:text-white hover:bg-indigo-500/20 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    >
                                        <FaCrosshairs size={10} />
                                    </button>
                                </StudioTooltip>
                            )}

                            {!activeLayer.locked && (
                                <StudioTooltip
                                    label="Eliminar capa activa"
                                    side="top"
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            removeLayer(activeLayer.id)
                                        }
                                        aria-label="Eliminar capa activa"
                                        className="p-1 rounded-md text-red-400/75 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
                                    >
                                        <FaTrash size={10} />
                                    </button>
                                </StudioTooltip>
                            )}
                        </div>
                    </div>

                    {/* Master Opacity Slider */}
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 flex-shrink-0">
                            Opacidad
                        </span>
                        <StudioOpacitySlider
                            value={activeOpacityPercent}
                            disabled={activeLayer.locked}
                            ariaLabel={`Opacidad maestra de ${activeLayer.name}`}
                            onValueChange={(nextPercent) =>
                                setLayerOpacity(
                                    activeLayer.id,
                                    nextPercent / 100
                                )
                            }
                        />
                        <span className="text-[11px] font-mono font-semibold text-sky-300 w-9 text-right tabular-nums flex-shrink-0">
                            {activeOpacityPercent}%
                        </span>
                    </div>
                </div>
            )}

            {/* 3. Drag & Drop Layer Stack inside ScrollArea */}
            <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext
                    items={displayedLayers.map((l) => l.id)}
                    strategy={verticalListSortingStrategy}
                >
                    <StudioScrollArea ariaLabel="Lista de capas">
                        {displayedLayers.length > 0 ? (
                            displayedLayers.map((layer) => {
                                const zIdx =
                                    layers.findIndex((l) => l.id === layer.id) +
                                    1;
                                return (
                                    <SortableLayerItem
                                        key={layer.id}
                                        layer={layer}
                                        zIndex={zIdx}
                                        isEditing={editingId === layer.id}
                                        onStartRename={(l) => setEditingId(l.id)}
                                        onCancelRename={() => setEditingId(null)}
                                        onCommitRename={handleCommitRename}
                                        onResetOffset={handleResetOffset}
                                    />
                                );
                            })
                        ) : (
                            <div className="flex flex-col items-center justify-center gap-2 py-8 px-4 text-center rounded-xl border border-dashed border-neutral-800 bg-neutral-950/40">
                                <FaLayerGroup className="text-neutral-600 text-lg" />
                                <p className="text-[11px] text-neutral-400">
                                    {filter === 'visible'
                                        ? 'No hay capas visibles en este momento.'
                                        : 'Aún no hay capas en el lienzo.'}
                                </p>
                                {filter === 'visible' && (
                                    <button
                                        type="button"
                                        onClick={() => setFilter('all')}
                                        className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                                    >
                                        Mostrar todas las capas
                                    </button>
                                )}
                            </div>
                        )}
                    </StudioScrollArea>
                </SortableContext>
            </DndContext>
        </div>
    );
};
