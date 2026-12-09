// src/components/CanvasSetupModal.tsx
import React, { useMemo, useState } from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
  NumberInputScrubArea,
} from "@ui-sdk/react/number-input";
import {
  FaCheck,
  FaChevronDown,
  FaDesktop,
  FaExchangeAlt,
  FaExpandArrowsAlt,
  FaFolderOpen,
  FaGithub,
  FaMinus,
  FaMobileAlt,
  FaPlus,
  FaSlidersH,
  FaSquare,
} from "react-icons/fa";
import type { IconType } from "react-icons";
import {
  StudioPillGroup,
  StudioPillItem,
  StudioTooltip,
} from "./Toolbar/primitives/brushPrimitives";

interface CanvasSize {
  width: number;
  height: number;
}

interface Props {
  onStart: (size: CanvasSize) => void;
  onImport: () => void;
}

interface CanvasPreset {
  id: string;
  name: string;
  tag: string;
  width: number;
  height: number;
  ratio: string;
  icon: IconType;
  rotateIcon?: boolean;
}

const MIN_DIMENSION = 100;
const MAX_DIMENSION = 3840;

const PRESETS: readonly CanvasPreset[] = [
  {
    id: "vertical-new",
    name: "Vertical Post",
    tag: "Feed moderno",
    width: 1080,
    height: 1440,
    ratio: "3:4",
    icon: FaMobileAlt,
  },
  {
    id: "vertical-classic",
    name: "Classic 4:5",
    tag: "Retrato editorial",
    width: 1080,
    height: 1350,
    ratio: "4:5",
    icon: FaMobileAlt,
  },
  {
    id: "stories",
    name: "Stories / Reels",
    tag: "Pantalla completa",
    width: 1080,
    height: 1920,
    ratio: "9:16",
    icon: FaMobileAlt,
  },
  {
    id: "square",
    name: "Square 1:1",
    tag: "Avatar / Portada",
    width: 1080,
    height: 1080,
    ratio: "1:1",
    icon: FaSquare,
  },
  {
    id: "horizontal",
    name: "Post Horizontal",
    tag: "Banner panorámico",
    width: 1080,
    height: 608,
    ratio: "1.91:1",
    icon: FaMobileAlt,
    rotateIcon: true,
  },
  {
    id: "fhd-landscape",
    name: "Full HD 16:9",
    tag: "Ilustración widescreen",
    width: 1920,
    height: 1080,
    ratio: "16:9",
    icon: FaDesktop,
  },
];

const clampDimension = (val: number | null, fallback = 1080): number => {
  if (val === null || Number.isNaN(val)) return fallback;
  return Math.round(Math.min(MAX_DIMENSION, Math.max(MIN_DIMENSION, val)));
};

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

const formatAspectRatio = (w: number, h: number): string => {
  const divisor = gcd(w, h);
  const rw = Math.round(w / divisor);
  const rh = Math.round(h / divisor);
  if (rw <= 24 && rh <= 24) return `${rw}:${rh}`;
  return `${(w / h).toFixed(2)}:1`;
};

export const CanvasSetupModal: React.FC<Props> = ({ onStart, onImport }) => {
  const [width, setWidth] = useState<number | null>(1080);
  const [height, setHeight] = useState<number | null>(1440);
  const [isCustomOpen, setIsCustomOpen] = useState(false);

  const safeWidth = clampDimension(width, 1080);
  const safeHeight = clampDimension(height, 1440);

  const activePresetId = useMemo(() => {
    const match = PRESETS.find(
      (p) => p.width === safeWidth && p.height === safeHeight
    );
    return match?.id ?? null;
  }, [safeWidth, safeHeight]);

  const previewMetrics = useMemo(() => {
    const maxBoxW = 148;
    const maxBoxH = 112;
    const scale = Math.min(maxBoxW / safeWidth, maxBoxH / safeHeight);
    const boxW = Math.max(24, Math.round(safeWidth * scale));
    const boxH = Math.max(24, Math.round(safeHeight * scale));
    const orientation =
      safeWidth === safeHeight
        ? "Cuadrado"
        : safeWidth > safeHeight
          ? "Horizontal"
          : "Vertical";
    const megapixels = ((safeWidth * safeHeight) / 1_000_000).toFixed(2);
    const ratioLabel =
      PRESETS.find((p) => p.id === activePresetId)?.ratio ??
      formatAspectRatio(safeWidth, safeHeight);

    return { boxW, boxH, orientation, megapixels, ratioLabel };
  }, [safeWidth, safeHeight, activePresetId]);

  const handleSelectPreset = (presetId: string | null) => {
    if (!presetId) return;
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setWidth(preset.width);
    setHeight(preset.height);
  };

  const handleSwapDimensions = () => {
    setWidth(safeHeight);
    setHeight(safeWidth);
  };

  const handleStart = () => {
    const finalW = clampDimension(width, 1080);
    const finalH = clampDimension(height, 1440);
    setWidth(finalW);
    setHeight(finalH);
    onStart({ width: finalW, height: finalH });
  };

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-hidden bg-neutral-950/95 p-4 backdrop-blur-md">
      {/* Ambient Studio Lighting */}
      <div className="pointer-events-none absolute -left-32 -top-32 z-0 h-[480px] w-[480px] rounded-full bg-sky-700/15 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 z-0 h-[560px] w-[560px] rounded-full bg-indigo-700/15 blur-[150px]" />
      <div className="pointer-events-none absolute right-10 -top-24 z-0 h-[360px] w-[360px] rounded-full bg-cyan-600/10 blur-[120px]" />

      {/* Subtle Blueprint Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(148,163,184,0.35) 1px, transparent 0)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Main Studio Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleStart();
        }}
        className="relative z-10 flex max-h-[calc(100%-1rem)] w-[min(52rem,100%)] flex-col overflow-hidden rounded-2xl border border-neutral-700/80 bg-neutral-900/95 text-neutral-100 shadow-[0_28px_80px_rgba(0,0,0,0.85)] backdrop-blur-xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-neutral-800/90 bg-neutral-950/85 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-base text-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.2)]">
              <FaExpandArrowsAlt aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-[0.16em] text-sky-300">
                NEW CANVAS · ESTUDIO
              </h2>
              <p className="mt-0.5 text-xs text-neutral-400">
                Elige un formato predefinido o ajusta las dimensiones exactas de tu lienzo.
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span className="rounded-lg border border-neutral-800 bg-neutral-900/90 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-neutral-300">
              {safeWidth} × {safeHeight} px
            </span>
            <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-sky-300">
              {previewMetrics.ratioLabel}
            </span>
          </div>
        </header>

        {/* Body */}
        <div className="custom-scrollbar flex flex-col gap-4 overflow-y-auto overflow-x-hidden p-6">
          {/* 1. Preset Gallery (6-card balanced grid with @ui-sdk StudioPillGroup) */}
          <section className="flex flex-col gap-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                Formatos rápidos
              </span>
              <span className="font-mono text-[10px] text-neutral-500 truncate">
                {activePresetId
                  ? PRESETS.find((p) => p.id === activePresetId)?.name
                  : "Medida personalizada"}
              </span>
            </div>

            <StudioPillGroup
              aria-label="Formatos de lienzo"
              value={activePresetId}
              onValueChange={handleSelectPreset}
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
            >
              {PRESETS.map((preset) => {
                const Icon = preset.icon;
                return (
                  <StudioPillItem
                    key={preset.id}
                    value={preset.id}
                    className="group flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-neutral-800/90 bg-neutral-950/65 p-3.5 text-left transition-all hover:border-neutral-700 hover:bg-neutral-800/75 data-[checked]:border-sky-400/60 data-[checked]:bg-gradient-to-br data-[checked]:from-sky-500/15 data-[checked]:to-indigo-500/15 data-[checked]:shadow-[0_0_20px_rgba(56,189,248,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900/90 text-base text-neutral-400 transition-colors group-hover:text-neutral-200 group-data-[checked]:border-sky-400/40 group-data-[checked]:bg-sky-500/15 group-data-[checked]:text-sky-300">
                      <Icon
                        className={preset.rotateIcon ? "rotate-90" : undefined}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-neutral-200 group-data-[checked]:text-sky-200">
                        {preset.name}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-neutral-400">
                        {preset.width}×{preset.height}
                        <span className="ml-1.5 text-neutral-500">
                          ({preset.ratio})
                        </span>
                      </div>
                    </div>
                  </StudioPillItem>
                );
              })}
            </StudioPillGroup>
          </section>

          {/* 2. Collapsible Custom Dimensions & Proportional Preview */}
          <Collapsible
            open={isCustomOpen}
            onOpenChange={setIsCustomOpen}
            className="min-w-0 overflow-hidden rounded-2xl border border-neutral-800/90 bg-neutral-950/60"
          >
            <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-neutral-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 text-xs text-sky-400">
                  <FaSlidersH aria-hidden="true" />
                </span>
                <span className="truncate text-[11px] font-bold uppercase tracking-wider text-neutral-300">
                  Dimensiones personalizadas
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span className="rounded-md border border-neutral-800 bg-neutral-900/90 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-neutral-300">
                  {safeWidth} × {safeHeight} px · {previewMetrics.ratioLabel} ·{" "}
                  {previewMetrics.megapixels} MP
                </span>
                <FaChevronDown
                  className="text-[10px] text-neutral-500 transition-transform duration-200 group-data-[open]:rotate-180 group-hover:text-neutral-300"
                  aria-hidden="true"
                />
              </div>
            </CollapsibleTrigger>

            <CollapsiblePanel className="border-t border-neutral-800/80 p-4">
              <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[10.5rem_1fr]">
                {/* Compact Proportional Aspect-Ratio Stage */}
                <div className="flex min-w-0 flex-col items-center justify-between gap-2 rounded-xl border border-neutral-800/80 bg-neutral-900/70 p-2.5">
                  <div className="flex h-28 w-full items-center justify-center">
                    <div
                      className="relative flex items-center justify-center rounded-md border border-sky-400/60 bg-gradient-to-br from-neutral-800 via-neutral-900 to-neutral-950 shadow-[0_0_20px_rgba(56,189,248,0.16)] transition-all duration-200"
                      style={{
                        width: `${Math.round(previewMetrics.boxW * 0.85)}px`,
                        height: `${Math.round(previewMetrics.boxH * 0.85)}px`,
                      }}
                    >
                      <span className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-sky-400/15" />
                      <span className="pointer-events-none absolute inset-y-0 right-1/3 w-px bg-sky-400/15" />
                      <span className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-sky-400/15" />
                      <span className="pointer-events-none absolute inset-x-0 bottom-1/3 h-px bg-sky-400/15" />

                      <span className="rounded bg-neutral-950/80 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-300">
                        {previewMetrics.ratioLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex w-full items-center justify-between border-t border-neutral-800/80 pt-1.5 font-mono text-[10px] text-neutral-400">
                    <span>{previewMetrics.orientation}</span>
                    <span>{previewMetrics.megapixels} MP</span>
                  </div>
                </div>

                {/* Precision Dimension Controls (@ui-sdk/react/number-input) */}
                <div className="flex min-w-0 flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                      Medida exacta
                    </span>
                    <span className="truncate font-mono text-[10px] text-neutral-500">
                      {MIN_DIMENSION}–{MAX_DIMENSION} px · Arrastra etiqueta
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-col items-stretch gap-2.5 sm:flex-row sm:items-end">
                    {/* Width NumberInput */}
                    <Field className="min-w-0 flex-1">
                      <NumberInput
                        value={width}
                        onValueChange={(next) => setWidth(next)}
                        onValueCommit={(next) =>
                          setWidth(clampDimension(next, 1080))
                        }
                        min={MIN_DIMENSION}
                        max={MAX_DIMENSION}
                        step={1}
                        largeStep={100}
                        smallStep={1}
                        wheel
                        format={{ useGrouping: false, maximumFractionDigits: 0 }}
                        className="flex min-w-0 flex-col gap-1.5"
                      >
                        <NumberInputScrubArea
                          pixelsPerStep={2}
                          className="inline-flex w-fit cursor-ew-resize select-none items-center gap-1.5"
                        >
                          <FieldLabel className="cursor-ew-resize text-[10px] font-bold uppercase tracking-wider text-neutral-400 transition-colors hover:text-sky-300">
                            Ancho (PX)
                          </FieldLabel>
                        </NumberInputScrubArea>

                        <NumberInputGroup className="flex h-9 min-w-0 items-center overflow-hidden rounded-xl border border-neutral-700/80 bg-neutral-900/90 focus-within:border-sky-500/70 focus-within:ring-2 focus-within:ring-sky-500/20">
                          <NumberInputDecrement
                            aria-label="Reducir ancho"
                            className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-r border-neutral-800 text-[10px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <FaMinus aria-hidden="true" />
                          </NumberInputDecrement>
                          <NumberInputControl
                            aria-label="Ancho en píxeles"
                            className="h-full w-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-xs font-bold tabular-nums text-neutral-100 outline-none"
                          />
                          <NumberInputIncrement
                            aria-label="Aumentar ancho"
                            className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-l border-neutral-800 text-[10px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <FaPlus aria-hidden="true" />
                          </NumberInputIncrement>
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>

                    {/* Swap Orientation Button */}
                    <StudioTooltip label="Invertir ancho y alto" side="top">
                      <button
                        type="button"
                        onClick={handleSwapDimensions}
                        aria-label="Invertir ancho y alto"
                        className="flex h-9 w-full shrink-0 cursor-pointer items-center justify-center rounded-xl border border-neutral-700/80 bg-neutral-900/90 px-3 text-xs text-sky-400 transition-colors hover:border-sky-500/50 hover:bg-neutral-800 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 sm:w-9 sm:px-0"
                      >
                        <FaExchangeAlt aria-hidden="true" />
                      </button>
                    </StudioTooltip>

                    {/* Height NumberInput */}
                    <Field className="min-w-0 flex-1">
                      <NumberInput
                        value={height}
                        onValueChange={(next) => setHeight(next)}
                        onValueCommit={(next) =>
                          setHeight(clampDimension(next, 1440))
                        }
                        min={MIN_DIMENSION}
                        max={MAX_DIMENSION}
                        step={1}
                        largeStep={100}
                        smallStep={1}
                        wheel
                        format={{ useGrouping: false, maximumFractionDigits: 0 }}
                        className="flex min-w-0 flex-col gap-1.5"
                      >
                        <NumberInputScrubArea
                          pixelsPerStep={2}
                          className="inline-flex w-fit cursor-ew-resize select-none items-center gap-1.5"
                        >
                          <FieldLabel className="cursor-ew-resize text-[10px] font-bold uppercase tracking-wider text-neutral-400 transition-colors hover:text-sky-300">
                            Alto (PX)
                          </FieldLabel>
                        </NumberInputScrubArea>

                        <NumberInputGroup className="flex h-9 min-w-0 items-center overflow-hidden rounded-xl border border-neutral-700/80 bg-neutral-900/90 focus-within:border-sky-500/70 focus-within:ring-2 focus-within:ring-sky-500/20">
                          <NumberInputDecrement
                            aria-label="Reducir alto"
                            className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-r border-neutral-800 text-[10px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <FaMinus aria-hidden="true" />
                          </NumberInputDecrement>
                          <NumberInputControl
                            aria-label="Alto en píxeles"
                            className="h-full w-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-xs font-bold tabular-nums text-neutral-100 outline-none"
                          />
                          <NumberInputIncrement
                            aria-label="Aumentar alto"
                            className="flex h-full w-8 shrink-0 cursor-pointer items-center justify-center border-l border-neutral-800 text-[10px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <FaPlus aria-hidden="true" />
                          </NumberInputIncrement>
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                  </div>

                  <p className="text-[11px] leading-relaxed text-neutral-500">
                    Usa la rueda del ratón, los botones{" "}
                    <span className="font-mono text-neutral-400">− / +</span> (con{" "}
                    <span className="font-mono text-neutral-400">Shift</span>{" "}
                    avanza de 100px) o arrastra la etiqueta{" "}
                    <span className="text-neutral-400">Ancho / Alto</span>.
                  </p>
                </div>
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800/90 bg-neutral-950/90 px-6 py-4">
          <button
            type="button"
            onClick={onImport}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/90 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-sky-400 transition-all hover:border-sky-500/60 hover:bg-sky-950/30 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
          >
            <FaFolderOpen aria-hidden="true" />
            <span>OPEN PROJECT (.brick)</span>
          </button>

          <button
            type="submit"
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-all hover:from-sky-400 hover:to-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <FaCheck aria-hidden="true" />
            <span>CREATE CANVAS</span>
          </button>
        </footer>
      </form>

      {/* Bottom-Right Credits */}
      <div className="absolute bottom-4 right-6 z-10 flex select-none items-center gap-2 font-mono text-xs text-neutral-500">
        <span>brick.draw by</span>
        <a
          href="https://github.com/plynte-labs"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 font-bold text-sky-400 transition-colors hover:text-sky-300"
        >
          <FaGithub className="text-sm" aria-hidden="true" /> @plynte-labs
        </a>
      </div>
    </div>
  );
};
