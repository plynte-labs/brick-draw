// src/components/Toolbar/AIPromptModal.tsx
import { useMemo, useState } from "react";
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import {
    FaBolt,
    FaCube,
    FaEraser,
    FaExclamationTriangle,
    FaMagic,
    FaPalette,
    FaPenNib,
    FaSlidersH,
    FaSpinner,
    FaTimes,
    FaWater,
} from "react-icons/fa";
import type { IconType } from "react-icons";
import { useAppStore } from "../../store/useStore";
import { generarImagenIA } from "../../services/aiService";
import { anadirCapa, cargarPngEnCapa } from "../../services/tauriService";
import {
    StudioPillGroup,
    StudioPillItem,
    StudioSegmentedControl,
    StudioSlider,
    StudioTooltip,
    type StudioSegmentedOption,
} from "./primitives/brushPrimitives";

interface Props {
    onClose: () => void;
}

interface StylePreset {
    id: string;
    label: string;
    hint: string;
    snippet: string;
    icon: IconType;
}

type StrengthMode = "faithful" | "balanced" | "reimagine";

interface StrengthModeOption extends StudioSegmentedOption<StrengthMode> {
    strength: number;
    hint: string;
}

const MAX_PROMPT_LENGTH = 400;
const STRENGTH_MIN = 0.1;
const STRENGTH_MAX = 1.0;
const STRENGTH_STEP = 0.05;

const STYLE_PRESETS: readonly StylePreset[] = [
    {
        id: "lineart",
        label: "Entintado / Lineart",
        hint: "Trazos limpios y tinta de alto contraste",
        snippet: "clean ink lineart, crisp contours, high contrast",
        icon: FaPenNib,
    },
    {
        id: "concept",
        label: "Concept Art",
        hint: "Pincelada pictórica e iluminación atmosférica",
        snippet: "digital concept art, painterly brushwork, atmospheric lighting",
        icon: FaPalette,
    },
    {
        id: "anime",
        label: "Anime / Cel",
        hint: "Sombreado cel shading y color vibrante",
        snippet: "anime style, cel shading, vibrant clean colors",
        icon: FaBolt,
    },
    {
        id: "watercolor",
        label: "Acuarela",
        hint: "Lavados suaves y textura orgánica de papel",
        snippet: "watercolor illustration, soft pigment washes, textured paper",
        icon: FaWater,
    },
    {
        id: "render3d",
        label: "Render 3D",
        hint: "Volumen estilizado e iluminación de estudio",
        snippet: "stylized 3D render, soft studio lighting, subsurface scattering",
        icon: FaCube,
    },
];

const STRENGTH_MODES: readonly StrengthModeOption[] = [
    {
        value: "faithful",
        label: "Fiel al boceto",
        strength: 0.35,
        hint: "Respeta líneas y composición originales",
    },
    {
        value: "balanced",
        label: "Equilibrado",
        strength: 0.65,
        hint: "Balance entre el boceto e interpretación IA",
    },
    {
        value: "reimagine",
        label: "Reimaginación",
        strength: 0.85,
        hint: "Máxima libertad creativa sobre el lienzo",
    },
];

const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));

const roundTo2 = (value: number): number => Math.round(value * 100) / 100;

const escapeRegExp = (text: string): string =>
    text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getStrengthMode = (value: number): StrengthMode => {
    if (value <= 0.5) return "faithful";
    if (value <= 0.75) return "balanced";
    return "reimagine";
};

const applyStyleSnippet = (currentPrompt: string, nextSnippet: string): string => {
    let base = currentPrompt;
    for (const preset of STYLE_PRESETS) {
        const pattern = new RegExp(`(?:,\\s*)?${escapeRegExp(preset.snippet)}`, "gi");
        base = base.replace(pattern, "");
    }

    base = base
        .replace(/\s*,\s*,+/g, ", ")
        .replace(/^[\s,]+|[\s,]+$/g, "");

    if (!base) {
        return nextSnippet.slice(0, MAX_PROMPT_LENGTH);
    }

    const separator = /[.,;:]$/.test(base) ? " " : ", ";
    const combined = `${base}${separator}${nextSnippet}`;
    if (combined.length <= MAX_PROMPT_LENGTH) {
        return combined;
    }

    const availableBaseLength = MAX_PROMPT_LENGTH - nextSnippet.length - 2;
    if (availableBaseLength <= 0) {
        return nextSnippet.slice(0, MAX_PROMPT_LENGTH);
    }

    const trimmedBase = base
        .slice(0, availableBaseLength)
        .replace(/[\s,.;:]+$/, "");
    return trimmedBase ? `${trimmedBase}, ${nextSnippet}` : nextSnippet.slice(0, MAX_PROMPT_LENGTH);
};

export const AIPromptModal = ({ onClose }: Props) => {
    // 🚀 FIX: Traemos el tamaño dinámico del lienzo
    const { forceRender, canvasSize } = useAppStore();

    const [prompt, setPrompt] = useState("");
    const [strength, setStrength] = useState(0.65);
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const activeStyleId = useMemo(() => {
        const normalized = prompt.toLowerCase();
        return (
            STYLE_PRESETS.find((preset) =>
                normalized.includes(preset.snippet.toLowerCase())
            )?.id ?? null
        );
    }, [prompt]);

    const activeStrengthMode = getStrengthMode(strength);
    const activeStrengthInfo = STRENGTH_MODES.find((m) => m.value === activeStrengthMode);
    const activeStyleLabel =
        STYLE_PRESETS.find((p) => p.id === activeStyleId)?.label ?? "Libre";

    const handleGenerate = async () => {
        if (!prompt.trim() || isGenerating) return;
        setError(null);
        setIsGenerating(true);

        try {
            const imageBlob = await generarImagenIA(prompt, strength);
            const imgBitmap = await createImageBitmap(imageBlob);
            console.log(`prompt: ${prompt} \n strength: ${strength}`);
            const nuevoId = `layer-ia-${Date.now()}`;
            // 🚀 FIX: Le pasamos el ancho y alto a Rust para que reserve bien la memoria
            const resAnadir = await anadirCapa(nuevoId, canvasSize.width, canvasSize.height);
            if (!resAnadir.success) throw new Error(resAnadir.error);

            const store = useAppStore.getState();
            store.setLayers([
                ...store.layers,
                {
                    id: nuevoId,
                    name: `AI: ${prompt.substring(0, 8)}...`,
                    visible: true,
                    opacity: 1.0,
                    buffer: new OffscreenCanvas(canvasSize.width, canvasSize.height),
                    locked: false,
                    x: 0,
                    y: 0,
                },
            ]);

            store.setActiveLayer(nuevoId);

            const updatedStore = useAppStore.getState();
            const nuevaCapa = updatedStore.layers.find((l) => l.id === nuevoId);

            if (nuevaCapa) {
                const ctx = nuevaCapa.buffer.getContext("2d");
                if (ctx) {
                    // 🚀 FIX: Estiramos la imagen a las proporciones correctas elegidas por el usuario
                    ctx.drawImage(imgBitmap, 0, 0, canvasSize.width, canvasSize.height);

                    const canvasBlob = await nuevaCapa.buffer.convertToBlob({ type: "image/png" });
                    const arrayBuffer = await canvasBlob.arrayBuffer();
                    const bytesArray = new Uint8Array(arrayBuffer);

                    const resCargar = await cargarPngEnCapa(nuevoId, bytesArray);
                    if (!resCargar.success) throw new Error(resCargar.error);

                    forceRender();
                    onClose();
                }
            }
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            setError(errorMsg);
            console.error("Error en generación de IA:", err);
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <Dialog
            open={true}
            dismissible={!isGenerating}
            closeOnOutsidePress={!isGenerating}
            onOpenChange={(next) => {
                if (!next && !isGenerating) onClose();
            }}
        >
            <DialogBackdrop className="fixed inset-0 z-50 bg-neutral-950/75 backdrop-blur-sm transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />

            <DialogContent className="fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-neutral-700/90 bg-neutral-900/95 text-neutral-100 shadow-[0_24px_64px_rgba(0,0,0,0.75)] backdrop-blur-xl outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0">
                {/* Studio Header */}
                <div className="flex items-start justify-between gap-3 border-b border-neutral-800/90 bg-neutral-950/80 px-5 py-4">
                    <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-sm text-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.18)]">
                            <FaMagic aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <DialogTitle className="text-xs font-bold tracking-[0.16em] text-sky-300 uppercase">
                                    IA ENGINE · ESTUDIO GENERATIVO
                                </DialogTitle>
                                <span className="rounded-md border border-neutral-700/80 bg-neutral-900/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-neutral-300">
                                    {canvasSize.width}×{canvasSize.height}px
                                </span>
                            </div>
                            <DialogDescription className="mt-1 text-[11px] leading-snug text-neutral-400">
                                Transforma tu boceto actual en una nueva capa rasterizada mediante{" "}
                                <code className="rounded bg-neutral-900 px-1 py-0.5 font-mono text-[10px] text-neutral-300">
                                    VITE_AI_SERVER_URL
                                </code>
                                .
                            </DialogDescription>
                        </div>
                    </div>

                    <StudioTooltip
                        label={isGenerating ? "Generación en curso" : "Cerrar (Esc)"}
                        side="left"
                        disabled={isGenerating}
                    >
                        <DialogClose
                            disabled={isGenerating}
                            aria-label="Cerrar estudio IA"
                            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-neutral-800/90 bg-neutral-900/80 text-xs text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                        >
                            <FaTimes aria-hidden="true" />
                        </DialogClose>
                    </StudioTooltip>
                </div>

                {/* Studio Body */}
                <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
                    {/* Inline Error Banner */}
                    {error && (
                        <div
                            role="alert"
                            className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-100 shadow-inner"
                        >
                            <FaExclamationTriangle
                                className="mt-0.5 shrink-0 text-sm text-rose-400"
                                aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                                <p className="font-semibold text-rose-200">
                                    Error al generar la capa con IA
                                </p>
                                <p className="break-words text-[11px] leading-relaxed text-rose-200/90">
                                    {error}
                                </p>
                                <p className="text-[10px] text-rose-300/80">
                                    Verifica que el servidor esté ejecutándose y configurado en{" "}
                                    <code className="rounded bg-rose-950/90 px-1 py-0.5 font-mono text-[10px] text-rose-200">
                                        VITE_AI_SERVER_URL
                                    </code>
                                    .
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setError(null)}
                                aria-label="Descartar alerta de error"
                                className="shrink-0 cursor-pointer rounded-md p-1 text-rose-300/80 transition-colors hover:bg-rose-900/50 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70"
                            >
                                <FaTimes className="text-xs" aria-hidden="true" />
                            </button>
                        </div>
                    )}

                    {/* 1-Row Quick Style Presets (Top of Studio Body) */}
                    <section className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                                Preajustes de estilo
                            </span>
                            <span className="text-[10px] font-medium text-neutral-400">
                                {activeStyleLabel}
                            </span>
                        </div>

                        <StudioPillGroup
                            aria-label="Preajustes rápidos de estilo"
                            value={activeStyleId}
                            disabled={isGenerating}
                            onValueChange={(nextId) => {
                                if (!nextId || isGenerating) return;
                                const preset = STYLE_PRESETS.find((p) => p.id === nextId);
                                if (!preset) return;
                                setPrompt((prev) => applyStyleSnippet(prev, preset.snippet));
                            }}
                            className="grid grid-cols-5 gap-1.5"
                        >
                            {STYLE_PRESETS.map((preset) => {
                                const Icon = preset.icon;
                                return (
                                    <StudioTooltip
                                        key={preset.id}
                                        side="top"
                                        label={
                                            <div className="flex flex-col gap-0.5">
                                                <span className="font-semibold text-neutral-100">
                                                    {preset.label}
                                                </span>
                                                <span className="text-[10px] text-neutral-400">
                                                    {preset.hint}
                                                </span>
                                            </div>
                                        }
                                    >
                                        <StudioPillItem
                                            value={preset.id}
                                            aria-label={preset.label}
                                            className="flex h-9 cursor-pointer items-center justify-center rounded-lg border border-neutral-800/90 bg-neutral-900/70 text-sm text-neutral-400 transition-all hover:border-neutral-700 hover:bg-neutral-800/80 hover:text-neutral-100 data-[checked]:border-sky-400/50 data-[checked]:bg-gradient-to-r data-[checked]:from-sky-500/20 data-[checked]:to-indigo-500/20 data-[checked]:text-sky-300 data-[checked]:shadow-[0_0_12px_rgba(56,189,248,0.16)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                                        >
                                            <Icon aria-hidden="true" />
                                        </StudioPillItem>
                                    </StudioTooltip>
                                );
                            })}
                        </StudioPillGroup>
                    </section>

                    {/* Prompt Studio Field */}
                    <Field disabled={isGenerating} className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                            <FieldLabel className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Prompt (Instrucción)
                            </FieldLabel>

                            <div className="flex items-center gap-1.5">
                                <span
                                    className={`font-mono text-[10px] tabular-nums ${
                                        prompt.length >= MAX_PROMPT_LENGTH
                                            ? "text-amber-400"
                                            : "text-neutral-500"
                                    }`}
                                >
                                    {prompt.length}/{MAX_PROMPT_LENGTH}
                                </span>

                                <kbd className="rounded border border-neutral-800 bg-neutral-950/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-neutral-400">
                                    Ctrl+Enter
                                </kbd>

                                <StudioTooltip
                                    label="Limpiar prompt"
                                    side="top"
                                    disabled={isGenerating || !prompt}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setPrompt("")}
                                        disabled={isGenerating || !prompt}
                                        aria-label="Limpiar prompt"
                                        className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/90 text-[10px] text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                                    >
                                        <FaEraser aria-hidden="true" />
                                    </button>
                                </StudioTooltip>
                            </div>
                        </div>

                        <Textarea
                            value={prompt}
                            onValueChange={(val) => setPrompt(val)}
                            autoResize
                            maxLength={MAX_PROMPT_LENGTH}
                            disabled={isGenerating}
                            submitShortcut="mod+enter"
                            onSubmit={() => {
                                if (!isGenerating && prompt.trim()) {
                                    void handleGenerate();
                                }
                            }}
                            rows={3}
                            data-autofocus=""
                            placeholder="Describe la escena, iluminación, materiales y estilo visual..."
                            className="min-h-[5.5rem] max-h-44 w-full resize-none rounded-xl border border-neutral-800/90 bg-neutral-950/90 px-3.5 py-2.5 text-sm leading-relaxed text-neutral-100 placeholder:text-neutral-600 transition-colors focus:border-sky-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                        />

                        <FieldDescription className="text-[11px] text-neutral-500">
                            Describe sujeto, estilo y atmósfera; presiona{" "}
                            <span className="font-mono text-neutral-400">Ctrl+Enter</span> para
                            generar al instante.
                        </FieldDescription>
                    </Field>

                    {/* Strength / Creativity Studio */}
                    <section
                        aria-disabled={isGenerating}
                        className={`flex flex-col gap-3 rounded-2xl border border-neutral-800/90 bg-neutral-800/25 p-3.5 transition-opacity ${
                            isGenerating ? "pointer-events-none opacity-60" : ""
                        }`}
                    >
                        <StudioSlider
                            label="Fuerza / Creatividad"
                            icon={<FaSlidersH aria-hidden="true" />}
                            value={strength}
                            min={STRENGTH_MIN}
                            max={STRENGTH_MAX}
                            step={STRENGTH_STEP}
                            largeStep={0.15}
                            displayValue={`${strength.toFixed(2)} · ${Math.round(strength * 100)}%`}
                            onValueChange={(next) => {
                                if (isGenerating) return;
                                setStrength(roundTo2(clamp(next, STRENGTH_MIN, STRENGTH_MAX)));
                            }}
                            onStepDown={() => {
                                if (isGenerating) return;
                                setStrength((prev) =>
                                    roundTo2(clamp(prev - STRENGTH_STEP, STRENGTH_MIN, STRENGTH_MAX))
                                );
                            }}
                            onStepUp={() => {
                                if (isGenerating) return;
                                setStrength((prev) =>
                                    roundTo2(clamp(prev + STRENGTH_STEP, STRENGTH_MIN, STRENGTH_MAX))
                                );
                            }}
                            canStepDown={!isGenerating && strength > STRENGTH_MIN}
                            canStepUp={!isGenerating && strength < STRENGTH_MAX}
                        />

                        <StudioSegmentedControl
                            ariaLabel="Modo de fidelidad al boceto"
                            value={activeStrengthMode}
                            onValueChange={(mode) => {
                                if (isGenerating) return;
                                const selected = STRENGTH_MODES.find((m) => m.value === mode);
                                if (selected) {
                                    setStrength(selected.strength);
                                }
                            }}
                            options={STRENGTH_MODES}
                        />

                        <div className="flex items-center justify-between text-[10px] text-neutral-500">
                            <span>{activeStrengthInfo?.hint}</span>
                            <span className="font-mono text-neutral-400">
                                0.10 Fiel · 1.00 Libre
                            </span>
                        </div>
                    </section>
                </div>

                {/* Studio Footer */}
                <div className="flex items-center justify-between gap-3 border-t border-neutral-800/90 bg-neutral-950/85 px-5 py-3.5">
                    <span className="text-[11px] text-neutral-500">
                        {isGenerating ? "Procesando imagen en el servidor IA..." : "Se creará como nueva capa activa"}
                    </span>

                    <div className="flex items-center gap-2.5">
                        <DialogClose
                            disabled={isGenerating}
                            className="cursor-pointer rounded-xl border border-neutral-800 bg-neutral-900/90 px-4 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70"
                        >
                            Cancelar
                        </DialogClose>

                        <button
                            type="button"
                            onClick={() => void handleGenerate()}
                            disabled={isGenerating || !prompt.trim()}
                            className={`flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                                isGenerating || !prompt.trim()
                                    ? "cursor-not-allowed border border-neutral-800 bg-neutral-800/80 text-neutral-500"
                                    : "cursor-pointer bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-[0_0_20px_rgba(56,189,248,0.3)] hover:from-sky-400 hover:to-indigo-400"
                            }`}
                        >
                            {isGenerating ? (
                                <>
                                    <FaSpinner className="animate-spin" aria-hidden="true" />
                                    Generando...
                                </>
                            ) : (
                                <>
                                    <FaMagic aria-hidden="true" />
                                    Generar Capa IA
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};
