import React, { useState } from "react";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import {
  FaBrush,
  FaEraser,
  FaMagic,
  FaArrowsAlt,
  FaExpand,
  FaTimesCircle,
  FaLayerGroup,
  FaTools,
  FaChevronDown,
  FaArrowsAltH,
  FaArrowsAltV,
  FaUndoAlt,
  FaRedoAlt,
  FaSyncAlt,
  FaCompressArrowsAlt,
  FaTimes,
} from "react-icons/fa";
import { useAppStore } from "../../store/useStore";
import { DrawingTool, Layer } from "../../store/types";
import { WindowControls } from "./WindowControls";
import { cargarPngEnCapa, isTauri, moverCapa } from "../../services/tauriService";
import { hasActiveSelection } from "../../services/selectionService";
import {
  StudioSegmentedControl,
  type StudioSegmentedOption,
} from "../Toolbar/primitives/brushPrimitives";

type UtilityTransformKind =
  | "flip-h"
  | "flip-v"
  | "rotate-ccw"
  | "rotate-cw"
  | "rotate-180";

type UtilityScope = "canvas" | "layer";

const UTILITY_SCOPE_OPTIONS: readonly StudioSegmentedOption<UtilityScope>[] = [
  { value: "canvas", label: "Lienzo" },
  { value: "layer", label: "Capa activa" },
];

const tools: {
  id: DrawingTool;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  shortcut: string;
}[] = [
  { id: "brush", name: "Brush", icon: FaBrush, shortcut: "B" },
  { id: "eraser", name: "Eraser", icon: FaEraser, shortcut: "E" },
  { id: "wand", name: "Wand", icon: FaMagic, shortcut: "W" },
  { id: "move", name: "Move", icon: FaArrowsAlt, shortcut: "M" },
  { id: "transform", name: "Transform", icon: FaExpand, shortcut: "" },
];

export const TitleBar: React.FC = () => {
  const isCanvasInitialized = useAppStore((state) => state.isCanvasInitialized);
  const isLayerPanelOpen = useAppStore((state) => state.isLayerPanelOpen);
  const toggleLayerPanel = useAppStore((state) => state.toggleLayerPanel);
  const setIsAIModalOpen = useAppStore((state) => state.setIsAIModalOpen);
  const settings = useAppStore((state) => state.settings);
  const setSettings = useAppStore((state) => state.setSettings);
  const resetCamera = useAppStore((state) => state.resetCamera);
  const layers = useAppStore((state) => state.layers);
  const activeLayerId = useAppStore((state) => state.activeLayerId);

  const [utilsOpen, setUtilsOpen] = useState(false);
  const [scope, setScope] = useState<UtilityScope>("canvas");
  const [isApplying, setIsApplying] = useState(false);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const isLayerTargetBlocked =
    scope === "layer" && (!activeLayer || activeLayer.locked);

  const handleDeselect = () => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", { ctrlKey: true, key: "d" })
    );
  };

  const handleCenterCanvas = () => {
    const canvasEl = document.querySelector("canvas");
    const w = canvasEl ? canvasEl.clientWidth : window.innerWidth;
    const h = canvasEl ? canvasEl.clientHeight : window.innerHeight;
    resetCamera(w, h);
  };

  const applyCanvasUtility = async (kind: UtilityTransformKind) => {
    if (isApplying) return;

    const initialState = useAppStore.getState();
    const { width, height } = initialState.canvasSize;
    if (width <= 0 || height <= 0 || initialState.layers.length === 0) return;

    if (scope === "layer") {
      const targetLayer = initialState.layers.find(
        (l) => l.id === initialState.activeLayerId
      );
      if (!targetLayer || targetLayer.locked) return;
    }

    const targetIds =
      scope === "layer"
        ? new Set(initialState.activeLayerId ? [initialState.activeLayerId] : [])
        : new Set(initialState.layers.map((l) => l.id));

    if (targetIds.size === 0) return;

    setIsApplying(true);
    try {
      if (hasActiveSelection()) {
        await initialState.clearSelection();
      }

      const currentState = useAppStore.getState();
      const updatedMap = new Map<string, Layer>();

      for (const layer of currentState.layers) {
        if (!targetIds.has(layer.id)) continue;

        const result = new OffscreenCanvas(width, height);
        const ctx = result.getContext("2d");
        if (!ctx) continue;

        ctx.save();
        switch (kind) {
          case "flip-h":
            ctx.translate(width, 0);
            ctx.scale(-1, 1);
            break;
          case "flip-v":
            ctx.translate(0, height);
            ctx.scale(1, -1);
            break;
          case "rotate-ccw":
            ctx.translate(width / 2, height / 2);
            ctx.rotate(-Math.PI / 2);
            ctx.translate(-width / 2, -height / 2);
            break;
          case "rotate-cw":
            ctx.translate(width / 2, height / 2);
            ctx.rotate(Math.PI / 2);
            ctx.translate(-width / 2, -height / 2);
            break;
          case "rotate-180":
            ctx.translate(width / 2, height / 2);
            ctx.rotate(Math.PI);
            ctx.translate(-width / 2, -height / 2);
            break;
        }
        ctx.drawImage(layer.buffer, layer.x || 0, layer.y || 0);
        ctx.restore();

        if (isTauri()) {
          const blob = await result.convertToBlob({ type: "image/png" });
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const resLoad = await cargarPngEnCapa(layer.id, bytes);
          if (!resLoad.success) {
            console.error(
              `Útiles: error al sincronizar capa ${layer.id}:`,
              resLoad.error
            );
            continue;
          }
          const resMove = await moverCapa(layer.id, 0, 0);
          if (!resMove.success) {
            console.error(
              `Útiles: error al restablecer offset ${layer.id}:`,
              resMove.error
            );
          }
        }

        updatedMap.set(layer.id, {
          ...layer,
          buffer: result,
          x: 0,
          y: 0,
        });
      }

      if (updatedMap.size > 0) {
        const latest = useAppStore.getState();
        latest.setLayers(
          latest.layers.map((l) => updatedMap.get(l.id) ?? l)
        );
        latest.forceRender();
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="app-titlebar h-12 w-full bg-neutral-900 border-b border-neutral-800 flex items-center justify-between select-none shrink-0 z-50 text-neutral-300"
    >
      {/* Sección Izquierda: Branding BRICK.DRAW */}
      <div data-tauri-drag-region className="flex items-center gap-3 px-4 h-full shrink-0">
        <span
          data-tauri-drag-region
          className="text-xs font-mono text-neutral-500 uppercase tracking-widest font-bold"
        >
          BRICK.DRAW
        </span>
      </div>

      {/* Espaciador de arrastre izquierdo */}
      <div data-tauri-drag-region className="flex-1 h-full min-w-3" />

      {/* Sección Central: Herramientas + Útiles */}
      {isCanvasInitialized && (
        <div className="flex items-center gap-1.5 px-2 shrink-0">
          {tools.map((tool) => {
            const isActive = settings.tool === tool.id;
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setSettings({ tool: tool.id })}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer border ${
                  isActive
                    ? "bg-sky-600 border-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.35)] scale-102"
                    : "bg-neutral-800/80 border-neutral-700/60 hover:bg-neutral-700/70 text-neutral-400 hover:text-neutral-200"
                }`}
                title={tool.shortcut ? `${tool.name} (${tool.shortcut})` : tool.name}
              >
                <Icon className="text-xs shrink-0" />
                <span>{tool.name}</span>
              </button>
            );
          })}

          {/* Menú Útiles junto a Transform */}
          <Popover open={utilsOpen} onOpenChange={setUtilsOpen}>
            <PopoverTrigger
              aria-label="Útiles de lienzo y capa"
              className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                utilsOpen
                  ? "bg-sky-600/90 border-sky-400 text-white shadow-[0_0_12px_rgba(14,165,233,0.3)]"
                  : "bg-neutral-800/80 border-neutral-700/60 hover:bg-neutral-700/70 text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <FaTools className="text-[11px] shrink-0" aria-hidden="true" />
              <span>Útiles</span>
              <FaChevronDown
                className="text-[9px] opacity-75 transition-transform duration-150 group-data-[open]:rotate-180"
                aria-hidden="true"
              />
            </PopoverTrigger>

            <PopoverContent
              side="bottom"
              align="center"
              sideOffset={8}
              collisionPadding={12}
              className="z-50 w-72 rounded-2xl border border-neutral-700/90 bg-neutral-900/95 p-3.5 text-neutral-100 shadow-[0_18px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0"
            >
              <div className="mb-3 flex items-center justify-between border-b border-neutral-800/90 pb-2">
                <PopoverTitle className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  <FaTools className="text-xs" aria-hidden="true" />
                  Útiles del lienzo
                </PopoverTitle>
                <PopoverClose
                  aria-label="Cerrar útiles"
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                >
                  <FaTimes className="text-[10px]" aria-hidden="true" />
                </PopoverClose>
              </div>

              <div className="flex flex-col gap-3">
                {/* Scope Switcher */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Aplicar a
                  </span>
                  <StudioSegmentedControl
                    ariaLabel="Alcance de transformación"
                    value={scope}
                    onValueChange={setScope}
                    options={UTILITY_SCOPE_OPTIONS}
                  />
                  {isLayerTargetBlocked && (
                    <span className="text-[10px] font-medium text-amber-400">
                      {!activeLayer
                        ? "No hay capa activa seleccionada."
                        : "La capa activa está bloqueada."}
                    </span>
                  )}
                </div>

                {/* Voltear (Flip) */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Voltear
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={isApplying || isLayerTargetBlocked}
                      onClick={() => void applyCanvasUtility("flip-h")}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-3 py-2 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FaArrowsAltH className="text-sky-400 text-xs" aria-hidden="true" />
                      <span>Horizontal</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying || isLayerTargetBlocked}
                      onClick={() => void applyCanvasUtility("flip-v")}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-3 py-2 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FaArrowsAltV className="text-sky-400 text-xs" aria-hidden="true" />
                      <span>Vertical</span>
                    </button>
                  </div>
                </div>

                {/* Rotar (Rotate) */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Rotar
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={isApplying || isLayerTargetBlocked}
                      onClick={() => void applyCanvasUtility("rotate-ccw")}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-2 py-2 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FaUndoAlt className="text-indigo-400 text-[10px]" aria-hidden="true" />
                      <span>90° Izq.</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying || isLayerTargetBlocked}
                      onClick={() => void applyCanvasUtility("rotate-cw")}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-2 py-2 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FaRedoAlt className="text-indigo-400 text-[10px]" aria-hidden="true" />
                      <span>90° Der.</span>
                    </button>
                    <button
                      type="button"
                      disabled={isApplying || isLayerTargetBlocked}
                      onClick={() => void applyCanvasUtility("rotate-180")}
                      className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-2 py-2 text-[11px] font-semibold text-neutral-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <FaSyncAlt className="text-indigo-400 text-[10px]" aria-hidden="true" />
                      <span>180°</span>
                    </button>
                  </div>
                </div>

                {/* Vista / Cámara */}
                <div className="border-t border-neutral-800/90 pt-2">
                  <button
                    type="button"
                    onClick={handleCenterCanvas}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-neutral-800/90 bg-neutral-950/75 px-3 py-2 text-[11px] font-semibold text-sky-300 transition-colors hover:border-sky-500/40 hover:bg-neutral-800 hover:text-white"
                  >
                    <FaCompressArrowsAlt className="text-xs" aria-hidden="true" />
                    <span>Centrar lienzo</span>
                  </button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {(settings.tool === "wand" || settings.tool === "move") && (
            <button
              type="button"
              onClick={handleDeselect}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-950/40 text-red-400 border border-red-900/50 hover:bg-red-900/40 text-[10px] font-bold uppercase tracking-wider transition-colors ml-1 cursor-pointer"
              title="Deselect (Ctrl+D)"
            >
              <FaTimesCircle className="text-xs" />
              <span className="hidden md:inline">Deselect (Ctrl+D)</span>
            </button>
          )}
        </div>
      )}

      {/* Espaciador de arrastre derecho */}
      <div data-tauri-drag-region className="flex-1 h-full min-w-3" />

      {/* Sección Derecha: IA Engine + Paneles + Controles de Ventana */}
      <div className="flex items-center h-full shrink-0 gap-3">
        {isCanvasInitialized && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAIModalOpen(true)}
              className="flex items-center cursor-pointer gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors bg-sky-900/40 text-sky-400 hover:bg-sky-800/60 border border-sky-800/50 shadow-[0_0_10px_rgba(14,165,233,0.15)]"
            >
              <FaMagic className="text-sm" /> IA Engine
            </button>

            <button
              type="button"
              onClick={toggleLayerPanel}
              className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${
                isLayerPanelOpen
                  ? "bg-neutral-700 text-white shadow-md border border-neutral-600"
                  : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 border border-neutral-700/50"
              }`}
            >
              <FaLayerGroup className="text-sm" /> Paneles
            </button>
          </div>
        )}

        {/* Controles nativos Windows 11 */}
        <WindowControls />
      </div>
    </header>
  );
};

export default TitleBar;
