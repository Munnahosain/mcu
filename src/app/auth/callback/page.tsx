 "use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { setAccessToken, setAuthUser } from "@/lib/auth";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("desktop") !== "1") {
      setError("Google sign-in is not enabled for this callback.");
      return;
    }

    const code = params.get("desktop_code");
    const state = params.get("desktop_state");
    if (!code || !state) {
      setError("Desktop sign-in data is missing.");
      return;
    }

    void (async () => {
      try {
        const response = await fetch("/api/auth/google/desktop/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ code, state }),
        });
        const data = await response.json() as {
          success?: boolean;
          accessToken?: string;
          user?: { id: string; name: string; email: string; role?: string; avatarUrl?: string };
          error?: string;
        };
        if (!response.ok || !data.success || !data.accessToken || !data.user) {
          throw new Error(data.error || "Could not complete desktop sign-in.");
        }
        setAccessToken(data.accessToken);
        setAuthUser({ ...data.user, avatarUrl: data.user.avatarUrl || "", signedInAt: Date.now() });
        router.replace("/dashboard/generator");
        router.refresh();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Could not complete desktop sign-in.");
      }
    })();
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
      <p className="text-sm font-semibold text-primary">
        {error || "Signing you in to MCUSTOCK AI..."}
      </p>
    </main>
  );
}