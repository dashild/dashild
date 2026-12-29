"use client";

import {
  useId,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { cn } from "cn";
import { translate, type Locale } from "@dashild/core";

import { Spinner } from "../ui/spinner.js";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * Tracks whether the current client render has completed React hydration.
 *
 * `useSyncExternalStore` returns the server snapshot (`false`) while the HTML
 * is rendered and hydrated, then the client snapshot (`true`) after hydration.
 * Client-only mounts (such as a dialog opened after hydration) start ready
 * immediately, avoiding a disabled flash. No fixed waits or React private
 * properties are involved.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
}

/**
 * Fieldset that disables every native form control until the form is hydrated.
 *
 * A disabled fieldset blocks keyboard input, pointer activation and implicit or
 * explicit submission in the browser itself, without relying on React private
 * properties, inline scripts or fixed waits. Visual layout comes from the
 * caller's className; this wrapper only neutralises fieldset defaults.
 *
 * The status line lives outside the aria-busy fieldset and announces
 * loading/ready state for assistive technology. It is placed after the
 * controls so removing it after hydration never moves content above it.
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
  const busyId = useId();
  return (
    <>
      <fieldset
        data-slot="form-gate"
        data-hydrated={hydrated ? "true" : "false"}
        disabled={!hydrated}
        aria-busy={hydrated ? undefined : true}
        aria-describedby={hydrated ? undefined : busyId}
        aria-label={translate(locale, "form.label")}
        className={cn(
          "m-0 min-w-0 border-0 p-0",
          !hydrated &&
            "[&_button:disabled]:opacity-80 [&_input:disabled]:opacity-80 [&_select:disabled]:opacity-80 [&_textarea:disabled]:opacity-80",
          className,
        )}
        {...props}
      >
        {children}
      </fieldset>
      <p
        id={busyId}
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
