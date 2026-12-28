"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";

import {
  normalizeColor,
  resolveLocalized,
  translate,
  type FieldDefinition,
  type Locale,
} from "@dashild/core";

import { Button } from "../ui/button.js";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog.js";
import { Input } from "../ui/input.js";

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface Hsva {
  h: number;
  s: number;
  v: number;
  a: number;
}

const CHECKERBOARD: React.CSSProperties = {
  backgroundImage:
    "repeating-conic-gradient(var(--muted) 0% 25%, transparent 0% 50%)",
  backgroundSize: "10px 10px",
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function parseHex(hex: string): Rgba {
  const result = normalizeColor(hex, { allowAlpha: true }, "en");
  const normalized =
    result.ok && result.value ? result.value : "#000000";
  const clean = normalized.slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
    a: clean.length === 8 ? Number.parseInt(clean.slice(6, 8), 16) / 255 : 1,
  };
}

function rgbaToHsva({ r, g, b, a }: Rgba): Hsva {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;

  let hue = 0;
  if (delta !== 0) {
    if (maximum === red) {
      hue = 60 * (((green - blue) / delta) % 6);
    } else if (maximum === green) {
      hue = 60 * ((blue - red) / delta + 2);
    } else {
      hue = 60 * ((red - green) / delta + 4);
    }
  }
  if (hue < 0) hue += 360;

  return {
    h: hue,
    s: maximum === 0 ? 0 : (delta / maximum) * 100,
    v: maximum * 100,
    a,
  };
}

function hsvToRgba(h: number, s: number, v: number, a: number): Rgba {
  const saturation = s / 100;
  const value = v / 100;
  const chroma = value * saturation;
  const segment = ((h % 360) + 360) % 360 / 60;
  const x = chroma * (1 - Math.abs((segment % 2) - 1));
  let red = 0;
  let green = 0;
  let blue = 0;

  if (segment < 1) {
    red = chroma;
    green = x;
  } else if (segment < 2) {
    red = x;
    green = chroma;
  } else if (segment < 3) {
    green = chroma;
    blue = x;
  } else if (segment < 4) {
    green = x;
    blue = chroma;
  } else if (segment < 5) {
    red = x;
    blue = chroma;
  } else {
    red = chroma;
    blue = x;
  }

  const match = value - chroma;
  return {
    r: Math.round((red + match) * 255),
    g: Math.round((green + match) * 255),
    b: Math.round((blue + match) * 255),
    a,
  };
}

function hexByte(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0").toUpperCase();
}

function rgbaToHex(rgba: Rgba, withAlpha: boolean): string {
  const base = `#${hexByte(rgba.r)}${hexByte(rgba.g)}${hexByte(rgba.b)}`;
  const alphaByte = clamp(Math.round(rgba.a * 255), 0, 255);
  return withAlpha && alphaByte < 255 ? `${base}${hexByte(alphaByte)}` : base;
}

function rgbaToCss(rgba: Rgba): string {
  return `rgb(${rgba.r} ${rgba.g} ${rgba.b} / ${rgba.a})`;
}

function formatHsva(hsva: Hsva, allowAlpha: boolean): string {
  return rgbaToHex(hsvToRgba(hsva.h, hsva.s, hsva.v, hsva.a), allowAlpha);
}

function initialHsva(raw: string, allowAlpha: boolean): Hsva {
  const normalized = normalizeColor(raw, { allowAlpha }, "en");
  const value = normalized.ok && normalized.value ? normalized.value : "#000000";
  return rgbaToHsva(parseHex(value));
}

/**
 * Color control: preview trigger + editable hex + optional presets. The
 * trigger opens a color-wheel dialog with brightness/alpha sliders.
 */
export function ColorField({
  id,
  field,
  value,
  onChange,
  onBlur,
  locale,
}: {
  id: string;
  field: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  locale?: Locale;
}) {
  const allowAlpha = field.allowAlpha === true;
  const required = field.rules?.required ?? field.required;
  const fieldLabel = resolveLocalized(field.label, locale, field.field);
  const raw = typeof value === "string" ? value : "";
  const preview = normalizeColor(raw, { allowAlpha }, locale);
  const previewValue = preview.ok && preview.value ? preview.value : "";
  const previewRgba = previewValue ? parseHex(previewValue) : null;

  const [open, setOpen] = useState(false);
  const [hsva, setHsva] = useState<Hsva>({ h: 0, s: 0, v: 0, a: 1 });
  const hsvaRef = useRef<Hsva>(hsva);
  const [hexText, setHexText] = useState("#000000");
  const wheelRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const hexResult = normalizeColor(hexText, { allowAlpha }, locale);
  const hexValid = hexResult.ok && Boolean(hexResult.value);
  const draftRgba = hexValid ? parseHex(hexResult.value ?? "#000000") : parseHex("#000000");
  const draftCss = rgbaToCss(draftRgba);

  function updateColor(next: Hsva) {
    const normalized: Hsva = {
      h: ((next.h % 360) + 360) % 360,
      s: clamp(next.s, 0, 100),
      v: clamp(next.v, 0, 100),
      a: clamp(next.a, 0, 1),
    };
    hsvaRef.current = normalized;
    setHsva(normalized);
    setHexText(formatHsva(normalized, allowAlpha));
  }

  function prepareDialog() {
    const next = initialHsva(raw, allowAlpha);
    hsvaRef.current = next;
    setHsva(next);
    setHexText(formatHsva(next, allowAlpha));
  }

  function onOpenChange(next: boolean) {
    if (next) prepareDialog();
    setOpen(next);
  }

  function updateFromPointer(clientX: number, clientY: number) {
    const wheel = wheelRef.current;
    if (!wheel) return;
    const rect = wheel.getBoundingClientRect();
    const radius = rect.width / 2;
    if (radius <= 0) return;
    const centerX = rect.left + radius;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > radius) {
      const scale = radius / distance;
      dx *= scale;
      dy *= scale;
    }
    const saturation = clamp((Math.sqrt(dx * dx + dy * dy) / radius) * 100, 0, 100);
    let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (hue < 0) hue += 360;
    const current = hsvaRef.current;
    updateColor({ ...current, h: hue, s: saturation });
  }

  function onWheelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 10 : 2;
    const current = hsvaRef.current;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      updateColor({ ...current, h: current.h - step });
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      updateColor({ ...current, h: current.h + step });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      updateColor({ ...current, s: current.s + step });
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      updateColor({ ...current, s: current.s - step });
    }
  }

  function onHexInput(next: string) {
    setHexText(next);
    const result = normalizeColor(next, { allowAlpha: true }, locale);
    if (!result.ok || !result.value) return;
    const parsed = rgbaToHsva(parseHex(result.value));
    const current = hsvaRef.current;
    const hue = parsed.s === 0 ? current.h : parsed.h;
    const updated = { ...parsed, h: hue };
    hsvaRef.current = updated;
    setHsva(updated);
  }

  function apply() {
    const result = normalizeColor(hexText, { allowAlpha }, locale);
    if (!result.ok || !result.value) return;
    onChange(result.value);
    setOpen(false);
  }

  const presetEntries = (field.presets ?? []).flatMap((preset) => {
    const presetRaw = typeof preset === "string" ? preset : preset.value;
    const result = normalizeColor(presetRaw, { allowAlpha }, locale);
    if (!result.ok || !result.value) return [];
    return [
      {
        value: result.value,
        label: typeof preset === "string" ? result.value : (preset.label ?? result.value),
      },
    ];
  });

  const hueRadians = (hsva.h * Math.PI) / 180;
  const markerX = 50 + Math.cos(hueRadians) * (hsva.s / 2);
  const markerY = 50 + Math.sin(hueRadians) * (hsva.s / 2);
  const markerColor = rgbaToCss(hsvToRgba(hsva.h, hsva.s, hsva.v, hsva.a));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label={`${fieldLabel}: ${translate(locale, "field.chooseColor")}`}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-input p-1 shadow-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              style={CHECKERBOARD}
            >
              <span
                aria-hidden="true"
                className="size-full rounded-md border border-black/10"
                style={{
                  backgroundColor: previewRgba ? rgbaToCss(previewRgba) : "transparent",
                }}
              />
            </button>
          </DialogTrigger>
          <Input
            id={id}
            type="text"
            value={raw}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
            placeholder="#315FAA"
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
          />
          {!required && raw ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onChange("")}
              aria-label={translate(locale, "shell.clear")}
              title={translate(locale, "shell.clear")}
            >
              <X className="size-3.5" />
            </Button>
          ) : null}
          <DialogContent
            className="sm:max-w-md"
            closeLabel={translate(locale, "shell.close")}
          >
            <DialogHeader>
              <DialogTitle>{translate(locale, "field.colorTitle")}</DialogTitle>
              <DialogDescription>
                {translate(locale, "field.colorDescription")}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center gap-4">
              <div
                ref={wheelRef}
                role="slider"
                tabIndex={0}
                aria-label={translate(locale, "field.colorWheel")}
                aria-valuemin={0}
                aria-valuemax={360}
                aria-valuenow={Math.round(hsva.h)}
                aria-valuetext={hexText}
                className="relative size-48 touch-none rounded-full border border-border shadow-inner outline-none select-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{
                  backgroundImage:
                    "radial-gradient(circle closest-side, #ffffff 0%, rgba(255,255,255,0) 100%), conic-gradient(from 90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
                }}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dragging.current = true;
                  updateFromPointer(event.clientX, event.clientY);
                }}
                onPointerMove={(event) => {
                  if (!dragging.current) return;
                  updateFromPointer(event.clientX, event.clientY);
                }}
                onPointerUp={(event) => {
                  dragging.current = false;
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                    event.currentTarget.releasePointerCapture(event.pointerId);
                  }
                }}
                onPointerCancel={() => {
                  dragging.current = false;
                }}
                onKeyDown={onWheelKeyDown}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  style={{
                    left: `${markerX}%`,
                    top: `${markerY}%`,
                    backgroundColor: markerColor,
                  }}
                />
              </div>

              <div className="grid w-full gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`${id}-brightness`}
                    className="flex items-center justify-between text-xs font-medium text-muted-foreground"
                  >
                    <span>{translate(locale, "field.colorBrightness")}</span>
                    <span className="tabular-nums">{Math.round(hsva.v)}%</span>
                  </label>
                  <input
                    id={`${id}-brightness`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(hsva.v)}
                    onChange={(event) =>
                      updateColor({ ...hsvaRef.current, v: Number(event.target.value) })
                    }
                    className="w-full accent-primary"
                  />
                </div>

                {allowAlpha ? (
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={`${id}-alpha`}
                      className="flex items-center justify-between text-xs font-medium text-muted-foreground"
                    >
                      <span>{translate(locale, "field.colorOpacity")}</span>
                      <span className="tabular-nums">{Math.round(hsva.a * 100)}%</span>
                    </label>
                    <input
                      id={`${id}-alpha`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(hsva.a * 100)}
                      onChange={(event) =>
                        updateColor({
                          ...hsvaRef.current,
                          a: Number(event.target.value) / 100,
                        })
                      }
                      className="w-full accent-primary"
                    />
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-input p-1"
                    style={CHECKERBOARD}
                  >
                    <span
                      className="size-full rounded-md border border-black/10"
                      style={{ backgroundColor: draftCss }}
                    />
                  </span>
                  <Input
                    aria-label={translate(locale, "field.colorHex")}
                    value={hexText}
                    onChange={(event) => onHexInput(event.target.value)}
                    placeholder="#315FAA"
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={!hexValid}
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {translate(locale, "action.cancel")}
                </Button>
              </DialogClose>
              <Button type="button" onClick={apply} disabled={!hexValid}>
                {translate(locale, "shell.apply")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {presetEntries.length > 0 ? (
        <div
          role="group"
          aria-label={`${fieldLabel}: ${translate(locale, "field.colorPresets")}`}
          className="flex flex-wrap items-center gap-1.5"
        >
          {presetEntries.map((preset) => {
            const selected = previewValue === preset.value;
            const rgba = parseHex(preset.value);
            return (
              <button
                key={preset.value}
                type="button"
                aria-label={`${fieldLabel}: ${preset.label}`}
                aria-pressed={selected}
                title={preset.label}
                onClick={() => onChange(preset.value)}
                className={`inline-flex size-7 items-center justify-center rounded-md border p-0.5 transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  selected ? "border-primary ring-2 ring-primary/40" : "border-input hover:ring-2 hover:ring-ring/30"
                }`}
                style={preset.value.length === 9 ? CHECKERBOARD : undefined}
              >
                <span
                  aria-hidden="true"
                  className="size-full rounded-sm border border-black/10"
                  style={{ backgroundColor: rgbaToCss(rgba) }}
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
