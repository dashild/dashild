import assert from "node:assert/strict";
import { test } from "node:test";

import type { PanelColor } from "@dashild/core";

import { panelThemeStyle } from "../src/theme.js";

const PALETTES: PanelColor[] = [
  "amber",
  "blue",
  "cyan",
  "emerald",
  "fuchsia",
  "gray",
  "green",
  "indigo",
  "lime",
  "neutral",
  "orange",
  "pink",
  "red",
  "rose",
  "sky",
  "slate",
  "stone",
  "teal",
  "violet",
  "yellow",
  "zinc",
];

function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => {
    const value = Number.parseInt(clean.slice(index, index + 2), 16) / 255;
    return value <= 0.03928
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(left: string, right: string): number {
  const a = luminance(left);
  const b = luminance(right);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function paletteVars(
  css: string,
  selector: ":root" | ".dark",
): { primary: string; foreground: string } {
  const escaped = selector.replace(".", "\\.");
  const block = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`).exec(css)?.[1] ?? "";
  const primary = /--primary:\s*(#[0-9a-fA-F]{6})/.exec(block)?.[1];
  const foreground = /--primary-foreground:\s*(#[0-9a-fA-F]{6})/.exec(block)?.[1];
  assert.ok(primary, `${selector} primary missing`);
  assert.ok(foreground, `${selector} foreground missing`);
  return { primary, foreground };
}

test("every built-in palette meets WCAG AA for primary text in light and dark", () => {
  for (const palette of PALETTES) {
    const css = panelThemeStyle(palette);
    const light = paletteVars(css, ":root");
    const dark = paletteVars(css, ".dark");
    assert.ok(
      contrast(light.primary, light.foreground) >= 4.5,
      `${palette} light contrast ${contrast(light.primary, light.foreground).toFixed(2)}`,
    );
    assert.ok(
      contrast(dark.primary, dark.foreground) >= 4.5,
      `${palette} dark contrast ${contrast(dark.primary, dark.foreground).toFixed(2)}`,
    );
  }
});
