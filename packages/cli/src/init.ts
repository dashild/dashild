/**
 * `dashild init`: add the panel to an existing Next.js app.
 *
 * It writes only app glue: the panel config, a fail-closed policy file, the
 * action registry, the app's runtime wiring and the mount route. It never
 * touches middleware/proxy, the root layout, next.config or the auth files.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, relative, resolve } from "node:path";

import type { Locale } from "@dashild/core";

import { cliMessage } from "./messages.js";
import { findMetadata, readMetadata } from "./metadata.js";
import { CLI_VERSION } from "./version.js";

export type AuthProvider = "none" | "better-auth";

export interface InitOptions {
  cwd: string;
  metadata?: string;
  /**
   * Explicit metadata path. `create-dashild` uses it before `prisma generate`
   * has run: the file is imported by the generated runtime but does not need to
   * exist while the plan is built. Pass `schemaPath` too.
   */
  metadataPath?: string;
  /** Explicit Prisma schema path, used when metadata is not read. */
  schemaPath?: string;
  path?: string;
  auth?: string;
  locale?: Locale;
  force?: boolean;
  /** Add an Organization model, tenant fields and the org-aware session. */
  tenancy?: boolean;
}

export interface InitFile {
  path: string;
  content: string;
}

export interface InitAppend {
  path: string;
  content: string;
}

export interface InitPlan {
  cwd: string;
  appDir: string;
  panelPath: string;
  files: InitFile[];
  appends: InitAppend[];
  authProvider: AuthProvider;
  packageJsonPath: string;
  packageJson: string;
  scriptAdded: boolean;
  warnings: string[];
}

function quote(value: string): string {
  return JSON.stringify(value);
}

function importPath(from: string, to: string): string {
  const path = relative(dirname(from), to)
    .replace(/\\/g, "/")
    .replace(/\.(tsx?|jsx?)$/, "");
  return path.startsWith(".") ? path : `./${path}`;
}

function normalizeRoute(value: string): string {
  const cleaned = value.replace(/^\/+|\/+$/g, "");
  return `/${cleaned}`;
}

function routeDirectory(value: string): string {
  return value.replace(/^\/+/, "");
}

function appDirectory(cwd: string): string {
  const src = resolve(cwd, "src/app");
  if (existsSync(src)) return src;
  const app = resolve(cwd, "app");
  if (existsSync(app)) return app;
  return src;
}

function chooseRoute(
  cwd: string,
  appDir: string,
  requested: string | undefined,
  locale: Locale,
  warnings: string[],
): string {
  if (requested) {
    const route = normalizeRoute(requested);
    const page = resolve(appDir, routeDirectory(route), "page.tsx");
    if (existsSync(page)) {
      throw new Error(
        cliMessage(locale, "init.exists", {
          path: relative(cwd, page),
        }),
      );
    }
    return route;
  }

  const candidates = ["admin", "panel", "admin-panel", "dashild"];
  for (const candidate of candidates) {
    const page = resolve(appDir, candidate, "page.tsx");
    if (!existsSync(page)) {
      if (candidate !== "admin") {
        warnings.push(
          cliMessage(locale, "init.routeConflict", {
            path: relative(cwd, resolve(appDir, "admin", "page.tsx")),
            route: candidate,
          }),
        );
      }
      return `/${candidate}`;
    }
  }

  throw new Error(
    cliMessage(locale, "init.exists", {
      path: relative(cwd, resolve(appDir, "admin/page.tsx")),
    }),
  );
}

function prismaModule(cwd: string): { path: string; found: boolean } {
  const candidates = [
    "src/lib/prisma.ts",
    "src/lib/prisma.tsx",
    "lib/prisma.ts",
    "lib/prisma.tsx",
    "src/lib/db.ts",
    "src/db.ts",
    "lib/db.ts",
    "src/prisma.ts",
    "prisma.ts",
  ];

  for (const candidate of candidates) {
    const full = resolve(cwd, candidate);
    if (existsSync(full)) return { path: full, found: true };
  }

  return { path: resolve(cwd, "src/lib/prisma.ts"), found: false };
}

const BETTER_AUTH_VERSION = "^1.7.27";
const AUTH_MODEL_NAMES = ["User", "Session", "Account", "Verification"];

function libDirectory(cwd: string, appDir: string): string {
  const src = resolve(cwd, "src/lib");
  if (existsSync(src)) return src;
  const root = resolve(cwd, "lib");
  if (existsSync(root)) return root;
  return resolve(dirname(appDir), "lib");
}

function componentsDirectory(cwd: string, appDir: string): string {
  const src = resolve(cwd, "src/components");
  if (existsSync(src)) return src;
  const root = resolve(cwd, "components");
  if (existsSync(root)) return root;
  return resolve(dirname(appDir), "components");
}

function prismaProvider(schema: string): string {
  const match = schema.match(
    /datasource\s+\w+\s*\{[\s\S]*?provider\s*=\s*"([^"]+)"/,
  );
  const provider = match?.[1] ?? "postgresql";
  return ["postgresql", "mysql", "sqlite"].includes(provider)
    ? provider
    : "postgresql";
}

function authModelNames(schema: string): string[] {
  return AUTH_MODEL_NAMES.filter((name) =>
    new RegExp(`\\bmodel\\s+${name}\\b`).test(schema),
  );
}

function betterAuthModels(tenancy = false): string {
  return `
// Better Auth models. Added by \`dashild init --auth better-auth\`.
model User {
  id            String    @id
  name          String
  email         String    @unique
  emailVerified Boolean   @default(false)
  image         String?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  sessions      Session[]
  accounts      Account[]
${tenancy ? `  organizationId String?
  organization   Organization? @relation(fields: [organizationId], references: [id], onDelete: SetNull)
  role           Role      @default(USER)
` : ""}}

model Session {
  id        String   @id
  expiresAt DateTime
  token     String   @unique
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  ipAddress String?
  userAgent String?
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model Account {
  id                    String    @id
  accountId             String
  providerId            String
  userId                String
  user                  User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  accessToken           String?
  refreshToken          String?
  idToken               String?
  accessTokenExpiresAt  DateTime?
  refreshTokenExpiresAt DateTime?
  scope                 String?
  password              String?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  @@index([userId])
}

model Verification {
  id         String   @id
  identifier String
  value      String
  expiresAt  DateTime
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([identifier])
}
${tenancy ? `
enum Role {
  ADMIN
  USER
}

model Organization {
  id    String @id @default(uuid())
  name  String
  users User[]
}
` : ""}`;
}

function betterAuthFile(
  authPath: string,
  prismaPath: string,
  provider: string,
  emailPath: string,
): string {
  return `import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { sendEmail } from ${quote(importPath(authPath, emailPath))};
import { prisma } from ${quote(importPath(authPath, prismaPath))};

/**
 * Better Auth with the app's Prisma client.
 *
 * Auth models live in prisma/schema.prisma. Keep BETTER_AUTH_SECRET out of
 * version control; see .env.example.
 *
 * ALLOW_SIGNUP=false closes public sign-up; create users yourself.
 * REQUIRE_EMAIL_VERIFICATION=true needs a real sendEmail implementation.
 */
export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: ${quote(provider)},
  }),
  appName: "Dashild",
  trustedOrigins: process.env.BETTER_AUTH_URL
    ? [process.env.BETTER_AUTH_URL]
    : [],
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    disableSignUp: process.env.ALLOW_SIGNUP === "false",
    requireEmailVerification:
      process.env.REQUIRE_EMAIL_VERIFICATION === "true",
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your password",
        text: "Open this link to reset your password: " + url,
      });
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Verify your email",
        text: "Open this link to verify your email: " + url,
      });
    },
  },
});
`;
}

function emailFile(): string {
  return `interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Email sender.
 *
 * Resend is wired: set RESEND_API_KEY and EMAIL_FROM. Without a key it logs in
 * development and throws in production, so password reset and verification
 * never lose emails silently.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Dashild <onboarding@resend.dev>",
        to: message.to,
        subject: message.subject,
        text: message.text,
      }),
    });

    if (!response.ok) {
      throw new Error(
        "Resend rejected the email: " +
          response.status +
          " " +
          (await response.text()),
      );
    }
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(
      "[dashild] email to " +
        message.to +
        ": " +
        message.subject +
        "\\n" +
        message.text,
    );
    return;
  }

  throw new Error(
    "No email provider configured. Set RESEND_API_KEY or implement sendEmail in src/lib/email.ts.",
  );
}
`;
}

function authClientFile(): string {
  return `"use client";

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
`;
}

function sessionFile(
  sessionPath: string,
  authPath: string,
  tenancy?: { prismaModule: string; organizationModule: string },
): string {
  if (tenancy) {
    return `import { cookies, headers } from "next/headers";

import type { CurrentUser } from "@dashild/core";

import { auth } from ${quote(importPath(sessionPath, authPath))};
import { ORGANIZATION_COOKIE } from ${quote(
      importPath(sessionPath, tenancy.organizationModule),
    )};
import { prisma } from ${quote(
      importPath(sessionPath, tenancy.prismaModule),
    )};

/** The signed-in app user, with the active organization resolved. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  const record = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { organizationId: true, role: true },
  });

  const store = await cookies();
  const requested = store.get(ORGANIZATION_COOKIE)?.value;
  const isAdmin = record?.role === "ADMIN";
  let organizationId = record?.organizationId ?? null;

  // An admin may switch to any organization; a member stays in their own.
  if (requested && isAdmin) {
    const target = await prisma.organization.findUnique({
      where: { id: requested },
      select: { id: true },
    });
    if (target) organizationId = target.id;
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    organizationId,
    roles: record?.role ? [record.role] : [],
  };
}
`;
  }

  return `import { headers } from "next/headers";

import type { CurrentUser } from "@dashild/core";

import { auth } from ${quote(importPath(sessionPath, authPath))};

/** The signed-in app user, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  };
}
`;
}

function authActionsFile(authActionsPath: string, authPath: string): string {
  return `"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from ${quote(importPath(authActionsPath, authPath))};

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
`;
}

function apiAuthRouteFile(routePath: string, authPath: string): string {
  return `import { toNextJsHandler } from "better-auth/next-js";

import { auth } from ${quote(importPath(routePath, authPath))};

export const { GET, POST } = toNextJsHandler(auth);
`;
}

function loginFormFile(
  formPath: string,
  authClientPath: string,
  panelPath: string,
  safeRedirectPath: string,
): string {
  return `"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

import { authClient } from ${quote(importPath(formPath, authClientPath))};
import { safeRedirectPath } from ${quote(importPath(formPath, safeRedirectPath))};

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    setError(null);
    setPending(true);

    const data = new FormData(event.currentTarget);
    const result = await authClient.signIn.email({
      email: String(data.get("email") ?? ""),
      password: String(data.get("password") ?? ""),
    });

    if (result.error) {
      setError(result.error.message ?? "Could not sign in.");
      setPending(false);
      return;
    }

    router.push(safeRedirectPath(next, ${quote(panelPath)}));
    router.refresh();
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
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Field>
          <Button type="submit" disabled={!hydrated || pending} className="w-full">
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Signing in…" : "Sign in"}
          </Button>
          <FieldDescription className="text-center">
            <Link href="/forgot-password">Forgot password?</Link>
          </FieldDescription>
          <FieldDescription className="text-center">
            No account? <Link href="/signup">Create one</Link>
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
`;
}

function signupFormFile(
  formPath: string,
  authClientPath: string,
  panelPath: string,
): string {
  return `"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

import { authClient } from ${quote(importPath(formPath, authClientPath))};

export function SignupForm() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    setError(null);

    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirmPassword") ?? "");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    const result = await authClient.signUp.email({ name, email, password });

    if (result.error) {
      setError(result.error.message ?? "Could not create the account.");
      setPending(false);
      return;
    }

    router.push(${quote(panelPath)});
    router.refresh();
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
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input id="name" name="name" type="text" autoComplete="name" required />
        </Field>
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <FieldDescription>At least 8 characters.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="confirmPassword">Confirm password</FieldLabel>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Field>
          <Button type="submit" disabled={!hydrated || pending} className="w-full">
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Creating account…" : "Create account"}
          </Button>
          <FieldDescription className="text-center">
            Already have an account? <Link href="/login">Sign in</Link>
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
`;
}

function forgotPasswordFormFile(
  formPath: string,
  authClientPath: string,
): string {
  return `"use client";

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

import { authClient } from ${quote(importPath(formPath, authClientPath))};

export function ForgotPasswordForm() {
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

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
`;
}

function resetPasswordFormFile(
  formPath: string,
  authClientPath: string,
): string {
  return `"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

import { authClient } from ${quote(importPath(formPath, authClientPath))};

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated) return;
    setError(null);

    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirmPassword") ?? "");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    const result = await authClient.resetPassword({
      newPassword: password,
      token,
    });

    if (result.error) {
      setError(result.error.message ?? "Could not reset the password.");
      setPending(false);
      return;
    }

    router.push("/login");
    router.refresh();
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          This link is invalid or expired.
        </p>
        <Link
          className="text-sm underline underline-offset-4"
          href="/forgot-password"
        >
          Request a new link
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
          <FieldLabel htmlFor="password">New password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <FieldDescription>At least 8 characters.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="confirmPassword">Confirm password</FieldLabel>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Field>
          <Button type="submit" disabled={!hydrated || pending} className="w-full">
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Saving…" : "Set new password"}
          </Button>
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
`;
}

function forgotPasswordPageFile(
  pagePath: string,
  formPath: string,
): string {
  return `import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dashild/admin/ui/card";

import { ForgotPasswordForm } from ${quote(importPath(pagePath, formPath))};

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle asChild>
            <h1>Forgot password</h1>
          </CardTitle>
          <CardDescription>
            Enter your email and we will send you a reset link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm />
        </CardContent>
      </Card>
    </main>
  );
}
`;
}

function resetPasswordPageFile(
  pagePath: string,
  formPath: string,
): string {
  return `import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dashild/admin/ui/card";

import { ResetPasswordForm } from ${quote(importPath(pagePath, formPath))};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle asChild>
            <h1>Reset password</h1>
          </CardTitle>
          <CardDescription>Choose a new password for your account.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResetPasswordForm token={token ?? ""} />
        </CardContent>
      </Card>
    </main>
  );
}
`;
}

function authPageFile(
  pagePath: string,
  formPath: string,
  mode: "login" | "signup",
): string {
  const formImport = quote(importPath(pagePath, formPath));

  if (mode === "login") {
    return `import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dashild/admin/ui/card";

import { LoginForm } from ${formImport};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle asChild>
            <h1>Sign in</h1>
          </CardTitle>
          <CardDescription>
            Use your email and password to open the panel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm next={next} />
        </CardContent>
      </Card>
    </main>
  );
}
`;
  }

  return `import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dashild/admin/ui/card";

import { SignupForm } from ${formImport};

export const dynamic = "force-dynamic";

export default function SignupPage() {
  const disabled = process.env.ALLOW_SIGNUP === "false";

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle asChild>
            <h1>{disabled ? "Sign-up disabled" : "Create account"}</h1>
          </CardTitle>
          <CardDescription>
            {disabled
              ? "Ask an administrator for an invitation."
              : "Create your account. An administrator can grant access later."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {disabled ? (
            <p className="text-sm text-muted-foreground">
              Already have an account? <Link href="/login">Sign in</Link>
            </p>
          ) : (
            <SignupForm />
          )}
        </CardContent>
      </Card>
    </main>
  );
}
`;
}

function panelFile(
  panelPath: string,
  authProvider: AuthProvider,
  sessionPath?: string,
  signOutPath?: string,
  panelFilePath?: string,
): string {
  if (authProvider === "better-auth" && sessionPath && signOutPath && panelFilePath) {
    return `import { definePanel, type CurrentUser } from "@dashild/core";

import { signOut } from ${quote(importPath(panelFilePath, signOutPath))};
import { getCurrentUser } from ${quote(importPath(panelFilePath, sessionPath))};

/**
 * Panel configuration.
 *
 * Better Auth is wired in lib/auth.ts. The other packages never import it:
 * the panel only needs getCurrentUser and signOut.
 */
export const panel = definePanel<CurrentUser>({
  title: "Admin",
  path: ${quote(panelPath)},
  locale: "en",
  resources: [],
  widgets: [],
  auth: {
    getCurrentUser,
    signOut,
  },
});
`;
  }

  return `import { definePanel, type CurrentUser } from "@dashild/core";

/**
 * Panel configuration.
 *
 * Dashild never touches your auth files. Complete this adapter: return the
 * signed-in user or null. Organization fields are optional; add them when the
 * app has organizations.
 */
async function getCurrentUser(): Promise<CurrentUser | null> {
  // TODO: replace with your authentication adapter.
  return null;
}

export const panel = definePanel({
  title: "Admin",
  path: ${quote(panelPath)},
  locale: "en",
  resources: [],
  widgets: [],
  auth: {
    getCurrentUser,
  },
});
`;
}

function policiesFile(): string {
  return `import { definePolicies, type CurrentUser } from "@dashild/core";

/**
 * Server policies.
 *
 * getCurrentUser can supply organizationId and roles directly, or you can
 * resolve them here with organizationOf/rolesOf. Use hasRole(ctx, "admin")
 * for role checks.
 *
 * Fail closed: a resource without an entry here is denied, even if it exists
 * in Prisma. Add one entry per resource, with its scope and permissions.
 */
export const policies = definePolicies<CurrentUser>({
  resources: {},
});
`;
}

function actionsFile(): string {
  return `import type { ActionHandler, CurrentUser } from "@dashild/core";

/**
 * Custom action handlers, keyed by Prisma model and action name.
 *
 * The action itself is declared in the resource (table.actions/form.actions);
 * the handler lives here because it runs on the server. Use the \`db\` passed in
 * the context instead of importing Prisma directly: it already carries the
 * active policy scope.
 */
export const resourceActions: Record<
  string,
  Record<string, ActionHandler<CurrentUser>>
> = {};
`;
}

function iconsFile(): string {
  return `"use client";

import type { ElementType } from "react";

import { IconProvider } from "@dashild/admin";

/**
 * App icon registry.
 *
 * Add any React icon component here under the name used by
 * \`navigation.icon\` or \`action.icon\`.
 */
export const icons: Record<string, ElementType> = {};

export function AppIconProvider({ children }: { children: React.ReactNode }) {
  return <IconProvider icons={icons}>{children}</IconProvider>;
}
`;
}

function runtimeFile(
  metadataPath: string,
  prismaPath: string,
  runtimePath: string,
): string {
  return `import type { CurrentUser, DashildMetadata } from "@dashild/core";
import { createDashildRuntime } from "@dashild/core/server";

import metadataJson from ${quote(importPath(runtimePath, metadataPath))};
import { prisma } from ${quote(importPath(runtimePath, prismaPath))};

import { resourceActions } from "./actions";
import { panel } from "./panel";
import { policies } from "./policies";

const metadata = metadataJson as unknown as DashildMetadata;

/**
 * App runtime.
 *
 * The generic query and write logic lives in @dashild/core/server. This file
 * only wires the app's Prisma client, metadata, policies and action handlers.
 */
export const runtime = createDashildRuntime<CurrentUser>({
  prisma,
  metadata,
  resources: panel.resources,
  policies,
  locale: panel.locale,
  formatLocale: panel.formatLocale,
  timezone: panel.timezone,
  actions: resourceActions,
});
`;
}

function safeRedirectFile(): string {
  return `/**
 * Returns a same-origin path for a post-login redirect.
 *
 * Rejects protocol-relative URLs (\`//host\`), backslashes (\`/\\host\`) and
 * control characters, then parses the value against a fixed origin. The
 * fallback is always used on anything suspicious.
 */
/**
 * @param {string | null | undefined} value
 * @param {string} fallback
 * @returns {string}
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback: string,
): string {
  if (!value) return fallback;
  if (/[\\\\\\u0000-\\u001f\\u007f]/.test(value)) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;

  try {
    const url = new URL(value, "http://dashild.local");
    if (url.origin !== "http://dashild.local") return fallback;
    return \`\${url.pathname}\${url.search}\${url.hash}\`;
  } catch {
    return fallback;
  }
}
`;
}

function serverFile(serverPath: string, safeRedirectPath: string): string {
  return `"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  matchLocale,
  translate,
  type CurrentUser,
  type WidgetPreferencesSaveResult,
} from "@dashild/core";
import type {
  RelationActionInput,
  RuntimeActionInput,
  RuntimeActionResult,
  RuntimeExportResult,
  RuntimeImportResult,
  RuntimeRelationMutationInput,
  RuntimeRelationMutationResult,
  RuntimeSaveResult,
} from "@dashild/core/server";

import { panel } from "./panel";
import { runtime } from "./runtime";
import { safeRedirectPath } from ${quote(importPath(serverPath, safeRedirectPath))};

/**
 * Returns a runtime view bound to this user's language for the request.
 */
function scopedRuntime(user: CurrentUser) {
  const locale = matchLocale(user.locale) ?? matchLocale(panel.locale) ?? "en";
  return {
    locale,
    runtime:
      typeof runtime.withLocale === "function"
        ? runtime.withLocale(locale, panel.formatLocale)
        : runtime,
  };
}

/**
 * Server actions for the panel.
 *
 * The client sends a slug, an id and values; it never sends a where, a policy
 * or an organization scope. The runtime resolves and enforces all of them.
 */

const THEME_COOKIE = "dashild_theme";

export async function toggleTheme(formData: FormData): Promise<void> {
  const store = await cookies();
  const current = store.get(THEME_COOKIE)?.value;
  const requested = formData.get("mode");
  const next =
    requested === "light" || requested === "dark" || requested === "system"
      ? requested
      : current === "dark"
        ? "system"
        : current === "system"
          ? "light"
          : "dark";

  store.set(THEME_COOKIE, next, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  const target = formData.get("next");
  const safeTarget = safeRedirectPath(
    typeof target === "string" ? target : null,
    panel.path,
  );

  redirect(safeTarget);
}

export async function exportResource(input: {
  slug: string;
  params?: Record<string, string | string[] | undefined>;
}): Promise<RuntimeExportResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  const resource = panel.resources.find(
    (entry) => entry.navigation.slug === input.slug,
  );
  if (!resource) {
    return {
      ok: false,
      message: translate(panel.locale, "error.resourceNotFound"),
    };
  }

  return requestRuntime.exportCsv(resource, input.params ?? {}, user);
}

export async function importResource(input: {
  slug: string;
  csv: string;
}): Promise<RuntimeImportResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  const resource = panel.resources.find(
    (entry) => entry.navigation.slug === input.slug,
  );
  if (!resource) {
    return {
      ok: false,
      message: translate(panel.locale, "error.resourceNotFound"),
    };
  }

  return requestRuntime.importCsv(resource, input.csv, user);
}

export async function saveResource(input: {
  slug: string;
  id?: string;
  values: Record<string, unknown>;
}): Promise<RuntimeSaveResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  const result = await requestRuntime.save(input, user);
  if (!result.ok) return result;

  revalidatePath(\`\${panel.path}/\${input.slug}\`);
  redirect(\`\${panel.path}/\${input.slug}?flash=saved\`);
}

export async function deleteResource(input: {
  slug: string;
  id: string;
}): Promise<RuntimeSaveResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  const result = await requestRuntime.remove(input, user);
  if (!result.ok) return result;

  revalidatePath(\`\${panel.path}/\${input.slug}\`);
  redirect(\`\${panel.path}/\${input.slug}?flash=deleted\`);
}

export async function runResourceAction(
  input: RuntimeActionInput,
): Promise<RuntimeActionResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  return requestRuntime.runAction(input, user);
}

export async function saveWidgetPreferences(
  formData: FormData,
): Promise<WidgetPreferencesSaveResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return {
      ok: false,
      message: translate(panel.locale, "error.session"),
    };
  }
  const adapter = panel.widgetPreferences;
  if (!adapter?.save) {
    return {
      ok: false,
      message: translate(panel.locale, "widget.preferencesUnavailable"),
    };
  }

  const rawIds = formData.get("widgetIds");
  if (typeof rawIds !== "string") {
    return {
      ok: false,
      message: translate(panel.locale, "widget.preferencesInvalid"),
    };
  }
  let ids: string[] = [];
  try {
    const parsed = JSON.parse(rawIds);
    if (!Array.isArray(parsed)) throw new Error("not an array");
    const orderedDefinitions = [...(panel.widgets ?? [])].sort(
      (left, right) => (left.sort ?? 0) - (right.sort ?? 0),
    );
    const allowedIds = new Set(
      orderedDefinitions.map(
        (definition, index) => definition.id ?? \`\${definition.type}-\${index}\`,
      ),
    );
    ids = [
      ...new Set(
        parsed.filter(
          (entry): entry is string =>
            typeof entry === "string" &&
            entry.trim() !== "" &&
            allowedIds.has(entry),
        ),
      ),
    ];
  } catch {
    return {
      ok: false,
      message: translate(panel.locale, "widget.preferencesInvalid"),
    };
  }

  const hidden = ids.filter((id) => formData.get(\`hidden:\${id}\`) === "on");
  const widths: Record<string, "full" | "half" | "third" | "two-thirds"> = {};
  const allowedWidths = new Set(["full", "half", "third", "two-thirds"]);
  for (const id of ids) {
    const width = formData.get(\`width:\${id}\`);
    if (typeof width === "string" && allowedWidths.has(width)) {
      widths[id] = width as "full" | "half" | "third" | "two-thirds";
    }
  }
  const positions = new Map(ids.map((id, index) => [id, index]));
  const order = [...ids].sort((left, right) => {
    const leftOrder = Number(formData.get(\`order:\${left}\`) ?? 0);
    const rightOrder = Number(formData.get(\`order:\${right}\`) ?? 0);
    const safeLeft = Number.isFinite(leftOrder) ? leftOrder : 0;
    const safeRight = Number.isFinite(rightOrder) ? rightOrder : 0;
    return (
      safeLeft -
      safeRight ||
      (positions.get(left) ?? 0) - (positions.get(right) ?? 0)
    );
  });

  const { locale, runtime: requestRuntime } = scopedRuntime(user);
  try {
    await requestRuntime.saveWidgetPreferences(user, adapter, {
      order,
      widths,
      hidden,
    });
  } catch (error) {
    console.error("[dashild] widget preferences save failed", error);
    return {
      ok: false,
      message: translate(locale, "widget.preferencesFailed"),
    };
  }
  revalidatePath(panel.path);
  return { ok: true };
}

export async function mutateRelation(
  input: RuntimeRelationMutationInput,
): Promise<RuntimeRelationMutationResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);
  return requestRuntime.relationMutation(input, user);
}

export async function runRelationAction(
  input: RelationActionInput,
): Promise<RuntimeSaveResult> {
  const user = await panel.auth.getCurrentUser();
  if (!user) {
    return { ok: false, message: translate(panel.locale, "error.session") };
  }
  const { runtime: requestRuntime } = scopedRuntime(user);

  const result = await requestRuntime.relationAction(input, user);
  if (result.ok) {
    revalidatePath(
      \`\${panel.path}/\${input.parentSlug}/\${input.parentId}\`,
    );
  }
  return result;
}
`;
}

function registryFile(): string {
  return `"use client";

import { RegistryProvider } from "@dashild/admin";

/**
 * App registry for custom cells and fields.
 *
 * Register components with registerCell/registerField from @dashild/core:
 *
 *   registerCell("avatar", AvatarCell);
 *   registerField("color", ColorField);
 *
 * The provider is a client component because the renderers are functions.
 */
export function AppRegistryProvider({ children }: { children: React.ReactNode }) {
  return <RegistryProvider>{children}</RegistryProvider>;
}
`;
}

function organizationFile(
  organizationPath: string,
  prismaModule: string,
): string {
  return `import { cookies } from "next/headers";

import { prisma } from ${quote(importPath(organizationPath, prismaModule))};

export const ORGANIZATION_COOKIE = "dashild_organization";

export interface OrganizationOption {
  id: string;
  name: string;
}

/**
 * Organizations the user may see and the active one for this request.
 *
 * Admins can switch to any organization; a member only sees their own.
 */
export async function getOrganizationContext(user: {
  organizationId?: string | null;
  roles?: string[];
}): Promise<{
  organizations: OrganizationOption[];
  activeOrganizationId: string | null;
}> {
  const isAdmin = user.roles?.includes("ADMIN") ?? false;

  const organizations = await prisma.organization.findMany({
    where: isAdmin ? {} : { id: user.organizationId ?? "__none__" },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const store = await cookies();
  const requested = store.get(ORGANIZATION_COOKIE)?.value;
  const allowed =
    Boolean(requested) &&
    organizations.some((organization) => organization.id === requested);
  const active = allowed && requested
    ? requested
    : user.organizationId &&
        organizations.some(
          (organization) => organization.id === user.organizationId,
        )
      ? user.organizationId
      : organizations[0]?.id ?? null;

  return { organizations, activeOrganizationId: active };
}
`;
}

function organizationActionsFile(
  actionsPath: string,
  sessionModule: string,
  organizationModule: string,
  prismaModule: string,
  panelPath: string,
  safeRedirectPath: string,
): string {
  return `"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from ${quote(importPath(actionsPath, prismaModule))};
import { ORGANIZATION_COOKIE } from ${quote(
    importPath(actionsPath, organizationModule),
  )};
import { getCurrentUser } from ${quote(importPath(actionsPath, sessionModule))};
import { safeRedirectPath } from ${quote(importPath(actionsPath, safeRedirectPath))};

export async function switchOrganization(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const target = formData.get("organizationId") ?? formData.get("organization");
  const next = formData.get("next");
  const safeNext = safeRedirectPath(
    typeof next === "string" ? next : null,
    ${quote(panelPath)},
  );

  if (!user || typeof target !== "string") redirect(safeNext);

  const isAdmin = user.roles?.includes("ADMIN") ?? false;

  if (isAdmin) {
    const exists = await prisma.organization.findUnique({
      where: { id: target },
      select: { id: true },
    });
    if (!exists) redirect(safeNext);
  } else if (target !== user.organizationId) {
    redirect(safeNext);
  }

  const store = await cookies();
  store.set(ORGANIZATION_COOKIE, target, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  redirect(safeNext);
}
`;
}

function routeFile(
  routePath: string,
  panelModule: string,
  policiesModule: string,
  runtimeModule: string,
  serverModule: string,
  iconsModule: string,
  registryModule: string,
  organization?: { contextModule: string; actionsModule: string },
): string {
  const organizationImports = organization
    ? `import { getOrganizationContext } from ${quote(importPath(routePath, organization.contextModule))};
import { switchOrganization } from ${quote(importPath(routePath, organization.actionsModule))};
`
    : "";
  const organizationBody = organization
    ? `  const user = await panel.auth.getCurrentUser();
  const organization = user ? await getOrganizationContext(user) : null;
`
    : "";
  const organizationProps = organization
    ? `        organizations={organization?.organizations}
        activeOrganizationId={organization?.activeOrganizationId}
        switchOrganization={switchOrganization}
`
    : "";

  return `import { cookies } from "next/headers";

import { DEFAULT_THEME_MODE, type ThemeMode } from "@dashild/admin";
import { AdminPage } from "@dashild/admin/server";

import { AppIconProvider } from ${quote(importPath(routePath, iconsModule))};
import { AppRegistryProvider } from ${quote(importPath(routePath, registryModule))};
import { panel } from ${quote(importPath(routePath, panelModule))};
import { policies } from ${quote(importPath(routePath, policiesModule))};
import { runtime } from ${quote(importPath(routePath, runtimeModule))};
import {
  deleteResource,
  exportResource,
  importResource,
  mutateRelation,
  runRelationAction,
  saveWidgetPreferences,
  runResourceAction,
  saveResource,
  toggleTheme,
} from ${quote(importPath(routePath, serverModule))};
${organizationImports}
/**
 * Dashild mount route.
 *
 * Routing, policy and data loading live in @dashild/admin/server. This file
 * only wires the app's session and server actions.
 */

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

const THEME_COOKIE = "dashild_theme";

export default async function DashildPage({
  params,
  searchParams,
}: {
  params: Promise<{ dashild?: string[] }>;
  searchParams: Promise<SearchParams>;
}) {
  const store = await cookies();
  const cookieTheme = store.get(THEME_COOKIE)?.value;
  const theme: ThemeMode =
    cookieTheme === "light" || cookieTheme === "dark" || cookieTheme === "system"
      ? cookieTheme
      : panel.theme?.defaultMode ?? DEFAULT_THEME_MODE;
${organizationBody}
  return (
    <AppRegistryProvider>
      <AdminPage
        panel={panel}
        policies={policies}
        runtime={runtime}
        saveAction={saveResource}
        deleteAction={deleteResource}
        runAction={runResourceAction}
        relationAction={runRelationAction}
        relationMutationAction={mutateRelation}
        widgetPreferencesAction={
          panel.widgetPreferences?.save ? saveWidgetPreferences : undefined
        }
        IconProvider={AppIconProvider}
        params={params}
        searchParams={searchParams}
        theme={theme}
        themeToggle={panel.theme?.toggle ?? false}
        themeAction={toggleTheme}
        exportAction={exportResource}
        importAction={importResource}
${organizationProps}      />
    </AppRegistryProvider>
  );
}
`;
}

function withMarker(content: string): string {
  const marker = `// dashild:generated ${CLI_VERSION}`;
  if (content.startsWith('"use client";')) {
    return content.replace('"use client";', `"use client";\n\n${marker}`);
  }
  if (content.startsWith('"use server";')) {
    return content.replace('"use server";', `"use server";\n\n${marker}`);
  }
  return `${marker}\n${content}`;
}

export function planInit(options: InitOptions): InitPlan {
  const cwd = resolve(options.cwd);
  const locale = options.locale ?? "en";
  const requestedAuth = options.auth ?? "none";

  if (requestedAuth !== "none" && requestedAuth !== "better-auth") {
    throw new Error(
      cliMessage(locale, "init.auth.invalid", {
        provider: requestedAuth,
      }),
    );
  }

  const authProvider = requestedAuth as AuthProvider;
  const tenancy = Boolean(options.tenancy);
  if (tenancy && authProvider !== "better-auth") {
    throw new Error(cliMessage(locale, "init.tenancy.auth"));
  }
  const packageJsonPath = resolve(cwd, "package.json");

  if (!existsSync(packageJsonPath)) {
    throw new Error(
      cliMessage(locale, "init.notNext", { path: relative(process.cwd(), cwd) }),
    );
  }

  const packageJson = JSON.parse(
    readFileSync(packageJsonPath, "utf8"),
  ) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
  };

  if (
    !packageJson.dependencies?.next &&
    !packageJson.devDependencies?.next
  ) {
    throw new Error(
      cliMessage(locale, "init.notNext", { path: relative(process.cwd(), cwd) }),
    );
  }

  let metadataPath: string;
  let metadataSchemaPath: string | undefined;

  if (options.metadataPath) {
    metadataPath = resolve(cwd, options.metadataPath);
  } else {
    metadataPath = findMetadata(cwd, options.metadata, locale);
    metadataSchemaPath = readMetadata(metadataPath, locale).schemaPath;
  }

  const warnings: string[] = [];
  const appDir = appDirectory(cwd);
  const panelPath = chooseRoute(cwd, appDir, options.path, locale, warnings);

  const dashildDir = resolve(cwd, "src/dashild");
  const panelFilePath = resolve(dashildDir, "panel.ts");
  const runtimePath = resolve(dashildDir, "runtime.ts");
  const prisma = prismaModule(cwd);
  if (!prisma.found) {
    warnings.push(
      cliMessage(locale, "init.warning.prisma", {
        path: relative(cwd, prisma.path),
      }),
    );
  }

  const schemaCandidates = [
    options.schemaPath ? resolve(cwd, options.schemaPath) : undefined,
    metadataSchemaPath,
    resolve(cwd, "prisma/schema.prisma"),
    resolve(cwd, "schema.prisma"),
  ].filter((path): path is string => Boolean(path));
  const schemaPath = schemaCandidates.find((path) => existsSync(path));
  const schemaSource = schemaPath ? readFileSync(schemaPath, "utf8") : "";
  const provider = schemaSource ? prismaProvider(schemaSource) : "postgresql";

  if (tenancy) {
    const existing = authModelNames(schemaSource);
    if (existing.length > 0) {
      throw new Error(
        cliMessage(locale, "init.tenancy.models", {
          models: existing.join(", "),
        }),
      );
    }
  }

  const routePath = resolve(
    appDir,
    routeDirectory(panelPath),
    "[[...dashild]]/page.tsx",
  );

  const libDir = libDirectory(cwd, appDir);
  const sessionPath = resolve(libDir, "session.ts");
  const safeRedirectPath = resolve(libDir, "safe-redirect.ts");
  const organizationPath = resolve(libDir, "organization.ts");
  const organizationActionsPath = resolve(
    dashildDir,
    "organization-actions.ts",
  );

  const files: InitFile[] = [
    {
      path: panelFilePath,
      content: panelFile(panelPath, "none"),
    },
    {
      path: resolve(dashildDir, "policies.ts"),
      content: policiesFile(),
    },
    {
      path: resolve(dashildDir, "actions/index.ts"),
      content: actionsFile(),
    },
    {
      path: resolve(dashildDir, "icons.tsx"),
      content: iconsFile(),
    },
    {
      path: runtimePath,
      content: runtimeFile(metadataPath, prisma.path, runtimePath),
    },
    {
      path: resolve(dashildDir, "server.ts"),
      content: serverFile(
        resolve(dashildDir, "server.ts"),
        safeRedirectPath,
      ),
    },
    {
      path: safeRedirectPath,
      content: safeRedirectFile(),
    },
    {
      path: resolve(dashildDir, "registry.tsx"),
      content: registryFile(),
    },
    {
      path: routePath,
      content: routeFile(
        routePath,
        panelFilePath,
        resolve(dashildDir, "policies.ts"),
        runtimePath,
        resolve(dashildDir, "server.ts"),
        resolve(dashildDir, "icons.tsx"),
        resolve(dashildDir, "registry.tsx"),
        tenancy
          ? {
              contextModule: organizationPath,
              actionsModule: organizationActionsPath,
            }
          : undefined,
      ),
    },
  ];

  if (tenancy) {
    files.push({
      path: organizationPath,
      content: organizationFile(organizationPath, prisma.path),
    });
    files.push({
      path: organizationActionsPath,
      content: organizationActionsFile(
        organizationActionsPath,
        sessionPath,
        organizationPath,
        prisma.path,
        panelPath,
        safeRedirectPath,
      ),
    });
  }

  const appends: InitAppend[] = [];

  if (authProvider === "better-auth") {
    const componentsDir = componentsDirectory(cwd, appDir);
    const authPath = resolve(libDir, "auth.ts");
    const authClientPath = resolve(libDir, "auth-client.ts");
    const authActionsPath = resolve(libDir, "auth-actions.ts");
    const emailPath = resolve(libDir, "email.ts");
    const apiRoutePath = resolve(appDir, "api/auth/[...all]/route.ts");
    const loginFormPath = resolve(
      componentsDir,
      "dashild/login-form.tsx",
    );
    const signupFormPath = resolve(
      componentsDir,
      "dashild/signup-form.tsx",
    );
    const forgotPasswordFormPath = resolve(
      componentsDir,
      "dashild/forgot-password-form.tsx",
    );
    const resetPasswordFormPath = resolve(
      componentsDir,
      "dashild/reset-password-form.tsx",
    );
    const loginPagePath = resolve(appDir, "login/page.tsx");
    const signupPagePath = resolve(appDir, "signup/page.tsx");
    const forgotPasswordPagePath = resolve(
      appDir,
      "forgot-password/page.tsx",
    );
    const resetPasswordPagePath = resolve(appDir, "reset-password/page.tsx");

    files[0] = {
      path: panelFilePath,
      content: panelFile(
        panelPath,
        "better-auth",
        sessionPath,
        authActionsPath,
        panelFilePath,
      ),
    };

    files.push(
      {
        path: authPath,
        content: betterAuthFile(authPath, prisma.path, provider, emailPath),
      },
      { path: emailPath, content: emailFile() },
      { path: authClientPath, content: authClientFile() },
      {
        path: sessionPath,
        content: sessionFile(
          sessionPath,
          authPath,
          tenancy
            ? { prismaModule: prisma.path, organizationModule: organizationPath }
            : undefined,
        ),
      },
      {
        path: authActionsPath,
        content: authActionsFile(authActionsPath, authPath),
      },
      {
        path: apiRoutePath,
        content: apiAuthRouteFile(apiRoutePath, authPath),
      },
      {
        path: loginFormPath,
        content: loginFormFile(
          loginFormPath,
          authClientPath,
          panelPath,
          safeRedirectPath,
        ),
      },
      {
        path: signupFormPath,
        content: signupFormFile(signupFormPath, authClientPath, panelPath),
      },
      {
        path: forgotPasswordFormPath,
        content: forgotPasswordFormFile(
          forgotPasswordFormPath,
          authClientPath,
        ),
      },
      {
        path: resetPasswordFormPath,
        content: resetPasswordFormFile(resetPasswordFormPath, authClientPath),
      },
      {
        path: loginPagePath,
        content: authPageFile(loginPagePath, loginFormPath, "login"),
      },
      {
        path: signupPagePath,
        content: authPageFile(signupPagePath, signupFormPath, "signup"),
      },
      {
        path: forgotPasswordPagePath,
        content: forgotPasswordPageFile(
          forgotPasswordPagePath,
          forgotPasswordFormPath,
        ),
      },
      {
        path: resetPasswordPagePath,
        content: resetPasswordPageFile(
          resetPasswordPagePath,
          resetPasswordFormPath,
        ),
      },
    );

    if (schemaPath) {
      const existingModels = authModelNames(schemaSource);
      if (existingModels.length > 0) {
        warnings.push(
          cliMessage(locale, "init.auth.models", {
            models: existingModels.join(", "),
            path: relative(cwd, schemaPath),
          }),
        );
      } else {
        appends.push({
          path: schemaPath,
          content: betterAuthModels(tenancy),
        });
      }
    } else {
      warnings.push(cliMessage(locale, "init.auth.schemaMissing"));
    }

    const envPath = resolve(cwd, ".env.example");
    const env = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
    const authKeys = [
      [
        "BETTER_AUTH_SECRET",
        '# Generate with: openssl rand -base64 32\nBETTER_AUTH_SECRET=""',
      ],
      [
        "BETTER_AUTH_URL",
        '# Public origin of the app; it must match the browser URL.\nBETTER_AUTH_URL="http://localhost:3000"',
      ],
      [
        "ALLOW_SIGNUP",
        '# Set to false to close public sign-up.\nALLOW_SIGNUP="false"',
      ],
      [
        "REQUIRE_EMAIL_VERIFICATION",
        '# Set to true to require the verification link.\nREQUIRE_EMAIL_VERIFICATION="true"',
      ],
    ] as const;
    const missingAuth = authKeys.filter(
      ([key]) => !new RegExp(`^${key}=`, "m").test(env),
    );

    if (missingAuth.length > 0) {
      const separator = env === "" || env.endsWith("\n") ? "" : "\n";
      appends.push({
        path: envPath,
        content: `${separator}\n# Better Auth\n${missingAuth
          .map(([, line]) => line)
          .join("\n")}\n`,
      });
    }

    if (!env.includes("RESEND_API_KEY") && !env.includes("EMAIL_FROM")) {
      appends.push({
        path: envPath,
        content:
          '\n# Email (optional). sendEmail uses Resend when RESEND_API_KEY is set.\n# RESEND_API_KEY=""\n# EMAIL_FROM="Dashild <no-reply@example.com>"\n',
      });
    }

    // `.env` is what the app reads; `.env.example` is written empty on purpose.
    const realEnvPath = resolve(cwd, ".env");
    const envSource = existsSync(realEnvPath)
      ? readFileSync(realEnvPath, "utf8")
      : env;
    const secret = envSource.match(/^BETTER_AUTH_SECRET=(.*)$/m);
    if (
      secret?.[1] !== undefined &&
      !secret[1].replace(/["']/g, "").trim()
    ) {
      warnings.push(cliMessage(locale, "init.auth.secret"));
    }

    const installedAuth =
      packageJson.dependencies?.["better-auth"] ??
      packageJson.devDependencies?.["better-auth"];
    if (!installedAuth) {
      packageJson.dependencies = {
        ...packageJson.dependencies,
        "better-auth": BETTER_AUTH_VERSION,
      };
    }
  }

  if (!options.force) {
    const existing = files.find((file) => existsSync(file.path));
    if (existing) {
      throw new Error(
        cliMessage(locale, "init.exists", {
          path: relative(cwd, existing.path),
        }),
      );
    }
  }

  const installed = {
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
  };
  const missing = ["@dashild/admin", "@dashild/core", "@dashild/prisma"].filter(
    (name) => !installed[name],
  );
  if (missing.length > 0) {
    warnings.push(
      cliMessage(locale, "init.warning.deps", {
        packages: missing.join(", "),
      }),
    );
  }

  const scriptAdded = !packageJson.scripts?.dashild;
  if (scriptAdded) {
    packageJson.scripts = {
      ...packageJson.scripts,
      dashild: "dashild",
    };
  }

  const glueFiles = new Set(
    [
      panelFilePath,
      resolve(dashildDir, "policies.ts"),
      resolve(dashildDir, "actions/index.ts"),
      resolve(dashildDir, "icons.tsx"),
      runtimePath,
      resolve(dashildDir, "server.ts"),
      resolve(dashildDir, "registry.tsx"),
      routePath,
      organizationActionsPath,
      sessionPath,
      resolve(libDir, "auth-actions.ts"),
    ].filter((path): path is string => Boolean(path)),
  );
  for (const file of files) {
    if (glueFiles.has(file.path)) file.content = withMarker(file.content);
  }

  return {
    cwd,
    appDir,
    panelPath,
    authProvider,
    files,
    appends,
    packageJsonPath,
    packageJson: `${JSON.stringify(packageJson, null, 2)}\n`,
    scriptAdded,
    warnings,
  };
}

export function applyInit(plan: InitPlan): void {
  for (const file of plan.files) {
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.content, "utf8");
  }

  for (const append of plan.appends) {
    mkdirSync(dirname(append.path), { recursive: true });
    const existing = existsSync(append.path)
      ? readFileSync(append.path, "utf8")
      : "";
    writeFileSync(append.path, existing + append.content, "utf8");
  }

  writeFileSync(plan.packageJsonPath, plan.packageJson, "utf8");
}

export function formatInitPlan(plan: InitPlan, locale: Locale = "en"): string {
  const lines = ["dashild init", ""];
  lines.push(`Panel: ${plan.panelPath}`);
  lines.push(`Auth: ${plan.authProvider}`);

  for (const warning of plan.warnings) {
    lines.push(`⚠ ${warning}`);
  }

  lines.push("", cliMessage(locale, "init.plan"));

  for (const file of plan.files) {
    lines.push(`  create ${relative(plan.cwd, file.path)}`);
  }

  for (const append of plan.appends) {
    lines.push(`  append ${relative(plan.cwd, append.path)}`);
  }

  if (plan.scriptAdded) {
    lines.push(`  update ${relative(plan.cwd, plan.packageJsonPath)}`);
  }

  return lines.join("\n");
}
