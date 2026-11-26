"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSession } from "@/lib/auth/session-context";

const NAV = [
  { href: "/emails", label: "Emails" },
  { href: "/send", label: "Send" },
  { href: "/logs", label: "Logs" },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, session, logout } = useSession();

  useEffect(() => {
    if (status === "loading") return;
    if (status === "anonymous") {
      router.replace("/login");
      return;
    }
    if (status === "forbidden") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status !== "authenticated") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-6">
        <p className="text-sm text-muted">Checking session…</p>
      </main>
    );
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl px-6 py-8 md:px-10">
      <header className="fade-up flex flex-col gap-6 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-teal uppercase">
            Eislett Technologies
          </p>
          <h1 className="brand-mark mt-2 text-3xl text-ink md:text-4xl">
            Newsletters
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <nav className="flex flex-wrap gap-1 rounded-full bg-[color-mix(in_oklab,white_45%,transparent)] p-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="nav-link text-sm font-medium"
                data-active={pathname.startsWith(item.href)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 pl-1">
            <span className="hidden text-sm text-muted sm:inline">
              {session?.profile.email}
            </span>
            <button
              type="button"
              className="btn btn-ghost min-h-10 px-3 text-sm"
              onClick={() => {
                void logout().then(() => router.replace("/login"));
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="fade-up-delay py-8">{children}</div>
    </div>
  );
}
