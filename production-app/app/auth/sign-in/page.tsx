import { SignInForm } from "@/components/auth/sign-in-form";

export default function SignInPage() {
  return (
    <main className="min-h-screen w-full bg-[#f7f3ed] px-4 py-6 text-[#382b3c] sm:px-6 sm:py-10 **:focus-visible:outline-2 **:focus-visible:outline-offset-2 **:focus-visible:outline-[#78617e]">
      <div className="mx-auto max-w-xl rounded-3xl border border-[#e5ded6] bg-[#fdfbf8] p-5 shadow-xl shadow-[#382b3c]/5 sm:p-8">
        <div className="mb-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#506451]">Aesthenda access</p>
          <h1 className="text-4xl [font-family:Georgia,serif]">Welcome back</h1>
          <p className="text-sm text-[#665e68]">
            Sign in to your Aesthenda account or create a new one.
          </p>
        </div>
        <SignInForm />
      </div>
    </main>
  );
}
