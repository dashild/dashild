"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { cn } from "cn";
import { translate, type Locale } from "@dashild/core";

import { Spinner } from "../ui/spinner.js";

/**
 * Tracks whether the current client render has completed React hydration.
 *
 * Client components render on the server first. Interactive forms stay
 * disabled during that render and the hydration pass, then become operable in
 * an effect. Keeping the initial state `false` on both server and client
 * avoids hydration mismatches and prevents early input, deletion or submit
 * events from being lost or turned into native GET navigations.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}

/**
 * Fieldset that disables every native form control until the form is hydrated.
 *
 * A disabled fieldset blocks keyboard input, pointer activation and implicit or
 * explicit submission in the browser itself, without relying on React private
 * properties, inline scripts or fixed waits. Visual layout comes from the
 * caller's className; this wrapper only neutralises fieldset defaults.
 *
 * The status line lives outside the fieldset and announces loading/ready
 * state for assistive technology. It is placed after the controls so removing
 * it after hydration never moves content above it.
 */
export function HydrationFieldset({
  hydrated,
  locale,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "disabled"> & {
  hydrated: boolean;
  locale?: Locale;
}) {
  return (
    <>
      <fieldset
        data-slot="form-gate"
        data-hydrated={hydrated ? "true" : "false"}
        disabled={!hydrated}
        aria-label={translate(locale, "form.label")}
        className={cn(
          "m-0 min-w-0 border-0 p-0 [&_button:disabled]:opacity-80 [&_input:disabled]:opacity-80 [&_select:disabled]:opacity-80 [&_textarea:disabled]:opacity-80",
          className,
        )}
        {...props}
      >
        {children}
      </fieldset>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-slot="form-status"
        className={
          hydrated
            ? "sr-only"
            : "flex min-h-5 items-center gap-2 text-xs text-muted-foreground"
        }
      >
        {hydrated ? (
          translate(locale, "form.ready")
        ) : (
          <>
            <Spinner
              aria-hidden="true"
              className="size-3.5 motion-reduce:animate-none"
            />
            {translate(locale, "form.loading")}
          </>
        )}
      </p>
    </>
  );
}
