import React from 'react';
import {
    definePrimitive,
    createChange,
    createRovingFocus,
    type ChangeDetails,
} from '@ui-sdk/core';
import { createParts } from '@ui-sdk/react/primitive';
import {
    Slider,
    SliderControl,
    SliderTrack,
    SliderIndicator,
    SliderThumb,
} from '@ui-sdk/react/slider';
import {
    Tooltip,
    TooltipTrigger,
    TooltipContent,
} from '@ui-sdk/react/tooltip';
import { Toggle, ToggleIcon, type ToggleOptions } from '@ui-sdk/react/toggle';
import {
    Popover,
    PopoverTrigger,
    PopoverContent,
    PopoverTitle,
    PopoverDescription,
    PopoverClose,
} from '@ui-sdk/react/popover';
import {
    ScrollArea,
    ScrollAreaViewport,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
} from '@ui-sdk/react/scroll-area';

// ============================================================================
// 1. Custom Headless Studio Primitive: Layer Filter / View Selector
// ============================================================================

export type LayerFilterValue = 'all' | 'visible';

export interface LayerFilterOptions {
    value?: LayerFilterValue;
    defaultValue?: LayerFilterValue;
    onValueChange?: (
        value: LayerFilterValue,
        details: ChangeDetails<'item-press'>
    ) => void;
    orientation?: 'horizontal' | 'vertical';
    disabled?: boolean;
    debug?: boolean;
}

interface LayerFilterInternalState {
    value: LayerFilterValue;
    stop: string | null;
    disabled: boolean;
    orientation: 'horizontal' | 'vertical';
}

export interface LayerFilterRootState {
    value: LayerFilterValue;
    disabled: boolean;
    orientation: 'horizontal' | 'vertical';
}

export interface LayerFilterOptionProps {
    value: LayerFilterValue;
    disabled?: boolean;
}

export interface LayerFilterOptionState {
    selected: boolean;
    disabled: boolean;
}

export const layerFilterPrimitive = definePrimitive({
    name: 'layer-filter',
    options: {
        value: 'string',
        defaultValue: 'string',
        onValueChange: 'callback',
        orientation: 'string',
        disabled: 'boolean',
    },
    state: (options: LayerFilterOptions): LayerFilterInternalState => ({
        value: options.value ?? options.defaultValue ?? 'all',
        stop: null,
        disabled: !!options.disabled,
        orientation: options.orientation ?? 'horizontal',
    }),
    sync: (options: LayerFilterOptions): Partial<LayerFilterInternalState> => ({
        disabled: !!options.disabled,
        orientation: options.orientation ?? 'horizontal',
        ...(options.value === undefined ? {} : { value: options.value }),
    }),
    controlled: ['value'],
    api: (context) => {
        const change = createChange(context);
        const roving = createRovingFocus<
            LayerFilterInternalState,
            LayerFilterOptionProps
        >(context, {
            slot: 'option',
            key: 'stop',
            orientation: () => context.store.get().orientation,
            loop: () => true,
            preferred: (item) =>
                item.props.value === context.store.get().value,
            claims: (state, item) =>
                state.value === item.props.value || !item.props.disabled,
        });

        const select = (next: LayerFilterValue, event?: Event) => {
            if (context.store.get().disabled) return false;
            if (context.store.get().value === next) return false;
            return change('value', next, { reason: 'item-press', event });
        };

        return {
            select,
            roving,
        };
    },
    slots: (slot) => ({
        root: slot<{}, LayerFilterRootState>({
            props: {},
            role: 'radiogroup',
            keys: { none: 'Filter options handle arrow key navigation.' },
            attrs: (state) => ({
                'aria-orientation': state.orientation,
                'data-orientation': state.orientation,
                'data-disabled': state.disabled ? '' : undefined,
            }),
            state: (state) => ({
                value: state.value,
                disabled: state.disabled,
                orientation: state.orientation,
            }),
        }),
        option: slot<LayerFilterOptionProps, LayerFilterOptionState>({
            props: {
                value: 'string',
                disabled: 'boolean',
            },
            role: 'radio',
            focus: 'roving',
            keys: [
                'ArrowLeft',
                'ArrowRight',
                'ArrowUp',
                'ArrowDown',
                'Home',
                'End',
            ],
            press: ({ props, api, store }, event) => {
                if (!store.get().disabled && !props.disabled) {
                    api.select(props.value, event);
                }
            },
            attrs: (state, { key, props, api }) => ({
                type: 'button',
                'aria-checked': String(state.value === props.value),
                'aria-disabled':
                    state.disabled || props.disabled ? 'true' : undefined,
                'data-selected': state.value === props.value ? '' : undefined,
                'data-disabled':
                    state.disabled || props.disabled ? '' : undefined,
                tabindex: api.roving.tabIndex(state, { key, props }),
            }),
            state: (state, { props }) => ({
                selected: state.value === props.value,
                disabled: state.disabled || !!props.disabled,
            }),
            on: {
                keydown: (event, { el, api }) => {
                    if (!el) return;
                    const moved = api.roving.keydown(event, el);
                    if (moved) {
                        const target = api.roving
                            .items()
                            .find((item) => item.key === moved.key);
                        if (target && !target.props.disabled) {
                            api.select(target.props.value, event);
                        }
                    }
                },
            },
            bind: (el, part) => part.api.roving.bind(el, part),
        }),
    }),
});

export const {
    Root: LayerFilterPrimitiveRoot,
    Option: LayerFilterPrimitiveOption,
} = createParts(layerFilterPrimitive, {
    root: 'div',
    option: 'button',
});

interface LayerFilterTabsProps {
    value: LayerFilterValue;
    onValueChange: (value: LayerFilterValue) => void;
    totalCount: number;
    visibleCount: number;
}

/**
 * Studio segmented filter bar for switching between all layers and visible layers.
 */
export const LayerFilterTabs: React.FC<LayerFilterTabsProps> = ({
    value,
    onValueChange,
    totalCount,
    visibleCount,
}) => {
    return (
        <LayerFilterPrimitiveRoot
            value={value}
            onValueChange={(next) => onValueChange(next)}
            aria-label="Filtrar capas"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-neutral-950/80 border border-neutral-800/90 shadow-inner"
        >
            <LayerFilterPrimitiveOption
                value="all"
                className={(state) =>
                    `px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide transition-all cursor-pointer flex items-center gap-1 outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                        state.selected
                            ? 'bg-neutral-800 text-sky-300 shadow-sm border border-neutral-700/80'
                            : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                    }`
                }
            >
                <span>Todas</span>
                <span className="font-mono text-[9px] text-neutral-500">
                    {totalCount}
                </span>
            </LayerFilterPrimitiveOption>

            <LayerFilterPrimitiveOption
                value="visible"
                className={(state) =>
                    `px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide transition-all cursor-pointer flex items-center gap-1 outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                        state.selected
                            ? 'bg-neutral-800 text-sky-300 shadow-sm border border-neutral-700/80'
                            : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                    }`
                }
            >
                <span>Visibles</span>
                <span className="font-mono text-[9px] text-neutral-500">
                    {visibleCount}
                </span>
            </LayerFilterPrimitiveOption>
        </LayerFilterPrimitiveRoot>
    );
};

// ============================================================================
// 2. Reusable Studio Wrappers for @ui-sdk/react
// ============================================================================

interface StudioTooltipProps {
    label: string;
    shortcut?: string;
    side?: 'top' | 'right' | 'bottom' | 'left';
    align?: 'start' | 'center' | 'end';
    delay?: number;
    disabled?: boolean;
    children: React.ReactElement;
}

/**
 * Crisp dark-studio tooltip wrapping any interactive element via `render` prop
 * to avoid nested button markup.
 */
export const StudioTooltip: React.FC<StudioTooltipProps> = ({
    label,
    shortcut,
    side = 'top',
    align = 'center',
    delay = 350,
    disabled = false,
    children,
}) => {
    return (
        <Tooltip delay={delay} closeDelay={0} disabled={disabled} shortcut={shortcut}>
            <TooltipTrigger render={children} />
            <TooltipContent
                side={side}
                align={align}
                sideOffset={6}
                collisionPadding={10}
                className="z-50 px-2 py-1 rounded-md bg-neutral-950/95 text-neutral-100 border border-neutral-700/80 text-[11px] font-medium shadow-[0_6px_20px_rgba(0,0,0,0.6)] backdrop-blur-md pointer-events-none select-none data-[starting-style]:opacity-0 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:scale-95 transition-all duration-100"
            >
                <span>{label}</span>
            </TooltipContent>
        </Tooltip>
    );
};

interface StudioOpacitySliderProps {
    value: number; // 0..100
    onValueChange: (nextPercent: number) => void;
    disabled?: boolean;
    ariaLabel: string;
    compact?: boolean;
}

/**
 * Studio opacity slider built on `@ui-sdk/react/slider`.
 * Stops pointer & click propagation so `@dnd-kit/sortable` never hijacks a drag.
 */
export const StudioOpacitySlider: React.FC<StudioOpacitySliderProps> = ({
    value,
    onValueChange,
    disabled = false,
    ariaLabel,
    compact = false,
}) => {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));

    return (
        <div
            className="flex-1 min-w-0 flex items-center"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
        >
            <Slider<number>
                value={clamped}
                onValueChange={(next) => {
                    if (typeof next === 'number') {
                        onValueChange(next);
                    }
                }}
                min={0}
                max={100}
                step={1}
                disabled={disabled}
                className="w-full flex items-center"
            >
                <SliderControl
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`relative flex items-center w-full touch-none select-none ${
                        compact ? 'py-1.5' : 'py-2'
                    } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                >
                    <SliderTrack
                        className={`relative w-full rounded-full bg-neutral-900 border border-neutral-700/70 shadow-inner ${
                            compact ? 'h-1.5' : 'h-2'
                        }`}
                    >
                        <SliderIndicator
                            className={`inset-y-0 rounded-full transition-colors ${
                                disabled
                                    ? 'bg-neutral-600'
                                    : 'bg-gradient-to-r from-sky-500 to-indigo-400 shadow-[0_0_8px_rgba(56,189,248,0.35)]'
                            }`}
                        />
                        <SliderThumb
                            aria-label={ariaLabel}
                            onPointerDown={(e) => e.stopPropagation()}
                            className={`rounded-full bg-white border-2 transition-transform duration-100 ${
                                compact ? 'w-3 h-3' : 'w-3.5 h-3.5'
                            } ${
                                disabled
                                    ? 'border-neutral-600 bg-neutral-400 shadow-none'
                                    : 'border-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)] hover:scale-110 data-[dragging]:scale-125 data-[dragging]:border-sky-300'
                            } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sky-400/80 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-neutral-900`}
                        />
                    </SliderTrack>
                </SliderControl>
            </Slider>
        </div>
    );
};

interface StudioIconToggleProps
    extends Omit<
        React.ComponentPropsWithoutRef<'button'>,
        'onChange' | 'defaultValue' | 'value' | 'type'
    > {
    pressed: boolean;
    onPressedChange: (pressed: boolean) => void;
    disabled?: ToggleOptions['disabled'];
    tone?: 'sky' | 'amber' | 'neutral';
    children: React.ReactNode;
}

/**
 * Pressed-state icon toggle built on `@ui-sdk/react/toggle`.
 * Stops pointer & click propagation inside sortable rows.
 */
export const StudioIconToggle: React.FC<StudioIconToggleProps> = ({
    pressed,
    onPressedChange,
    disabled = false,
    tone = 'sky',
    className = '',
    children,
    onClick,
    onPointerDown,
    ...rest
}) => {
    const toneClasses =
        tone === 'amber'
            ? 'data-[pressed]:text-amber-400 data-[pressed]:bg-amber-500/15 data-[pressed]:border-amber-500/40 text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800/80 border-transparent'
            : tone === 'sky'
              ? 'data-[pressed]:text-sky-300 data-[pressed]:bg-sky-500/10 data-[pressed]:border-sky-500/30 text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800/80 border-transparent'
              : 'data-[pressed]:text-neutral-100 data-[pressed]:bg-neutral-700/70 text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800/80 border-transparent';

    return (
        <Toggle
            pressed={pressed}
            onPressedChange={(next) => onPressedChange(next)}
            disabled={disabled}
            onPointerDown={(e) => {
                e.stopPropagation();
                onPointerDown?.(e);
            }}
            onClick={(e) => {
                e.stopPropagation();
                onClick?.(e);
            }}
            className={`inline-flex items-center justify-center rounded-md border p-1.5 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-sky-400 disabled:opacity-40 disabled:cursor-not-allowed ${toneClasses} ${className}`}
            {...rest}
        >
            <ToggleIcon className="flex items-center justify-center">
                {children}
            </ToggleIcon>
        </Toggle>
    );
};

interface StudioLayerPopoverProps {
    trigger: React.ReactElement;
    title: string;
    description?: string;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: React.ReactNode;
}

/**
 * Layer inspector / quick-actions popover anchored to the left of the layer row
 * so it opens cleanly toward the canvas without clipping against the sidebar edge.
 */
export const StudioLayerPopover: React.FC<StudioLayerPopoverProps> = ({
    trigger,
    title,
    description,
    open,
    onOpenChange,
    children,
}) => {
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger
                render={trigger}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
            />
            <PopoverContent
                side="left"
                align="start"
                sideOffset={10}
                collisionPadding={12}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="z-50 w-56 rounded-xl bg-neutral-900/95 border border-neutral-700/80 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md text-neutral-200 outline-none data-[starting-style]:opacity-0 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:scale-95 transition-all duration-150"
            >
                <div className="flex items-start justify-between gap-2 pb-2 mb-2 border-b border-neutral-800/90">
                    <div className="min-w-0">
                        <PopoverTitle className="text-xs font-bold text-neutral-100 truncate">
                            {title}
                        </PopoverTitle>
                        {description && (
                            <PopoverDescription className="text-[10px] font-mono text-neutral-400 truncate mt-0.5">
                                {description}
                            </PopoverDescription>
                        )}
                    </div>
                    <PopoverClose
                        aria-label="Cerrar menú de capa"
                        className="text-[10px] text-neutral-500 hover:text-neutral-200 px-1.5 py-0.5 rounded hover:bg-neutral-800 cursor-pointer transition-colors"
                    >
                        ✕
                    </PopoverClose>
                </div>
                {children}
            </PopoverContent>
        </Popover>
    );
};

interface StudioScrollAreaProps {
    ariaLabel: string;
    children: React.ReactNode;
    className?: string;
}

/**
 * Custom styled vertical scroll area built on `@ui-sdk/react/scroll-area`.
 */
export const StudioScrollArea: React.FC<StudioScrollAreaProps> = ({
    ariaLabel,
    children,
    className = '',
}) => {
    return (
        <ScrollArea
            type="hover"
            scrollHideDelay={450}
            className={`relative flex-1 min-h-0 w-full overflow-hidden ${className}`}
        >
            <ScrollAreaViewport
                role="region"
                aria-label={ariaLabel}
                className="w-full h-full overflow-y-auto overflow-x-hidden pr-2 outline-none"
            >
                <ScrollAreaContent className="flex flex-col gap-1.5 pb-1">
                    {children}
                </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar
                orientation="vertical"
                className="w-1.5 py-0.5 rounded-full bg-transparent opacity-0 transition-opacity duration-200 data-[visible]:opacity-100 touch-none select-none"
            >
                <ScrollAreaThumb className="w-full rounded-full bg-neutral-700/90 hover:bg-sky-500/70 data-[dragging]:bg-sky-400 transition-colors cursor-pointer" />
            </ScrollAreaScrollbar>
        </ScrollArea>
    );
};
