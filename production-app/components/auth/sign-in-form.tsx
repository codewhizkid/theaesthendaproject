"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/lib/supabase/client";
import { hasVerifiedSession } from "@/lib/auth-session";

export function SignInForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"sign_in" | "sign_up">("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("Use your Aesthenda account to continue.");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);

    try {
      const supabase = createClient();

      const request =
        mode === "sign_up"
          ? supabase.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: `${window.location.origin}/auth/callback`,
              },
            })
          : supabase.auth.signInWithPassword({ email, password });

      const { data, error } = await request;

      if (error) {
        setMessage(error.message);
        setLoading(false);
        return;
      }

      if (mode === "sign_up" && !data.session) {
        setPassword("");
        setMessage("Check your email for a confirmation link. Open it in this browser to continue. If you already have an account, sign in instead.");
        return;
      }

      if (await hasVerifiedSession(supabase.auth, data.session)) {
        setMessage(
          mode === "sign_up"
            ? "Account created. Continue to set up your business account."
            : "Signed in successfully. Redirecting to the business setup flow.",
        );
        router.push("/business");
        router.refresh();
      } else {
        setMessage("We could not verify your session. Please sign in again.");
      }
    } catch (error) {
      const fallback = error instanceof Error ? error.message : "Authentication is not configured yet.";
      setMessage(fallback);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex rounded-xl border border-[#e5ded6] bg-[#f7f3ed] p-1">
        <button
          type="button"
          disabled={loading}
          aria-pressed={mode === "sign_in"}
          onClick={() => setMode("sign_in")}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            mode === "sign_in" ? "bg-[#dce5d9] text-[#382b3c]" : "text-[#665e68]"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          disabled={loading}
          aria-pressed={mode === "sign_up"}
          onClick={() => setMode("sign_up")}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            mode === "sign_up" ? "bg-[#dce5d9] text-[#382b3c]" : "text-[#665e68]"
          }`}
        >
          Sign up
        </button>
      </div>

      <div>
        <label htmlFor="email" className="mb-2 block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full rounded-xl border border-[#998e98] bg-white px-3 py-2.5 text-sm placeholder:text-[#716b73] focus:border-[#78617e] autofill:shadow-[inset_0_0_0_100px_#f7f3ed] autofill:[-webkit-text-fill-color:#382b3c]"
          placeholder="professional@business.com"
          autoComplete="email"
          required
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-2 block text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-xl border border-[#998e98] bg-white px-3 py-2.5 text-sm placeholder:text-[#716b73] focus:border-[#78617e] autofill:shadow-[inset_0_0_0_100px_#f7f3ed] autofill:[-webkit-text-fill-color:#382b3c]"
          placeholder="••••••••"
          autoComplete={mode === "sign_up" ? "new-password" : "current-password"}
          required
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-[#382b3c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#523e56] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading
          ? mode === "sign_up"
            ? "Creating account..."
            : "Signing in..."
          : mode === "sign_up"
            ? "Create account"
            : "Sign in"}
      </button>

      <p role="status" className="text-sm text-[#665e68]">{message}</p>
      <div className="flex flex-wrap gap-4 text-sm text-[#506451] underline underline-offset-4">
        <Link href="/auth/recover">Forgot password?</Link>
        <Link href="/auth/resend-confirmation">Resend confirmation email</Link>
      </div>
    </form>
  );
}
