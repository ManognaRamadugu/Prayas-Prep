"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";

type TwoFaStatus = {
  migrationMissing?: boolean;
  isConfigured: boolean;
  totpEnabled: boolean;
  pinEnabled: boolean;
  envCodeConfigured: boolean;
  lockedUntil: string | null;
};

export default function SuperAdminVerifyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TwoFaStatus | null>(null);

  // Verification mode
  const [code, setCode] = useState("");

  // First-time setup state
  const [setupMode, setSetupMode] = useState<"PIN" | "TOTP" | "BOTH">("PIN");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [totpOtpAuthUrl, setTotpOtpAuthUrl] = useState("");
  const [totpCode, setTotpCode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function init() {
      setLoading(true);
      setError("");
      try {
        const res = await apiFetch<TwoFaStatus>("/account/super-admin-2fa/status");
        setStatus(res);

        if (!res.isConfigured && !res.migrationMissing) {
          const gen = await apiFetch<{ secret: string; otpauthUrl: string }>(
            "/account/super-admin-2fa/generate-totp",
            { method: "POST" }
          ).catch(() => null);
          if (gen?.secret) {
            setTotpSecret(gen.secret);
            setTotpOtpAuthUrl(gen.otpauthUrl);
          }
        }
      } catch (err: any) {
        const msg = err?.message || "";
        if (msg.toLowerCase().includes("session")) {
          router.replace("/login");
          return;
        }
        setError(msg || "Unable to verify Super Admin security status.");
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [router]);

  async function handleSignOut() {
    await fetch("/api/auth/super-admin-2fa", { method: "DELETE" }).catch(() => {});
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!code.trim()) {
      setError("Please enter your verification code or security PIN.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/super-admin-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.verified) {
        throw new Error(json?.message || "Invalid verification code or PIN.");
      }
      router.replace("/admin");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInitialSetup(e: FormEvent) {
    e.preventDefault();
    setError("");

    const usePin = setupMode === "PIN" || setupMode === "BOTH";
    const useTotp = setupMode === "TOTP" || setupMode === "BOTH";

    if (usePin) {
      if (pin.trim().length < 4) {
        setError("Security PIN must be at least 4 characters.");
        return;
      }
      if (pin.trim() !== confirmPin.trim()) {
        setError("Security PIN and Confirm PIN do not match.");
        return;
      }
    }

    if (useTotp && !/^\d{6}$/.test(totpCode.trim())) {
      setError("Enter the 6-digit code from your Authenticator app.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/super-admin-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setup",
          ...(usePin ? { pin: pin.trim() } : {}),
          ...(useTotp ? { totpSecret, totpCode: totpCode.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.verified) {
        throw new Error(json?.message || "Unable to save 2FA setup.");
      }
      router.replace("/admin");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Setup failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-br from-[#101d40] via-[#172b45] to-[#0f3668] p-7 text-white">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300/30 bg-blue-500/20 px-3 py-1 text-xs font-bold text-blue-100">
              <ShieldCheck size={14} /> SUPER ADMIN SECURITY GATE
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/90 hover:bg-white/10"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold">
            {status && !status.isConfigured
              ? "Set Up Second-Level Authentication"
              : "Second-Level Verification Required"}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-blue-100/80">
            {status && !status.isConfigured
              ? "Protect the Prayas Prep platform portal from unauthorized logins by configuring your second verification factor."
              : "Password verified. Complete your second-level security check to open the Super Admin portal."}
          </p>
        </div>

        <div className="p-7 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin text-blue-600" />
              Checking Super Admin security policy...
            </div>
          ) : status?.migrationMissing ? (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-blue-900 space-y-2">
              <p className="font-bold">Database Migration Required</p>
              <p>
                Run{" "}
                <code className="font-mono font-semibold">
                  supabase/migrations/20261222120000_super_admin_2fa.sql
                </code>{" "}
                in your Supabase SQL Editor first, or set{" "}
                <code className="font-mono font-semibold">SUPER_ADMIN_2FA_CODE</code>{" "}
                in <code className="font-mono">apps/api/.env</code>.
              </p>
            </div>
          ) : status && !status.isConfigured ? (
            <form onSubmit={handleInitialSetup} className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "PIN", label: "Security PIN", icon: KeyRound },
                    { id: "TOTP", label: "Authenticator", icon: Smartphone },
                    { id: "BOTH", label: "PIN + App", icon: ShieldCheck },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = setupMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSetupMode(opt.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs font-bold transition ${
                        active
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <Icon size={16} />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {(setupMode === "PIN" || setupMode === "BOTH") && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <label className="block text-xs font-bold uppercase text-slate-600">
                    Create Secondary Security PIN (4–20 chars)
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={20}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Enter your secret Super Admin PIN"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase text-slate-600">
                    Confirm Security PIN
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={20}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Re-enter Security PIN"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
                    />
                  </label>
                </div>
              )}

              {(setupMode === "TOTP" || setupMode === "BOTH") && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-bold uppercase text-slate-700">
                    Add to Authenticator App (Google / Microsoft / Authy)
                  </p>
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Setup Key (Base32 Secret):
                    </p>
                    <p className="mt-1 break-all font-mono text-xs font-bold text-[#101d40]">
                      {totpSecret || "Generating secret..."}
                    </p>
                    {totpOtpAuthUrl && (
                      <p className="mt-1.5 break-all text-[10px] text-slate-400">
                        URI: {totpOtpAuthUrl}
                      </p>
                    )}
                  </div>
                  <label className="block text-xs font-bold uppercase text-slate-600">
                    Enter 6-Digit Authenticator Code
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="123456"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-base tracking-widest outline-none focus:border-blue-600"
                    />
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#101d40] px-5 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                <CheckCircle2 size={16} />
                {submitting ? "Activating & Verifying..." : "Enable 2FA & Enter Portal"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  Accepted Second Factors:
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {status?.totpEnabled && (
                    <li>6-digit code from your Authenticator App</li>
                  )}
                  {status?.pinEnabled && <li>Your Secondary Security PIN</li>}
                  {status?.envCodeConfigured && <li>Configured master 2FA passkey</li>}
                </ul>
              </div>

              <label className="block text-xs font-bold uppercase text-slate-600">
                Verification Code or Security PIN
                <div className="relative mt-1.5">
                  <Lock
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="password"
                    autoFocus
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Enter 6-digit code or Security PIN"
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#101d40] px-5 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                <ShieldCheck size={17} />
                {submitting ? "Verifying..." : "Verify & Open Super Admin Portal"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
