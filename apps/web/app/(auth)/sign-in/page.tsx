"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { signIn, setToken, OrkaError } from "@/lib/api";
import { Zap, ShieldCheck } from "lucide-react";
import { container, item, errorReveal } from "@/components/auth/anim";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
  mfa_code: z.string().optional(),
});
type Fields = z.infer<typeof schema>;

const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 transition-shadow focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15";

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
    <motion.div variants={container} initial="hidden" animate="show">
      {/* Logo (compact — full brand lives in the side panel on desktop) */}
      <motion.div variants={item} className="mb-7 text-center lg:text-left">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 lg:hidden">
          <Zap size={18} className="text-white" />
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900 lg:mt-0">Welcome back</h1>
        <p className="mt-1 text-sm text-gray-500">Sign in to your ORKA workspace</p>
      </motion.div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <motion.div variants={item}>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Email</label>
          <input {...register("email")} type="email" autoComplete="email" placeholder="you@company.com" className={inputCls} />
          {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
        </motion.div>

        <motion.div variants={item}>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Password</label>
          <input {...register("password")} type="password" autoComplete="current-password" placeholder="••••••••" className={inputCls} />
          {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
        </motion.div>

        {/* MFA field slides in when required */}
        <AnimatePresence>
          {mfaRequired && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                <ShieldCheck size={13} className="text-blue-500" /> Authenticator code
              </label>
              <input {...register("mfa_code")} inputMode="numeric" autoComplete="one-time-code" autoFocus
                placeholder="123456" maxLength={8}
                className={`${inputCls} tracking-widest`} />
              <p className="mt-1 text-xs text-gray-400">Enter the 6-digit code from your authenticator app.</p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {errors.root && (
            <motion.div {...errorReveal} exit={{ opacity: 0, y: -4 }}
              className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-600">
              {errors.root.message}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button variants={item} type="submit" disabled={isSubmitting}
          whileHover={{ scale: isSubmitting ? 1 : 1.01 }} whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800 active:bg-black disabled:opacity-60">
          {isSubmitting && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          )}
          {isSubmitting ? "Signing in…" : "Sign in"}
        </motion.button>
      </form>

      <motion.p variants={item} className="mt-5 text-center text-sm text-gray-500">
        No account?{" "}
        <Link href="/sign-up" className="font-medium text-blue-600 hover:text-blue-700">Create one</Link>
      </motion.p>
    </motion.div>
  );
}
