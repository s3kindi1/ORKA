"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { signUp, setToken } from "@/lib/api";
import { Zap } from "lucide-react";
import { container, item, errorReveal } from "@/components/auth/anim";

const schema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  org_name: z.string().min(2, "Organisation name is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type Fields = z.infer<typeof schema>;

const FIELDS = [
  { name: "full_name" as const, label: "Full name",          type: "text",     placeholder: "Jane Smith" },
  { name: "email"     as const, label: "Work email",         type: "email",    placeholder: "jane@company.com" },
  { name: "org_name"  as const, label: "Organisation name",  type: "text",     placeholder: "Acme Corp" },
  { name: "password"  as const, label: "Password",           type: "password", placeholder: "Min 8 characters" },
];

const inputCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 transition-shadow focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15";

export default function SignUpPage() {
  const router = useRouter();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Fields>({ resolver: zodResolver(schema) });

  async function onSubmit(data: Fields) {
    try {
      const tokens = await signUp(data);
      setToken(tokens.access_token);
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setError("root", { message: err instanceof Error ? err.message : "Sign-up failed." });
    }
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show">
      <motion.div variants={item} className="mb-7 text-center lg:text-left">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 lg:hidden">
          <Zap size={18} className="text-white" />
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900 lg:mt-0">Create your account</h1>
        <p className="mt-1 text-sm text-gray-500">Start your marketing intelligence journey</p>
      </motion.div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {FIELDS.map(({ name, label, type, placeholder }) => (
          <motion.div key={name} variants={item}>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
            <input {...register(name)} type={type} placeholder={placeholder} className={inputCls} />
            {errors[name] && <p className="mt-1 text-xs text-red-500">{errors[name]!.message}</p>}
          </motion.div>
        ))}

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
          {isSubmitting ? "Creating account…" : "Create account"}
        </motion.button>
      </form>

      <motion.p variants={item} className="mt-5 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-blue-600 hover:text-blue-700">Sign in</Link>
      </motion.p>
    </motion.div>
  );
}
