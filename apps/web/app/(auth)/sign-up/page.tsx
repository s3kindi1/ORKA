"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signUp, setToken } from "@/lib/api";

const schema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  org_name: z.string().min(2, "Organisation name is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters"),
});

type Fields = z.infer<typeof schema>;

export default function SignUpPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({ resolver: zodResolver(schema) });

  async function onSubmit(data: Fields) {
    try {
      const tokens = await signUp(data);
      setToken(tokens.access_token);
      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Sign-up failed. Try again.";
      setError("root", { message: msg });
    }
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-lg font-bold text-white">
          O
        </div>
        <h1 className="mt-3 text-2xl font-semibold text-white">Create account</h1>
        <p className="mt-1 text-sm text-slate-400">
          Start your marketing intelligence journey
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {(
          [
            { name: "full_name", label: "Full name", type: "text", placeholder: "Jane Smith" },
            { name: "email", label: "Work email", type: "email", placeholder: "jane@company.com" },
            { name: "org_name", label: "Organisation name", type: "text", placeholder: "Acme Corp" },
            { name: "password", label: "Password", type: "password", placeholder: "Min 8 characters" },
          ] as const
        ).map(({ name, label, type, placeholder }) => (
          <div key={name}>
            <label className="mb-1.5 block text-sm font-medium text-slate-300">
              {label}
            </label>
            <input
              {...register(name)}
              type={type}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
            {errors[name] && (
              <p className="mt-1 text-xs text-rose-400">
                {errors[name]!.message}
              </p>
            )}
          </div>
        ))}

        {errors.root && (
          <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-400">
            {errors.root.message}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
        >
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm text-slate-400">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-violet-400 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
