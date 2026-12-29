"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type SecurityStatus = {
  isConfigured: boolean;
  totpEnabled: boolean;
  pinEnabled: boolean;
  envCodeConfigured: boolean;
  lastVerifiedAt: string | null;
  recentEvents: Array<{
    id: string;
    event_type: string;
    detail: string | null;
    created_at: string;
  }>;
};

export default function SuperAdminSecurityCard() {
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentCode, setCurrentCode] = useState("");
  const [newPin, setNewPin] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [totpUrl, setTotpUrl] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<SecurityStatus>("/account/super-admin-2fa/status");
      setStatus(res);
    } catch (err: any) {
      setError(err?.message || "Unable to load 2FA status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleGenerateTotp() {
    setError("");
    try {
      const gen = await apiFetch<{ secret: string; otpauthUrl: string }>(
        "/account/super-admin-2fa/generate-totp",
        { method: "POST" }
      );
      setTotpSecret(gen.secret);
      setTotpUrl(gen.otpauthUrl);
    } catch (err: any) {
      setError(err?.message || "Unable to generate authenticator key.");
    }
  }

  async function handleSaveSecurity(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!newPin.trim() && !totpSecret) {
      setError("Enter a new Security PIN or generate & verify an Authenticator secret.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/super-admin-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setup",
          currentCode: currentCode.trim() || undefined,
          pin: newPin.trim() || undefined,
          totpSecret: totpSecret || undefined,
          totpCode: totpCode.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || "Unable to update 2FA settings.");
      }

      setCurrentCode("");
      setNewPin("");
      setTotpSecret("");
      setTotpUrl("");
      setTotpCode("");
      setMessage("Super Admin second-level security updated and active.");
      await load();
    } catch (err: any) {
      setError(err?.message || "Update failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto mt-6 max-w-4xl space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-[#101d40] p-2.5 text-white">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">
                Super Admin Second-Level Authentication (2FA)
              </h2>
              <p className="text-xs text-slate-500">
                Requires a Security PIN or 6-digit Authenticator code after password sign-in.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span
              className={`rounded-full px-2.5 py-1 ${
                status?.pinEnabled
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              PIN: {status?.pinEnabled ? "Enabled" : "Off"}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 ${
                status?.totpEnabled
                  ? "bg-blue-50 text-blue-700"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              Authenticator: {status?.totpEnabled ? "Enabled" : "Off"}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle size={15} /> {error}
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
            <CheckCircle2 size={15} /> {message}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Loading 2FA status...</p>
        ) : (
          <form onSubmit={handleSaveSecurity} className="space-y-4">
            {status?.isConfigured && (
              <label className="block text-xs font-bold uppercase text-slate-600">
                Current PIN or Authenticator Code *
                <input
                  type="password"
                  required
                  value={currentCode}
                  onChange={(e) => setCurrentCode(e.target.value)}
                  placeholder="Required to confirm changes"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
                />
              </label>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                  <KeyRound size={14} className="text-blue-700" />
                  {status?.pinEnabled ? "Change Security PIN" : "Set Security PIN"}
                </p>
                <input
                  type="password"
                  minLength={4}
                  maxLength={20}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="New 4–20 character PIN (optional)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                    <Smartphone size={14} className="text-blue-700" />
                    Authenticator App (TOTP)
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGenerateTotp()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                  >
                    <RefreshCw size={12} /> {totpSecret ? "Regenerate" : "Generate Key"}
                  </button>
                </div>

                {totpSecret ? (
                  <div className="space-y-2">
                    <p className="break-all rounded-lg border bg-white p-2 font-mono text-[11px] font-bold text-slate-800">
                      Secret: {totpSecret}
                    </p>
                    {totpUrl && (
                      <p className="break-all text-[10px] text-slate-500">{totpUrl}</p>
                    )}
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="Enter 6-digit app code to verify"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm outline-none focus:border-blue-600"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Generate a secret key to pair Google Authenticator or Authy.
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#101d40] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Update Second-Level Security"}
            </button>
          </form>
        )}

        {status?.recentEvents && status.recentEvents.length > 0 && (
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase text-slate-500">
              Recent Super Admin Security Activity
            </h3>
            <div className="mt-2 space-y-1.5">
              {status.recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        ev.event_type === "2FA_VERIFIED" || ev.event_type === "2FA_SETUP"
                          ? "bg-emerald-100 text-emerald-800"
                          : ev.event_type === "2FA_FAILED" || ev.event_type === "2FA_LOCKED"
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {ev.event_type}
                    </span>
                    <span className="text-slate-600">{ev.detail ?? ""}</span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(ev.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
