"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@dashild/admin/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@dashild/admin/ui/field";
import { Input } from "@dashild/admin/ui/input";
import { Spinner } from "@dashild/admin/ui/spinner";

import { authClient } from "../../lib/auth-client";

export function ForgotPasswordForm() {
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    setError(null);
    setPending(true);

    const data = new FormData(event.currentTarget);
    const result = await authClient.requestPasswordReset({
      email: String(data.get("email") ?? "").trim(),
      redirectTo: window.location.origin + "/reset-password",
    });

    setPending(false);
    if (result.error) {
      setError(result.error.message ?? "Could not send the reset link.");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          If that email exists, we sent a reset link.
        </p>
        <Link className="text-sm underline underline-offset-4" href="/login">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
    >
      <fieldset
        data-slot="form-gate"
        data-hydrated={hydrated ? "true" : "false"}
        disabled={!hydrated}
        aria-busy={hydrated ? undefined : true}
        aria-label="Form"
        className={"m-0 flex min-w-0 flex-col gap-6 border-0 p-0" + (hydrated ? "" : " [&_button:disabled]:opacity-80 [&_input:disabled]:opacity-80 [&_select:disabled]:opacity-80 [&_textarea:disabled]:opacity-80")}
      >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
          <FieldDescription>
            We will send a link to reset your password.
          </FieldDescription>
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Field>
          <Button type="submit" disabled={!hydrated || pending} className="w-full">
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Sending…" : "Send reset link"}
          </Button>
          <FieldDescription className="text-center">
            <Link href="/login">Back to sign in</Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
      </fieldset>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-slot="form-status"
        className={hydrated ? "sr-only" : "flex min-h-5 items-center gap-2 text-xs text-muted-foreground"}
      >
        {hydrated ? (
          "Form ready"
        ) : (
          <>
            <Spinner aria-hidden="true" className="size-3.5 motion-reduce:animate-none" />
            Preparing form…
          </>
        )}
      </p>
    </form>
  );
}
