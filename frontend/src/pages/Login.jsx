import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { GoogleLogo, EnvelopeSimple, LockKey, User } from "@phosphor-icons/react";
import { toast } from "sonner";

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
function googleLogin() {
  const redirectUrl = window.location.origin + "/app";
  window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
}

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      navigate("/app", { replace: true });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your OmniGod workspace.">
      <button
        onClick={googleLogin}
        data-testid="google-login"
        className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-md border border-white/10 hover:border-white/30 bg-white/[0.02] hover:bg-white/[0.05] transition-colors text-sm"
      >
        <GoogleLogo size={18} weight="bold" />
        Continue with Google
      </button>

      <Divider />

      <form onSubmit={submit} className="space-y-4">
        <Field
          icon={EnvelopeSimple}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@domain.com"
          testId="email-input"
        />
        <Field
          icon={LockKey}
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          testId="password-input"
        />
        <button
          type="submit"
          disabled={loading}
          data-testid="login-submit"
          className="w-full px-4 py-3 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="text-center text-sm text-zinc-500 mt-6">
        New to OmniGod?{" "}
        <Link to="/signup" data-testid="goto-signup" className="text-[#00F3FF] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function Signup() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(email, password, name);
      toast.success("Account created");
      navigate("/app", { replace: true });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your workspace" subtitle="Sign up to unlock OmniGod AI Studio.">
      <button
        onClick={googleLogin}
        data-testid="google-login"
        className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-md border border-white/10 hover:border-white/30 bg-white/[0.02] hover:bg-white/[0.05] transition-colors text-sm"
      >
        <GoogleLogo size={18} weight="bold" />
        Continue with Google
      </button>

      <Divider />

      <form onSubmit={submit} className="space-y-4">
        <Field
          icon={User}
          required
          minLength={1}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          testId="name-input"
        />
        <Field
          icon={EnvelopeSimple}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@domain.com"
          testId="email-input"
        />
        <Field
          icon={LockKey}
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min 6 chars)"
          testId="password-input"
        />
        <button
          type="submit"
          disabled={loading}
          data-testid="signup-submit"
          className="w-full px-4 py-3 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm text-zinc-500 mt-6">
        Already have an account?{" "}
        <Link to="/login" data-testid="goto-login" className="text-[#00F3FF] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

function Field({ icon: Icon, testId, ...props }) {
  return (
    <div className="relative">
      <Icon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
      <input
        {...props}
        data-testid={testId}
        className="w-full pl-10 pr-3 py-3 bg-[#05050A] border border-white/10 rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF] focus:ring-1 focus:ring-[#00F3FF]/50 transition-all"
      />
    </div>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 my-6">
      <div className="flex-1 h-px bg-white/10" />
      <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-600">or</span>
      <div className="flex-1 h-px bg-white/10" />
    </div>
  );
}

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex grid-bg">
      <div className="hidden lg:flex flex-1 relative items-center justify-center p-12 border-r border-white/5 overflow-hidden">
        <div className="absolute inset-0 opacity-30">
          <img
            src="https://images.unsplash.com/photo-1674027444485-cec3da58eef4?crop=entropy&cs=srgb&fm=jpg&q=85"
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#05050A] via-[#05050A]/60 to-transparent" />
        </div>
        <div className="relative z-10 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#00F3FF]/30 text-[#00F3FF] text-[10px] uppercase tracking-[0.2em] mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00F3FF] animate-pulse" />
            Now in beta
          </div>
          <h1 className="font-heading text-5xl tracking-tighter mb-4">
            One studio. Every AI model.
          </h1>
          <p className="text-zinc-400 leading-relaxed">
            OmniGod combines best-in-class AI tools — chat, code, prompt engineering — in a
            single, beautifully designed workspace. Bring your own keys, switch models on the
            fly, own your data.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 text-xs">
            <Stat label="Models" value="50+" />
            <Stat label="Providers" value="OpenRouter · Groq" />
            <Stat label="Privacy" value="BYO keys" />
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-10">
            <div className="w-9 h-9 rounded-md bg-[#00F3FF] flex items-center justify-center text-black font-bold text-xl">
              Ω
            </div>
            <span className="font-heading text-lg">OmniGod</span>
          </div>
          <h2 className="font-heading text-3xl tracking-tighter mb-2">{title}</h2>
          <p className="text-sm text-zinc-500 mb-8">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="border-l border-white/10 pl-3">
      <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{label}</div>
      <div className="font-heading text-sm mt-1">{value}</div>
    </div>
  );
}
