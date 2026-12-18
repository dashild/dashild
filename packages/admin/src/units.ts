/** Decimal scale for a minor-unit currency/number definition. */
export function unitScale(options: {
  minorUnits?: boolean;
  scale?: number;
}): number {
  if (typeof options.scale === "number" && Number.isFinite(options.scale)) {
    return Math.max(0, Math.trunc(options.scale));
  }
  return options.minorUnits ? 2 : 0;
}

/** Stored minor units (1250) -> major-unit input string ("12.50"). */
export function toMajorUnits(value: unknown, scale: number): string {
  if (value === null || value === undefined || value === "") return "";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  return (numeric / 10 ** scale).toFixed(scale);
}

/** Major-unit input string ("12.50") -> stored minor units string ("1250"). */
export function toMinorUnits(value: unknown, scale: number): string {
  if (value === null || value === undefined || value === "") return "";
  const raw = String(value).trim().replace(",", ".");
  if (raw === "") return "";
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return String(value);
  if (scale === 0) return raw;
  const [whole = "0", fraction = ""] = raw.replace(/^-/, "").split(".");
  const negative = raw.startsWith("-");
  const padded = `${fraction}${"0".repeat(Math.max(0, scale - fraction.length))}`;
  const head = padded.slice(0, scale);
  const tail = padded.slice(scale);
  let minor = BigInt(whole || "0") * 10n ** BigInt(scale) + BigInt(head || "0");
  if (tail && Number(tail[0]) >= 5) minor += 1n;
  return `${negative && minor !== 0n ? "-" : ""}${minor.toString()}`;
}
