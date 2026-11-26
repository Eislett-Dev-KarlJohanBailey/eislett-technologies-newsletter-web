"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session-context";

export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status === "authenticated") router.replace("/emails");
  }, [status, router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login({ email, password });
      router.replace("/emails");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Unable to sign in.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center px-6 py-16 md:px-10">
      <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="fade-up max-w-xl">
          <p className="mb-4 text-sm font-semibold tracking-[0.18em] text-teal uppercase">
            Admin console
          </p>
          <h1 className="brand-mark text-[clamp(2.8rem,7vw,5rem)] leading-[0.95] text-ink">
            Eislett
            <span className="block text-teal">Newsletters</span>
          </h1>
          <div className="accent-line mt-6" />
          <p className="fade-up-delay mt-6 max-w-md text-lg leading-relaxed text-muted">
            Sign in to manage recipient lists, dispatch Notion campaigns, and
            review delivery logs.
          </p>
        </section>

        <section className="fade-up-late panel mx-auto w-full max-w-md p-7 md:p-8">
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-ink">
            Admin login
          </h2>
          <p className="mt-2 text-sm text-muted">
            Use your Eislett account with newsletter permissions.
          </p>

          <form className="mt-7 space-y-4" onSubmit={onSubmit}>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-ink-soft">Email</span>
              <input
                className="field"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium text-ink-soft">Password</span>
              <div className="relative">
                <input
                  className="field pr-12"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted transition-colors hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </label>

            {error ? (
              <p className="rounded-xl bg-[color-mix(in_oklab,var(--danger)_10%,white)] px-3 py-2 text-sm text-danger">
                {error}
              </p>
            ) : null}

            {status === "forbidden" ? (
              <p className="rounded-xl bg-[color-mix(in_oklab,var(--amber)_12%,white)] px-3 py-2 text-sm text-amber">
                Signed in, but this account lacks newsletter permissions.
              </p>
            ) : null}

            <button className="btn btn-primary w-full" disabled={pending} type="submit">
              {pending ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

function EyeIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
      <path d="M9.9 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17.8 17.8 0 0 1-4.1 4.8" />
      <path d="M6.1 6.1A17.5 17.5 0 0 0 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.9-.8" />
    </svg>
  );
}
