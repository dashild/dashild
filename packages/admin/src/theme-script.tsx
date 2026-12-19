import type { ThemeMode } from "./theme.js";

export interface ThemeScriptProps {
  /** Mode used when the cookie is absent. Matches panel.theme.defaultMode. */
  defaultMode?: ThemeMode;
  /** Cookie written by the theme toggle action. */
  cookieName?: string;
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
  const script = `(function(){try{var d=${JSON.stringify(defaultMode)};var n=${JSON.stringify(cookieName)};var p=document.cookie.split("; ");var c="";for(var i=0;i<p.length;i++){if(p[i].indexOf(n+"=")===0){c=decodeURIComponent(p[i].slice(n.length+1));break;}}var v=c||d;var m=window.matchMedia("(prefers-color-scheme: dark)");var dark=v==="dark"||(v==="system"&&m.matches);var r=document.documentElement;r.classList.toggle("dark",dark);r.style.colorScheme=dark?"dark":"light";}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
