"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signUp, setToken } from "@/lib/api";
import { Zap } from "lucide-react";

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
    <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
      <div className="mb-7 text-center">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600">
          <Zap size={18} className="text-white" />
        </div>
        <h1 className="mt-3 text-xl font-semibold text-gray-900">Create your account</h1>
        <p className="mt-1 text-sm text-gray-500">Start your marketing intelligence journey</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {FIELDS.map(({ name, label, type, placeholder }) => (
          <div key={name}>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
            <input {...register(name)} type={type} placeholder={placeholder}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
            {errors[name] && <p className="mt-1 text-xs text-red-500">{errors[name]!.message}</p>}
          </div>
        ))}

        {errors.root && (
          <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-600">
            {errors.root.message}
          </div>
        )}

        <button type="submit" disabled={isSubmitting}
          className="w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60 transition-colors">
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-violet-600 hover:text-violet-700">Sign in</Link>
      </p>
    </div>
  );
}
