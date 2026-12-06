"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck, Store, Truck } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

interface DemoAccount {
  role: "vendor" | "agent" | "admin";
  label: string;
  email: string;
  description: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoPassword, setDemoPassword] = useState("");

  useEffect(() => {
    fetch("/api/v1/auth/demo-accounts")
      .then((r) => r.json())
      .then((data) => {
        if (data.enabled) {
          setDemoAccounts(data.accounts || []);
          setDemoPassword(data.password || "");
          const params = new URLSearchParams(window.location.search);
          const roleHint = params.get("role");
          const match = (data.accounts || []).find((a: DemoAccount) => a.role === roleHint);
          if (match) {
            setEmail(match.email);
            setPassword(data.password || "");
          }
        }
      })
      .catch(() => {});
  }, []);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Sign in failed");
        setLoading(false);
        return;
      }
      showToast({
        type: "success",
        title: `Welcome, ${data.user.fullName}`,
        message: `Signed in to ${data.user.role.toUpperCase()} portal.`,
      });
      router.push(`/${data.user.role}`);
    } catch {
      setErrorMsg("Network error while signing in.");
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitCredentials(email, password);
  }

  return (
    <div className="min-h-dvh bg-[#f5f7f8] flex flex-col justify-center py-8 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-4xl grid gap-6 lg:grid-cols-12 items-start">
        {/* Login Form */}
        <div className="lg:col-span-6 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-sm">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#42c8b7] font-black text-lg text-slate-950">
              C
            </div>
            <span className="text-base font-extrabold text-gray-900">
              Cashify <span className="text-[#0f766e]">VendorHub</span>
            </span>
          </Link>

          <h1 className="text-2xl font-bold text-gray-900">Sign in to VendorHub</h1>
          <p className="mt-1 text-sm text-gray-600">
            Access your role-based portal for inventory aggregation, pickup logistics, or operations control.
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-gray-800 mb-1">
                Email address <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@business.com"
                className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-gray-900 focus:border-[#0f766e] focus:outline-none"
              />
              <span className="field-error-msg">Please enter a valid email address.</span>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-semibold text-gray-800 mb-1">
                Password <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 pr-11 text-base text-gray-900 focus:border-[#0f766e] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 py-3 text-sm font-bold text-white hover:bg-[#115e59] disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-600">
            New retail store or dealer?{" "}
            <Link href="/register" className="font-bold text-[#0f766e] hover:underline">
              Complete Vendor Onboarding
            </Link>
          </p>
        </div>

        {/* Demo Accounts Panel */}
        <div className="lg:col-span-6 rounded-2xl border border-teal-200 bg-white p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-[#0f766e]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg font-bold text-gray-900">Academic & Commercial Demo Accounts</h2>
          </div>
          <p className="text-sm text-gray-600">
            Click any role below to sign in directly with seeded demonstration credentials (configured via{" "}
            <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">DEMO_PASSWORD</code>).
          </p>

          {demoAccounts.length === 0 ? (
            <p className="text-sm text-gray-500">Demo quick-login is disabled in this environment.</p>
          ) : (
            <div className="space-y-3">
              {demoAccounts.map((acc) => {
                const Icon = acc.role === "vendor" ? Store : acc.role === "agent" ? Truck : ShieldCheck;
                return (
                  <div
                    key={acc.email}
                    className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
                        <p className="text-sm font-bold text-gray-900">{acc.label}</p>
                      </div>
                      <p className="mt-0.5 text-xs font-mono text-gray-700">{acc.email}</p>
                      <p className="mt-1 text-xs text-gray-500">{acc.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(demoPassword);
                        submitCredentials(acc.email, demoPassword);
                      }}
                      className="shrink-0 rounded-xl border border-[#0f766e] bg-white px-3.5 py-2 text-xs font-bold text-[#0f766e] hover:bg-[#ecfdf9]"
                    >
                      Launch {acc.role.toUpperCase()}
                    </button>
                  </div>
                );
              })}
              {demoPassword && (
                <p className="text-xs text-gray-500 pt-1">
                  Demo password: <code className="rounded bg-gray-100 px-1.5 py-0.5 font-semibold">{demoPassword}</code>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
