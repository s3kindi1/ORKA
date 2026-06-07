"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { signUp, setToken } from "@/lib/api";
import { Zap, Shield, Users } from "lucide-react";
import { container, item, errorReveal } from "@/components/auth/anim";

const schema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  org_name: z.string().optional(),
  join_code: z.string().optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type Fields = z.infer<typeof schema>;
type AccountType = "admin" | "member";

const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 transition-shadow focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15";

export default function SignUpPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType>("admin");
  const { register, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting } } =
    useForm<Fields>({ resolver: zodResolver(schema) });

  async function onSubmit(data: Fields) {
    // Conditional requirement based on the selected account type.
    if (accountType === "admin" && !data.org_name?.trim()) {
      setError("org_name", { message: "Workspace name is required" });
      return;
    }
    if (accountType === "member" && !data.join_code?.trim()) {
      setError("join_code", { message: "Workspace code is required" });
      return;
    }
    try {
      const tokens = await signUp({
        full_name: data.full_name,
        email: data.email,
        password: data.password,
        account_type: accountType,
        ...(accountType === "admin"
          ? { org_name: (data.org_name ?? "").trim() }
          : { join_code: (data.join_code ?? "").trim().toUpperCase() }),
      });
      setToken(tokens.access_token);
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setError("root", { message: err instanceof Error ? err.message : "Sign-up failed." });
    }
  }

  const TABS: { key: AccountType; label: string; icon: typeof Shield }[] = [
    { key: "admin", label: "Create workspace", icon: Shield },
    { key: "member", label: "Join workspace", icon: Users },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show">
      <motion.div variants={item} className="mb-6 text-center lg:text-left">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 lg:hidden">
          <Zap size={18} className="text-white" />
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900 lg:mt-0">Create your account</h1>
        <p className="mt-1 text-sm text-gray-500">Start your marketing intelligence journey</p>
      </motion.div>

      {/* Account-type segmented control */}
      <motion.div variants={item} className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setAccountType(t.key); clearErrors(["org_name", "join_code"]); clearErrors("root"); }}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              accountType === t.key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </motion.div>
      <motion.p variants={item} className="mb-4 mt-2 text-xs text-gray-400">
        {accountType === "admin"
          ? "You'll be the admin of a brand-new workspace."
          : "Enter your team's workspace code to join as a member."}
      </motion.p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <motion.div variants={item}>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Full name</label>
          <input {...register("full_name")} type="text" placeholder="Jane Smith" className={inputCls} />
          {errors.full_name && <p className="mt-1 text-xs text-red-500">{errors.full_name.message}</p>}
        </motion.div>

        <motion.div variants={item}>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Work email</label>
          <input {...register("email")} type="email" placeholder="jane@company.com" className={inputCls} />
          {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
        </motion.div>

        {/* Conditional: workspace name (admin) OR workspace code (member) */}
        <AnimatePresence mode="wait" initial={false}>
          {accountType === "admin" ? (
            <motion.div key="org" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Organisation name</label>
              <input {...register("org_name")} type="text" placeholder="Acme Corp" className={inputCls} />
              {errors.org_name && <p className="mt-1 text-xs text-red-500">{errors.org_name.message}</p>}
            </motion.div>
          ) : (
            <motion.div key="code" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Workspace code</label>
              <input {...register("join_code")} type="text" placeholder="e.g. FQXCS769" className={`${inputCls} font-mono uppercase tracking-widest`} />
              {errors.join_code && <p className="mt-1 text-xs text-red-500">{errors.join_code.message}</p>}
              <p className="mt-1 text-xs text-gray-400">Ask your workspace admin for the code (Settings → Organisation).</p>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div variants={item}>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Password</label>
          <input {...register("password")} type="password" placeholder="Min 8 characters" className={inputCls} />
          {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
        </motion.div>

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
          {isSubmitting ? "Creating account…" : accountType === "admin" ? "Create workspace" : "Join workspace"}
        </motion.button>
      </form>

      <motion.p variants={item} className="mt-5 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-blue-600 hover:text-blue-700">Sign in</Link>
      </motion.p>
    </motion.div>
  );
}
