import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

function blockVars(
  css: string,
  selector: ":root" | ".dark",
): Record<string, string> {
  const escaped = selector.replace(".", "\\.");
  const block = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`).exec(css)?.[1] ?? "";
  const variables: Record<string, string> = {};
  for (const match of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    variables[match[1]!] = match[2]!.trim();
  }
  return variables;
}

test("every built-in palette keeps a 3:1 focus ring on light and dark surfaces", () => {
  for (const palette of PALETTES) {
    const css = panelThemeStyle(palette);
    const light = blockVars(css, ":root");
    const dark = blockVars(css, ".dark");
    assert.ok(
      contrast(light["--ring"]!, "#ffffff") >= 3,
      `${palette} light ring ${contrast(light["--ring"]!, "#ffffff").toFixed(2)}`,
    );
    assert.ok(
      contrast(dark["--ring"]!, "#0a0a0a") >= 3,
      `${palette} dark ring on background ${contrast(dark["--ring"]!, "#0a0a0a").toFixed(2)}`,
    );
    assert.ok(
      contrast(dark["--ring"]!, "#171717") >= 3,
      `${palette} dark ring on card ${contrast(dark["--ring"]!, "#171717").toFixed(2)}`,
    );
  }
});

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((part) => part + part)
          .join("")
      : clean;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l_ = lightness + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = lightness - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = lightness - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const linear: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((channel) => {
    const encoded =
      channel <= 0.0031308
        ? 12.92 * channel
        : 1.055 * channel ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(encoded * 255)));
  }) as Rgb;
}

function compositeOklch(token: string, background: Rgb): Rgb {
  const match =
    /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)/.exec(
      token,
    );
  assert.ok(match, `unparseable oklch: ${token}`);
  const rgb = oklchToRgb(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  );
  const alpha = match[4]
    ? match[5] === "%"
      ? Number(match[4]) / 100
      : Number(match[4])
    : 1;
  return rgb.map((channel, index) =>
    Math.round(channel * alpha + background[index]! * (1 - alpha)),
  ) as Rgb;
}

function rgbContrast(left: Rgb, right: Rgb): number {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  const leftLuminance =
    0.2126 * channel(left[0]) +
    0.7152 * channel(left[1]) +
    0.0722 * channel(left[2]);
  const rightLuminance =
    0.2126 * channel(right[0]) +
    0.7152 * channel(right[1]) +
    0.0722 * channel(right[2]);
  return (
    (Math.max(leftLuminance, rightLuminance) + 0.05) /
    (Math.min(leftLuminance, rightLuminance) + 0.05)
  );
}

test("shipped chart tokens keep 3:1 contrast and distinct series in both themes", () => {
  const rootUrl = new URL("../../../../", import.meta.url);
  const files = [
    new URL("apps/playground/app/globals.css", rootUrl),
    new URL("packages/create-dashild/src/scaffold.ts", rootUrl),
    new URL("examples/blog/src/app/globals.css", rootUrl),
    new URL("examples/shop/src/app/globals.css", rootUrl),
    new URL("examples/vet-clinic/src/app/globals.css", rootUrl),
  ];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    const light = blockVars(content, ":root");
    const dark = blockVars(content, ".dark");
    const lightCard = compositeOklch(light["--card"]!, hexToRgb("#ffffff"));
    const darkCard = compositeOklch(dark["--card"]!, hexToRgb("#0a0a0a"));
    const lightColors: string[] = [];
    const darkColors: string[] = [];
    for (let index = 1; index <= 5; index += 1) {
      const token = `--chart-${index}`;
      const lightToken = light[token];
      const darkToken = dark[token];
      assert.ok(lightToken, `${file.pathname} light ${token} missing`);
      assert.ok(darkToken, `${file.pathname} dark ${token} missing`);
      const lightChroma = /oklch\(\s*[\d.]+\s+([\d.]+)\s+[\d.]+/.exec(
        lightToken,
      )?.[1];
      const darkChroma = /oklch\(\s*[\d.]+\s+([\d.]+)\s+[\d.]+/.exec(
        darkToken,
      )?.[1];
      assert.ok(
        Number(lightChroma) > 0.05,
        `${file.pathname} light ${token} must not be grayscale`,
      );
      assert.ok(
        Number(darkChroma) > 0.05,
        `${file.pathname} dark ${token} must not be grayscale`,
      );
      const lightRgb = compositeOklch(lightToken, lightCard);
      const darkRgb = compositeOklch(darkToken, darkCard);
      assert.ok(
        rgbContrast(lightRgb, lightCard) >= 3,
        `${file.pathname} light ${token} ${rgbContrast(lightRgb, lightCard).toFixed(2)}`,
      );
      assert.ok(
        rgbContrast(darkRgb, darkCard) >= 3,
        `${file.pathname} dark ${token} ${rgbContrast(darkRgb, darkCard).toFixed(2)}`,
      );
      lightColors.push(lightRgb.join(","));
      darkColors.push(darkRgb.join(","));
    }
    assert.equal(
      new Set(lightColors).size,
      5,
      `${file.pathname} light chart tokens must be distinct`,
    );
    assert.equal(
      new Set(darkColors).size,
      5,
      `${file.pathname} dark chart tokens must be distinct`,
    );
  }
});

test("shipped theme tokens keep 3:1 focus and control boundaries", () => {
  const rootUrl = new URL("../../../../", import.meta.url);
  const files = [
    new URL("apps/playground/app/globals.css", rootUrl),
    new URL("packages/create-dashild/src/scaffold.ts", rootUrl),
    new URL("examples/blog/src/app/globals.css", rootUrl),
    new URL("examples/shop/src/app/globals.css", rootUrl),
    new URL("examples/vet-clinic/src/app/globals.css", rootUrl),
  ];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    assert.doesNotMatch(content, /outline-ring\/50/, `${file.pathname} outline alpha`);
    assert.match(content, /outline-ring;/, `${file.pathname} outline token`);
    const light = blockVars(content, ":root");
    const dark = blockVars(content, ".dark");
    const white = hexToRgb("#ffffff");
    const nearBlack = hexToRgb("#0a0a0a");
    for (const token of ["--ring", "--input", "--border"] as const) {
      const lightRgb = compositeOklch(light[token]!, white);
      const darkRgb = compositeOklch(dark[token]!, nearBlack);
      assert.ok(
        rgbContrast(lightRgb, white) >= 3,
        `${file.pathname} light ${token} ${rgbContrast(lightRgb, white).toFixed(2)}`,
      );
      assert.ok(
        rgbContrast(darkRgb, nearBlack) >= 3,
        `${file.pathname} dark ${token} ${rgbContrast(darkRgb, nearBlack).toFixed(2)}`,
      );
    }
  }
});
