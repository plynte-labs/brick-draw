import React from 'react';
import {
  createChange,
  definePrimitive,
  elements,
  type ChangeDetails,
} from '@ui-sdk/core';
import { createParts } from '@ui-sdk/react/primitive';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@ui-sdk/react/tooltip';
import { FaMinus, FaPlus } from 'react-icons/fa';

// ============================================================================
// 1. Custom Headless Studio Primitive: StudioPillGroup
// Built with @ui-sdk/core (`definePrimitive` + `createChange`) and
// `@ui-sdk/react/primitive` (`createParts`) for brush presets & quick calibers.
// ============================================================================

export type StudioPillChangeReason =
  | 'item-press'
  | 'list-navigation'
  | 'imperative';

export interface StudioPillGroupOptions {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (
    value: string | null,
    details: ChangeDetails<StudioPillChangeReason>
  ) => void;
  disabled?: boolean;
  orientation?: 'horizontal' | 'vertical';
  loop?: boolean;
}

interface StudioPillGroupState {
  value: string | null;
  disabled: boolean;
  orientation: 'horizontal' | 'vertical';
  loop: boolean;
}

export interface StudioPillItemProps {
  value: string;
  disabled?: boolean;
}

export interface StudioPillItemState {
  checked: boolean;
  disabled: boolean;
}

const isItemDisabled = (el: HTMLElement): boolean =>
  el.hasAttribute('data-disabled') || el.getAttribute('aria-disabled') === 'true';

export const studioPillGroupPrimitive = definePrimitive({
  name: 'studio-pill-group',
  options: {
    value: 'string',
    defaultValue: 'string',
    onValueChange: 'callback',
    disabled: 'boolean',
    orientation: 'string',
    loop: 'boolean',
  },
  state: (options: StudioPillGroupOptions): StudioPillGroupState => ({
    value: options.value ?? options.defaultValue ?? null,
    disabled: !!options.disabled,
    orientation: options.orientation ?? 'horizontal',
    loop: options.loop ?? true,
  }),
  controlled: ['value'],
  sync: (options) => ({
    ...(options.value === undefined ? {} : { value: options.value }),
    disabled: !!options.disabled,
    orientation: options.orientation ?? 'horizontal',
    loop: options.loop ?? true,
  }),
  api: (context) => {
    const change = createChange(context);

    const select = (
      nextValue: string,
      reason: StudioPillChangeReason,
      event?: Event
    ): boolean => {
      const state = context.store.get();
      if (state.disabled) return false;
      return change('value', nextValue, { reason, event });
    };

    const moveFocus = (
      target: 'next' | 'prev' | 'first' | 'last',
      currentEl: HTMLElement,
      event: KeyboardEvent
    ) => {
      const state = context.store.get();
      if (state.disabled) return;

      const enabledItems = elements(context, 'item').filter(
        (item) => !isItemDisabled(item.el)
      );
      if (enabledItems.length === 0) return;

      const currentIndex = enabledItems.findIndex((item) => item.el === currentEl);
      let nextIndex = 0;

      if (target === 'first') {
        nextIndex = 0;
      } else if (target === 'last') {
        nextIndex = enabledItems.length - 1;
      } else if (target === 'next') {
        if (currentIndex === -1) {
          nextIndex = 0;
        } else if (currentIndex + 1 < enabledItems.length) {
          nextIndex = currentIndex + 1;
        } else if (state.loop) {
          nextIndex = 0;
        } else {
          nextIndex = currentIndex;
        }
      } else {
        if (currentIndex === -1) {
          nextIndex = enabledItems.length - 1;
        } else if (currentIndex - 1 >= 0) {
          nextIndex = currentIndex - 1;
        } else if (state.loop) {
          nextIndex = enabledItems.length - 1;
        } else {
          nextIndex = currentIndex;
        }
      }

      const nextItem = enabledItems[nextIndex];
      if (!nextItem) return;

      event.preventDefault();
      nextItem.el.focus({ preventScroll: true });
      const nextValue = (nextItem.props as Partial<StudioPillItemProps>).value;
      if (nextValue !== undefined) {
        select(nextValue, 'list-navigation', event);
      }
    };

    return {
      getValue: () => context.store.get().value,
      setValue: (nextValue: string | null, event?: Event) => {
        if (context.store.get().disabled) return false;
        return change('value', nextValue, { reason: 'imperative', event });
      },
      select,
      moveFocus,
    };
  },
  slots: (slot) => ({
    root: slot<{}, StudioPillGroupState>({
      role: 'radiogroup',
      keys: [
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
      ],
      state: (state) => ({ ...state }),
      attrs: (state) => ({
        'aria-orientation': state.orientation,
        'aria-disabled': state.disabled ? 'true' : undefined,
        'data-orientation': state.orientation,
        'data-disabled': state.disabled ? '' : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;

          switch (event.key) {
            case 'ArrowRight':
            case 'ArrowDown':
              api.moveFocus('next', target, event);
              break;
            case 'ArrowLeft':
            case 'ArrowUp':
              api.moveFocus('prev', target, event);
              break;
            case 'Home':
              api.moveFocus('first', target, event);
              break;
            case 'End':
              api.moveFocus('last', target, event);
              break;
          }
        },
      },
    }),
    item: slot<StudioPillItemProps, StudioPillItemState>({
      props: {
        value: 'string',
        disabled: 'boolean',
      },
      role: 'radio',
      focus: 'roving',
      keys: { none: 'Root radiogroup handles arrow navigation.' },
      state: (state, { props }) => ({
        checked: state.value === props.value,
        disabled: state.disabled || !!props.disabled,
      }),
      attrs: (state, { props }) => {
        const checked = state.value === props.value;
        const disabled = state.disabled || !!props.disabled;
        const isTabbable = !disabled && (checked || state.value === null);

        return {
          type: 'button',
          'aria-checked': checked ? 'true' : 'false',
          'aria-disabled': disabled ? 'true' : undefined,
          tabindex: isTabbable ? '0' : '-1',
          'data-value': props.value,
          'data-checked': checked ? '' : undefined,
          'data-unchecked': checked ? undefined : '',
          'data-disabled': disabled ? '' : undefined,
        };
      },
      press: ({ api, props, store }, event) => {
        if (store.get().disabled || props.disabled) {
          event?.preventDefault();
          return;
        }
        api.select(props.value, 'item-press', event);
      },
    }),
  }),
});

const pillGroupParts = createParts(studioPillGroupPrimitive, {
  root: 'div',
  item: 'button',
});

export const StudioPillGroup = pillGroupParts.Root;
export const StudioPillItem = pillGroupParts.Item;

// ============================================================================
// 2. Styled Reusable Studio Wrappers (@ui-sdk/react)
// ============================================================================

export interface StudioTooltipProps {
  label: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  delay?: number;
  disabled?: boolean;
  children: React.ReactElement;
}

export const StudioTooltip: React.FC<StudioTooltipProps> = ({
  label,
  side = 'top',
  align = 'center',
  delay = 350,
  disabled = false,
  children,
}) => {
  return (
    <Tooltip delay={delay} disabled={disabled}>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        align={align}
        sideOffset={6}
        collisionPadding={10}
        className="z-50 pointer-events-none select-none rounded-lg border border-neutral-700/90 bg-neutral-950/95 px-2.5 py-1 text-[11px] font-medium text-neutral-100 shadow-xl backdrop-blur-md transition-[opacity,transform] duration-150 ease-out data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[instant]:transition-none"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
};

export interface StudioSliderProps {
  label: string;
  icon?: React.ReactNode;
  value: number;
  onValueChange: (value: number) => void;
  onValueCommit?: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  largeStep?: number;
  displayValue: string;
  onStepDown?: () => void;
  onStepUp?: () => void;
  canStepDown?: boolean;
  canStepUp?: boolean;
  indicatorClassName?: string;
  children?: React.ReactNode;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  icon,
  value,
  onValueChange,
  onValueCommit,
  min,
  max,
  step = 1,
  largeStep,
  displayValue,
  onStepDown,
  onStepUp,
  canStepDown = true,
  canStepUp = true,
  indicatorClassName = 'from-sky-500 to-indigo-500 shadow-[0_0_10px_rgba(56,189,248,0.35)]',
  children,
}) => {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
          {icon && <span className="text-sky-400/90 text-xs">{icon}</span>}
          {label}
        </span>

        <div className="flex items-center gap-1">
          {onStepDown && (
            <StudioTooltip label={`Reducir ${label.toLowerCase()}`} side="top">
              <button
                type="button"
                aria-label={`Reducir ${label}`}
                disabled={!canStepDown}
                onClick={onStepDown}
                className="flex h-5 w-5 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/90 text-[9px] text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
              >
                <FaMinus aria-hidden="true" />
              </button>
            </StudioTooltip>
          )}

          <span className="min-w-[3.25rem] rounded-md border border-neutral-800/90 bg-neutral-950/80 px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold tabular-nums text-neutral-200">
            {displayValue}
          </span>

          {onStepUp && (
            <StudioTooltip label={`Aumentar ${label.toLowerCase()}`} side="top">
              <button
                type="button"
                aria-label={`Aumentar ${label}`}
                disabled={!canStepUp}
                onClick={onStepUp}
                className="flex h-5 w-5 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/90 text-[9px] text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
              >
                <FaPlus aria-hidden="true" />
              </button>
            </StudioTooltip>
          )}
        </div>
      </div>

      <Slider<number>
        value={value}
        onValueChange={(next) => onValueChange(next)}
        onValueCommit={onValueCommit ? (next) => onValueCommit(next) : undefined}
        min={min}
        max={max}
        step={step}
        largeStep={largeStep}
        aria-label={label}
        className="w-full"
      >
        <SliderControl className="relative flex h-5 w-full cursor-pointer touch-none select-none items-center">
          <SliderTrack className="relative h-1.5 w-full rounded-full border border-neutral-800 bg-neutral-950/90 shadow-inner">
            <SliderIndicator
              className={`absolute inset-y-0 rounded-full bg-gradient-to-r ${indicatorClassName}`}
            />
            <SliderThumb
              aria-label={label}
              className="h-3.5 w-3.5 rounded-full border-2 border-sky-400 bg-white shadow-[0_1px_6px_rgba(0,0,0,0.65)] transition-transform duration-100 hover:scale-110 data-[dragging]:scale-115 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sky-400/75 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-neutral-900 cursor-grab active:cursor-grabbing"
            />
          </SliderTrack>
        </SliderControl>
      </Slider>

      {children}
    </div>
  );
};

export interface StudioSegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface StudioSegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly StudioSegmentedOption<T>[];
}

export function StudioSegmentedControl<T extends string>({
  ariaLabel,
  value,
  onValueChange,
  options,
}: StudioSegmentedControlProps<T>) {
  return (
    <SegmentedControl<T>
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      className="relative isolate flex w-full rounded-xl border border-neutral-800/90 bg-neutral-950/85 p-1"
    >
      <SegmentedControlIndicator
        className="absolute -z-1 rounded-lg border border-sky-400/40 bg-gradient-to-r from-sky-500/25 to-indigo-500/25 shadow-[0_0_12px_rgba(56,189,248,0.18)] transition-[top,left,width,height] duration-200 ease-out [&[data-activation-direction='none']]:transition-none"
        style={{
          top: 'var(--segmented-control-indicator-top)',
          left: 'var(--segmented-control-indicator-left)',
          width: 'var(--segmented-control-indicator-width)',
          height: 'var(--segmented-control-indicator-height)',
        }}
      />
      {options.map((opt) => (
        <SegmentedControlItem
          key={opt.value}
          value={opt.value}
          className="flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-center text-[11px] font-semibold text-neutral-400 transition-colors hover:text-neutral-200 data-[checked]:text-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
        >
          {opt.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
