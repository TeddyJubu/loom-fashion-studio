import React, { Children, Fragment, isValidElement, useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Select,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectInput,
  SelectList,
  SelectEmpty,
} from "@ui-sdk/react/select";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import {
  Slider,
  SliderControl,
  SliderTrack,
  SliderIndicator,
  SliderThumb,
} from "@ui-sdk/react/slider";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerInput,
} from "@ui-sdk/react/color-picker";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
} from "@ui-sdk/react/popover";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsiblePanel,
} from "@ui-sdk/react/collapsible";

const textOf = (children) =>
  Children.toArray(children)
    .map((child) =>
      isValidElement(child) ? textOf(child.props.children) : String(child),
    )
    .join("");
const optionsOf = (children) =>
  Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === Fragment) return optionsOf(child.props.children);
    const label = textOf(child.props.children);
    return [
      {
        value: String(child.props.value ?? label),
        label,
        preview: child.props["data-preview"],
        disabled: !!child.props.disabled,
      },
    ];
  });

export function StudioSelect({
  label = "",
  "aria-label": ariaLabel = "",
  id = "",
  value,
  onValueChange,
  disabled = false,
  name = "",
  required = false,
  children,
  className = "",
}) {
  const empty = `empty-${useId()}`;
  const title = label || ariaLabel;
  const sourceOptions = optionsOf(children);
  const labelCounts = new Map();
  const labelIndexes = new Map();
  for (const item of sourceOptions)
    labelCounts.set(item.label, (labelCounts.get(item.label) || 0) + 1);
  const options = sourceOptions.map((item) => {
    const index = (labelIndexes.get(item.label) || 0) + 1;
    labelIndexes.set(item.label, index);
    return {
      ...item,
      label:
        labelCounts.get(item.label) > 1
          ? `${item.label} (${index} of ${labelCounts.get(item.label)})`
          : item.label,
      value: item.value === "" ? empty : item.value,
    };
  });
  const current = String(value ?? "");
  return (
    <Select
      className={`studio-select ${className}`}
      items={options}
      value={current === "" ? empty : current}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next === empty ? "" : next);
      }}
      disabled={!!disabled}
      name={name || undefined}
      required={required}
    >
      <SelectLabel className="sr-only">{title}</SelectLabel>
      <SelectTrigger id={id || undefined} className="studio-select-trigger">
        <SelectValue />
        <ChevronDown size={15} aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className="studio-select-popup" sideOffset={6}>
        {options.length > 6 && (
          <SelectInput
            className="studio-select-search"
            aria-label={`Search ${title}`}
            placeholder="Search choices…"
          />
        )}
        <SelectEmpty className="studio-select-empty">
          No matching choices.
        </SelectEmpty>
        <SelectList className="studio-select-list">
          {(state) =>
            state.items.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                label={item.label}
                disabled={item.disabled}
                className="studio-select-item"
              >
                <span className="studio-select-option">
                  {item.preview && (
                    <img src={item.preview} alt="" loading="lazy" />
                  )}
                  <span>{item.label}</span>
                </span>
                <SelectItemIndicator>
                  <Check size={15} aria-hidden="true" />
                </SelectItemIndicator>
              </SelectItem>
            ))
          }
        </SelectList>
      </SelectContent>
    </Select>
  );
}

export function StudioCheckbox({ className = "", ...props }) {
  return (
    <Checkbox {...props} className={`studio-checkbox ${className}`}>
      <CheckboxIndicator>
        <Check size={13} aria-hidden="true" />
      </CheckboxIndicator>
    </Checkbox>
  );
}

export function StudioSlider({
  label = "",
  "aria-label": ariaLabel = "",
  ...props
}) {
  return (
    <Slider
      {...props}
      aria-label={label || ariaLabel}
      className="studio-slider"
    >
      <SliderControl>
        <SliderTrack>
          <SliderIndicator />
          <SliderThumb aria-label={label || ariaLabel} />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}

export function StudioColorPicker({ label, value, onValueChange }) {
  return (
    <ColorPicker
      aria-label={label}
      value={value}
      onValueChange={onValueChange}
      format="hex"
      className="studio-color-picker"
    >
      <Popover>
        <PopoverTrigger
          className="studio-color-trigger"
          aria-label={`Choose ${label.toLowerCase()}`}
        >
          <ColorPickerSwatch />
          <span>{value}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent className="studio-color-popup" sideOffset={6}>
          <PopoverTitle>{label}</PopoverTitle>
          <ColorPickerArea>
            <ColorPickerAreaThumb />
          </ColorPickerArea>
          <ColorPickerSlider channel="hue">
            <ColorPickerSliderThumb />
          </ColorPickerSlider>
          <ColorPickerInput aria-label={`${label} hex value`} />
        </PopoverContent>
      </Popover>
    </ColorPicker>
  );
}

export function StudioDisclosure({ title, children, className = "" }) {
  return (
    <Collapsible className={`studio-disclosure ${className}`}>
      <CollapsibleTrigger>
        <span>{title}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsiblePanel>{children}</CollapsiblePanel>
    </Collapsible>
  );
}
