"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn, setToken, OrkaError } from "@/lib/api";
import { Zap, ShieldCheck } from "lucide-react";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
  mfa_code: z.string().optional(),
});
type Fields = z.infer<typeof schema>;

export default function SignInPage() {
  const router = useRouter();
  const [mfaRequired, setMfaRequired] = useState(false);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Fields>({ resolver: zodResolver(schema) });

  async function onSubmit(data: Fields) {
    try {
      const tokens = await signIn({
        email: data.email,
        password: data.password,
        ...(data.mfa_code ? { mfa_code: data.mfa_code } : {}),
      });
      setToken(tokens.access_token);
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      // Backend asks for a 2FA code → reveal the MFA field and prompt for it.
      if (err instanceof OrkaError && err.code === "mfa_required") {
        setMfaRequired(true);
        setError("root", {
          message: data.mfa_code ? "Invalid code — try again." : "Enter your 6-digit authenticator code.",
        });
        return;
      }
      setError("root", { message: err instanceof Error ? err.message : "Sign-in failed." });
    }
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
      {/* Logo */}
      <div className="mb-7 text-center">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600">
          <Zap size={18} className="text-white" />
        </div>
        <h1 className="mt-3 text-xl font-semibold text-gray-900">Welcome back</h1>
        <p className="mt-1 text-sm text-gray-500">Sign in to your ORKA workspace</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Email</label>
          <input {...register("email")} type="email" autoComplete="email" placeholder="you@company.com"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
          {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Password</label>
          <input {...register("password")} type="password" autoComplete="current-password" placeholder="••••••••"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
          {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
        </div>

        {mfaRequired && (
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700">
              <ShieldCheck size={13} className="text-violet-500" /> Authenticator code
            </label>
            <input {...register("mfa_code")} inputMode="numeric" autoComplete="one-time-code" autoFocus
              placeholder="123456" maxLength={8}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm tracking-widest text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
            <p className="mt-1 text-xs text-gray-400">Enter the 6-digit code from your authenticator app.</p>
          </div>
        )}

        {errors.root && (
          <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-600">
            {errors.root.message}
          </div>
        )}

        <button type="submit" disabled={isSubmitting}
          className="w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 active:bg-violet-800 disabled:opacity-60 transition-colors">
          {isSubmitting ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-gray-500">
        No account?{" "}
        <Link href="/sign-up" className="font-medium text-violet-600 hover:text-violet-700">Create one</Link>
      </p>
    </div>
  );
}
