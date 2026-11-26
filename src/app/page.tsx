"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth/session-context";

export default function HomePage() {
  const router = useRouter();
  const { status } = useSession();

  useEffect(() => {
    if (status === "loading") return;
    if (status === "authenticated") {
      router.replace("/emails");
      return;
    }
    router.replace("/login");
  }, [status, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <p className="text-muted text-sm tracking-wide">Opening console…</p>
    </main>
  );
}
