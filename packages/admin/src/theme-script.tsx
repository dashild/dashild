import type { ThemeMode } from "./theme.js";

export interface ThemeScriptProps {
  /** Mode used when the cookie is absent. Matches `panel.theme.defaultMode`. */
  defaultMode?: ThemeMode;
  /** Cookie written by the theme toggle action. */
  cookieName?: string;
}

/**
 * JSON-encode a value for an inline script without allowing it to terminate
 * the surrounding `<script>` element or inject line/paragraph separators.
 */
function serializeInline(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Blocking pre-paint theme initializer for the root layout `<head>`.
 *
 * Sets the `dark` class and `color-scheme` on `<html>` before first paint,
 * avoiding the light flash on hard loads and server-action navigations. The
 * client `ThemeSync` keeps it updated after hydration.
 */
export function ThemeScript({
  defaultMode = "dark",
  cookieName = "dashild_theme",
}: ThemeScriptProps) {
  const script = `(function(){try{var d=${serializeInline(defaultMode)};var n=${serializeInline(cookieName)};var p=document.cookie.split("; ");var c="";for(var i=0;i<p.length;i++){if(p[i].indexOf(n+"=")===0){c=decodeURIComponent(p[i].slice(n.length+1));break;}}var v=c||d;var m=window.matchMedia("(prefers-color-scheme: dark)");var dark=v==="dark"||(v==="system"&&m.matches);var r=document.documentElement;r.classList.toggle("dark",dark);r.style.colorScheme=dark?"dark":"light";}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
