import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerEyeDropper,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from '@ui-sdk/react/color-picker';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover';
import {
  FaChevronDown,
  FaCrosshairs,
  FaEyeDropper,
  FaHighlighter,
  FaPencilAlt,
  FaPenNib,
  FaSprayCan,
} from 'react-icons/fa';
import type { IconType } from 'react-icons';
import { MdGesture, MdOpacity, MdTimeline } from 'react-icons/md';
import { useAppStore } from '../../store/useStore';
import { BrushSettings } from '../../store/types';
import {
  PRESSURE_CURVE_PRESETS,
  PressureCurvePreset,
} from '../../hooks/engine/pressureCurve';
import {
  StudioPillGroup,
  StudioPillItem,
  StudioSegmentedControl,
  StudioSegmentedOption,
  StudioSlider,
  StudioTooltip,
} from './primitives/brushPrimitives';

interface BrushPreset {
  id: string;
  label: string;
  hint: string;
  icon: IconType;
  size: number;
  opacity: number;
  smoothing: number;
  pressureCurve: PressureCurvePreset;
}

const BRUSH_PRESETS: readonly BrushPreset[] = [
  {
    id: 'boceto',
    label: 'Boceto',
    hint: 'Trazo ligero y expresivo',
    icon: FaPencilAlt,
    size: 6,
    opacity: 0.65,
    smoothing: 0.25,
    pressureCurve: 'soft',
  },
  {
    id: 'entintado',
    label: 'Entintado',
    hint: 'Línea firme y estabilizada',
    icon: FaPenNib,
    size: 12,
    opacity: 1.0,
    smoothing: 0.85,
    pressureCurve: 'hard',
  },
  {
    id: 'aerografo',
    label: 'Aerógrafo',
    hint: 'Difuminado amplio y suave',
    icon: FaSprayCan,
    size: 65,
    opacity: 0.35,
    smoothing: 0.55,
    pressureCurve: 'soft',
  },
  {
    id: 'marcador',
    label: 'Marcador',
    hint: 'Cobertura sólida equilibrada',
    icon: FaHighlighter,
    size: 28,
    opacity: 0.85,
    smoothing: 0.45,
    pressureCurve: 'linear',
  },
  {
    id: 'precision',
    label: 'Precisión',
    hint: 'Detalle fino sin retardo',
    icon: FaCrosshairs,
    size: 2,
    opacity: 1.0,
    smoothing: 0.15,
    pressureCurve: 'hard',
  },
];

const QUICK_CALIBERS = [2, 8, 20, 50, 100] as const;

const STUDIO_SWATCHES = [
  '#f8fafc',
  '#94a3b8',
  '#1e293b',
  '#09090b',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#38bdf8',
  '#6366f1',
  '#ec4899',
] as const;

const PRESSURE_CURVE_OPTIONS: readonly StudioSegmentedOption<PressureCurvePreset>[] =
  [
    { value: 'linear', label: 'Lineal' },
    { value: 'soft', label: 'Suave' },
    { value: 'hard', label: 'Dura' },
  ];

const PRESSURE_CURVE_CAPTIONS: Record<PressureCurvePreset, string> = {
  linear: 'Respuesta 1:1 directa entre lápiz y grosor.',
  soft: 'Alta sensibilidad: el trazo abre rápido con toque suave.',
  hard: 'Control firme: exige mayor presión para ensanchar.',
};

const PRESSURE_CURVE_LABELS: Record<PressureCurvePreset, string> = {
  linear: 'Lineal',
  soft: 'Suave',
  hard: 'Dura',
};

const clamp = (val: number, min: number, max: number) =>
  Math.min(max, Math.max(min, val));

const roundTo2 = (val: number) => Math.round(val * 100) / 100;

export const PropertySliders: React.FC = () => {
  const color = useAppStore((s) => s.settings.color);
  const size = useAppStore((s) => s.settings.size);
  const opacity = useAppStore((s) => s.settings.opacity);
  const smoothing = useAppStore((s) => s.settings.smoothing);
  const pressureCurve = useAppStore((s) => s.settings.pressureCurve);
  const setSettings = useAppStore((s) => s.setSettings);

  const [localColor, setLocalColor] = useState(color);
  const [recentColors, setRecentColors] = useState<string[]>([
    '#e8cdbb',
    '#38bdf8',
    '#6366f1',
    '#ec4899',
  ]);
  const rafColorRef = useRef<number | null>(null);
  const rafSliderRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalColor(color);
  }, [color]);

  useEffect(() => {
    return () => {
      if (rafColorRef.current) cancelAnimationFrame(rafColorRef.current);
      if (rafSliderRef.current) cancelAnimationFrame(rafSliderRef.current);
    };
  }, []);

  const handleColorChange = (newColor: string) => {
    setLocalColor(newColor);
    if (rafColorRef.current) cancelAnimationFrame(rafColorRef.current);
    rafColorRef.current = requestAnimationFrame(() => {
      setSettings({ color: newColor });
    });
  };

  const recordRecentColor = (hex: string) => {
    const normalized = hex.trim().toLowerCase();
    if (!normalized.startsWith('#')) return;
    setRecentColors((prev) => {
      const filtered = prev.filter((c) => c.toLowerCase() !== normalized);
      return [normalized, ...filtered].slice(0, 6);
    });
  };

  const scheduleSettingsUpdate = (partial: Partial<BrushSettings>) => {
    if (rafSliderRef.current) cancelAnimationFrame(rafSliderRef.current);
    rafSliderRef.current = requestAnimationFrame(() => {
      setSettings(partial);
    });
  };

  const activePresetId = useMemo(() => {
    const match = BRUSH_PRESETS.find(
      (p) =>
        p.size === size &&
        Math.abs(p.opacity - opacity) < 0.015 &&
        Math.abs(p.smoothing - smoothing) < 0.015 &&
        p.pressureCurve === pressureCurve
    );
    return match?.id ?? null;
  }, [size, opacity, smoothing, pressureCurve]);

  const activeQuickCaliber = useMemo(() => {
    return QUICK_CALIBERS.includes(size as (typeof QUICK_CALIBERS)[number])
      ? String(size)
      : null;
  }, [size]);

  const curveGeometry = useMemo(() => {
    const cp = PRESSURE_CURVE_PRESETS[pressureCurve];
    const x0 = 6;
    const y0 = 50;
    const x3 = 50;
    const y3 = 6;
    const span = x3 - x0;
    const cx1 = x0 + cp.x1 * span;
    const cy1 = y0 - cp.y1 * span;
    const cx2 = x0 + cp.x2 * span;
    const cy2 = y0 - cp.y2 * span;
    return {
      path: `M ${x0} ${y0} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x3} ${y3}`,
      areaPath: `M ${x0} ${y0} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x3} ${y3} L ${x3} ${y0} Z`,
      cx1,
      cy1,
      cx2,
      cy2,
    };
  }, [pressureCurve]);

  const opacityPercent = Math.round(opacity * 100);
  const smoothingPercent = Math.round(smoothing * 100);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Brush Presets Bar (1-row React Icons + Hover Info) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            Preajustes
          </span>
          <span className="text-[10px] font-medium text-neutral-500">
            {activePresetId
              ? BRUSH_PRESETS.find((p) => p.id === activePresetId)?.label
              : 'Personalizado'}
          </span>
        </div>

        <StudioPillGroup
          aria-label="Preajustes de pincel"
          value={activePresetId}
          onValueChange={(nextId) => {
            const preset = BRUSH_PRESETS.find((p) => p.id === nextId);
            if (!preset) return;
            setSettings({
              size: preset.size,
              opacity: preset.opacity,
              smoothing: preset.smoothing,
              pressureCurve: preset.pressureCurve,
            });
          }}
          className="grid grid-cols-5 gap-1.5"
        >
          {BRUSH_PRESETS.map((preset) => {
            const Icon = preset.icon;
            return (
              <StudioTooltip
                key={preset.id}
                side="top"
                label={
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-neutral-100">
                        {preset.label}
                      </span>
                      <span className="font-mono text-[10px] text-sky-300">
                        {preset.size}px · {Math.round(preset.opacity * 100)}%
                      </span>
                    </div>
                    <span className="text-[10px] text-neutral-400">
                      {preset.hint} · {PRESSURE_CURVE_LABELS[preset.pressureCurve]}
                    </span>
                  </div>
                }
              >
                <StudioPillItem
                  value={preset.id}
                  aria-label={preset.label}
                  className="flex h-9 cursor-pointer items-center justify-center rounded-lg border border-neutral-800/90 bg-neutral-900/70 text-sm text-neutral-400 transition-all hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100 data-[checked]:border-sky-400/50 data-[checked]:bg-gradient-to-r data-[checked]:from-sky-500/20 data-[checked]:to-indigo-500/20 data-[checked]:text-sky-300 data-[checked]:shadow-[0_0_12px_rgba(56,189,248,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                >
                  <Icon aria-hidden="true" />
                </StudioPillItem>
              </StudioTooltip>
            );
          })}
        </StudioPillGroup>
      </section>

      {/* 3. Pigment / Color Studio */}
      <section className="flex flex-col gap-2.5 rounded-2xl border border-neutral-800/90 bg-neutral-800/25 p-3.5">
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Pigmento
          </label>
          <span className="font-mono text-[10px] font-medium text-neutral-500">
            HSV · HEX
          </span>
        </div>

        <ColorPicker
          aria-label="Selector de pigmento"
          space="hsv"
          format="hex"
          value={localColor}
          onValueChange={(next) => handleColorChange(next)}
          onValueCommit={(committed) => recordRecentColor(committed)}
        >
          <Popover>
            <PopoverTrigger className="group flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-neutral-700/80 bg-neutral-950/75 p-2 transition-colors hover:border-sky-500/40 hover:bg-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70">
              <div className="flex items-center gap-2.5">
                <ColorPickerSwatch
                  className="h-7 w-7 shrink-0 rounded-lg border border-white/20 shadow-inner"
                  style={{ background: 'var(--color-picker-color)' }}
                />
                <div className="flex flex-col items-start">
                  <span className="font-mono text-xs font-bold tracking-wide text-neutral-100">
                    {localColor.toUpperCase()}
                  </span>
                  <span className="text-[9px] font-medium text-neutral-500">
                    Abrir paleta de estudio
                  </span>
                </div>
              </div>
              <FaChevronDown
                className="mr-1 text-[10px] text-neutral-500 transition-transform group-data-[open]:rotate-180 group-hover:text-neutral-300"
                aria-hidden="true"
              />
            </PopoverTrigger>

            <PopoverContent
              side="right"
              align="start"
              sideOffset={12}
              collisionPadding={12}
              className="z-50 w-64 rounded-2xl border border-neutral-700/90 bg-neutral-900/95 p-3.5 shadow-2xl backdrop-blur-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0"
            >
              <PopoverTitle className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                Pigmento de estudio
              </PopoverTitle>
              <PopoverDescription className="mb-3 text-[11px] text-neutral-400">
                Ajusta tono, saturación y valor o elige una muestra.
              </PopoverDescription>

              <div className="flex flex-col gap-3">
                <ColorPickerArea
                  className="relative h-36 w-full cursor-crosshair overflow-hidden rounded-xl border border-neutral-700/80 shadow-inner"
                  style={{ background: 'var(--color-area-background)' }}
                >
                  <ColorPickerAreaThumb
                    aria-label="Saturación y brillo"
                    className="h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_2px_6px_rgba(0,0,0,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    style={{ background: 'var(--color-picker-color)' }}
                  />
                </ColorPickerArea>

                <ColorPickerSlider
                  channel="hue"
                  className="relative h-3.5 w-full cursor-pointer rounded-full border border-neutral-700/80"
                  style={{ background: 'var(--color-slider-background)' }}
                >
                  <ColorPickerSliderThumb
                    aria-label="Matiz"
                    className="top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-neutral-900 shadow-[0_1px_4px_rgba(0,0,0,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    style={{ background: 'var(--color-picker-color)' }}
                  />
                </ColorPickerSlider>

                <div className="flex items-center gap-2">
                  <ColorPickerSwatch
                    className="h-8 w-8 shrink-0 rounded-lg border border-white/15"
                    style={{ background: 'var(--color-picker-color)' }}
                  />
                  <ColorPickerInput
                    aria-label="Código hexadecimal"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-neutral-700/90 bg-neutral-950/90 px-2.5 font-mono text-xs uppercase text-neutral-100 outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50"
                  />
                  <ColorPickerEyeDropper
                    aria-label="Cuentagotas de pantalla"
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-neutral-700/90 bg-neutral-950/90 text-xs text-neutral-300 transition-colors hover:border-sky-500/50 hover:text-sky-300 data-[unsupported]:hidden"
                  >
                    <FaEyeDropper aria-hidden="true" />
                  </ColorPickerEyeDropper>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Paleta curada
                  </span>
                  <ColorPickerSwatches
                    aria-label="Paleta de artista"
                    className="grid grid-cols-6 gap-1.5"
                  >
                    {STUDIO_SWATCHES.map((swatch) => (
                      <ColorPickerSwatchItem
                        key={swatch}
                        value={swatch}
                        className="h-6 w-full cursor-pointer rounded-md border border-white/15 transition-transform hover:scale-105 data-[selected]:ring-2 data-[selected]:ring-sky-400 data-[selected]:ring-offset-1 data-[selected]:ring-offset-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        style={{ background: 'var(--color-picker-color)' }}
                      />
                    ))}
                  </ColorPickerSwatches>
                </div>

                {recentColors.length > 0 && (
                  <div className="flex flex-col gap-1.5 border-t border-neutral-800 pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                      Recientes
                    </span>
                    <div className="flex items-center gap-1.5">
                      {recentColors.map((recent) => {
                        const isCurrent =
                          recent.toLowerCase() === localColor.toLowerCase();
                        return (
                          <button
                            key={recent}
                            type="button"
                            aria-label={`Usar color reciente ${recent}`}
                            onClick={() => handleColorChange(recent)}
                            className={`h-5 w-5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                              isCurrent
                                ? 'border-sky-400 ring-2 ring-sky-400/50'
                                : 'border-white/20'
                            }`}
                            style={{ backgroundColor: recent }}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </ColorPicker>

        {/* Quick Recent Color Strip */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-500">
            Rápidos
          </span>
          <div className="flex items-center gap-1">
            {recentColors.slice(0, 5).map((recent) => {
              const active = recent.toLowerCase() === localColor.toLowerCase();
              return (
                <StudioTooltip key={recent} label={recent.toUpperCase()} side="top">
                  <button
                    type="button"
                    aria-label={`Color rápido ${recent}`}
                    onClick={() => handleColorChange(recent)}
                    className={`h-4 w-4 cursor-pointer rounded-full border transition-transform hover:scale-115 ${
                      active
                        ? 'border-white ring-2 ring-sky-400/60'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: recent }}
                  />
                </StudioTooltip>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Precision Sliders (Calibre, Opacidad, Suavizado) */}
      <section className="flex flex-col gap-5 rounded-2xl border border-neutral-800/90 bg-neutral-800/25 p-3.5">
        <StudioSlider
          label="Calibre"
          value={size}
          min={1}
          max={150}
          step={1}
          largeStep={10}
          displayValue={`${size}px`}
          onValueChange={(next) => scheduleSettingsUpdate({ size: next })}
          onStepDown={() => setSettings({ size: clamp(size - 1, 1, 150) })}
          onStepUp={() => setSettings({ size: clamp(size + 1, 1, 150) })}
          canStepDown={size > 1}
          canStepUp={size < 150}
        >
          <StudioPillGroup
            aria-label="Calibres rápidos"
            value={activeQuickCaliber}
            onValueChange={(next) => {
              if (next) setSettings({ size: parseInt(next, 10) });
            }}
            className="grid grid-cols-5 gap-1 pt-0.5"
          >
            {QUICK_CALIBERS.map((caliber) => (
              <StudioPillItem
                key={caliber}
                value={String(caliber)}
                className="cursor-pointer rounded-md border border-neutral-800 bg-neutral-950/75 py-1 text-center font-mono text-[10px] font-semibold tabular-nums text-neutral-400 transition-colors hover:border-neutral-700 hover:text-neutral-200 data-[checked]:border-sky-400/50 data-[checked]:bg-sky-500/20 data-[checked]:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
              >
                {caliber}
              </StudioPillItem>
            ))}
          </StudioPillGroup>
        </StudioSlider>

        <StudioSlider
          label="Opacidad"
          icon={<MdOpacity aria-hidden="true" />}
          value={opacity}
          min={0.01}
          max={1}
          step={0.01}
          largeStep={0.1}
          displayValue={`${opacityPercent}%`}
          onValueChange={(next) =>
            scheduleSettingsUpdate({ opacity: roundTo2(next) })
          }
          onStepDown={() =>
            setSettings({ opacity: roundTo2(clamp(opacity - 0.05, 0.01, 1)) })
          }
          onStepUp={() =>
            setSettings({ opacity: roundTo2(clamp(opacity + 0.05, 0.01, 1)) })
          }
          canStepDown={opacity > 0.01}
          canStepUp={opacity < 1}
        />

        <StudioSlider
          label="Suavizado"
          icon={<MdTimeline aria-hidden="true" />}
          value={smoothing}
          min={0}
          max={0.95}
          step={0.05}
          largeStep={0.15}
          displayValue={`${smoothingPercent}%`}
          onValueChange={(next) =>
            scheduleSettingsUpdate({ smoothing: roundTo2(next) })
          }
          onStepDown={() =>
            setSettings({
              smoothing: roundTo2(clamp(smoothing - 0.05, 0, 0.95)),
            })
          }
          onStepUp={() =>
            setSettings({
              smoothing: roundTo2(clamp(smoothing + 0.05, 0, 0.95)),
            })
          }
          canStepDown={smoothing > 0}
          canStepUp={smoothing < 0.95}
        />
      </section>

      {/* 5. Pressure Response Curve Studio */}
      <section className="flex flex-col gap-3 rounded-2xl border border-neutral-800/90 bg-neutral-800/25 p-3.5">
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            <MdGesture className="text-xs text-sky-400/90" aria-hidden="true" />
            Curva de presión
          </label>
          <span className="rounded bg-neutral-950/80 px-1.5 py-0.5 font-mono text-[9px] uppercase text-neutral-400">
            {pressureCurve}
          </span>
        </div>

        <StudioSegmentedControl
          ariaLabel="Curva de presión"
          value={pressureCurve}
          onValueChange={(next) => setSettings({ pressureCurve: next })}
          options={PRESSURE_CURVE_OPTIONS}
        />

        <div className="flex items-center gap-3 rounded-xl border border-neutral-800/80 bg-neutral-950/75 p-2.5">
          <svg
            viewBox="0 0 56 56"
            className="h-14 w-14 shrink-0 rounded-lg border border-neutral-800/90 bg-neutral-900/90"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="pressure-curve-fill"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient
                id="pressure-curve-stroke"
                x1="0"
                y1="1"
                x2="1"
                y2="0"
              >
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
            </defs>

            {/* Subtle studio grid */}
            <line
              x1="6"
              y1="28"
              x2="50"
              y2="28"
              stroke="#262626"
              strokeWidth="1"
            />
            <line
              x1="28"
              y1="6"
              x2="28"
              y2="50"
              stroke="#262626"
              strokeWidth="1"
            />
            {/* Linear baseline reference */}
            <line
              x1="6"
              y1="50"
              x2="50"
              y2="6"
              stroke="#3f3f46"
              strokeWidth="1"
              strokeDasharray="2 2"
            />

            <path d={curveGeometry.areaPath} fill="url(#pressure-curve-fill)" />
            <path
              d={curveGeometry.path}
              fill="none"
              stroke="url(#pressure-curve-stroke)"
              strokeWidth="2.25"
              strokeLinecap="round"
            />

            {/* Bezier handles for non-linear presets */}
            {pressureCurve !== 'linear' && (
              <>
                <line
                  x1="6"
                  y1="50"
                  x2={curveGeometry.cx1}
                  y2={curveGeometry.cy1}
                  stroke="#38bdf8"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
                <line
                  x1="50"
                  y1="6"
                  x2={curveGeometry.cx2}
                  y2={curveGeometry.cy2}
                  stroke="#818cf8"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
                <circle
                  cx={curveGeometry.cx1}
                  cy={curveGeometry.cy1}
                  r="2"
                  fill="#38bdf8"
                />
                <circle
                  cx={curveGeometry.cx2}
                  cy={curveGeometry.cy2}
                  r="2"
                  fill="#818cf8"
                />
              </>
            )}

            <circle cx="6" cy="50" r="2.2" fill="#e2e8f0" />
            <circle cx="50" cy="6" r="2.2" fill="#e2e8f0" />
          </svg>

          <p className="text-[11px] leading-relaxed text-neutral-400">
            {PRESSURE_CURVE_CAPTIONS[pressureCurve]}
          </p>
        </div>
      </section>
    </div>
  );
};
