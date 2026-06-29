import { Link } from "react-router-dom";
import { ArrowRight, Sparkle, Lightning, Lock } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-[#05050A] text-white grid-bg overflow-hidden">
      <header className="relative z-10 max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-[#00F3FF] flex items-center justify-center text-black font-bold text-lg">
            Ω
          </div>
          <span className="font-heading text-base">OmniGod</span>
        </div>
        <nav className="flex items-center gap-2">
          {user ? (
            <Link
              to="/app"
              data-testid="landing-open-app"
              className="px-4 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 transition-all text-sm"
            >
              Open Studio
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                data-testid="landing-login"
                className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors"
              >
                Sign in
              </Link>
              <Link
                to="/signup"
                data-testid="landing-signup"
                className="px-4 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative max-w-6xl mx-auto px-6 pt-20 pb-32">
        <div className="absolute inset-0 -z-10 opacity-20 pointer-events-none">
          <img
            src="https://images.unsplash.com/photo-1674027444485-cec3da58eef4?crop=entropy&cs=srgb&fm=jpg&q=85"
            alt=""
            className="w-full h-full object-cover blur-xl"
          />
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#00F3FF]/30 text-[#00F3FF] text-[10px] uppercase tracking-[0.2em] mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00F3FF] animate-pulse" />
          v1.0 · Now in beta
        </div>

        <h1 className="font-heading text-5xl md:text-7xl tracking-tighter mb-6 max-w-4xl leading-[1.05]">
          The AI studio that <span className="text-[#00F3FF]">replaces</span>
          <br />
          your other tabs.
        </h1>
        <p className="text-zinc-400 text-lg max-w-2xl mb-10 leading-relaxed">
          Chat, prompt engineering, and code generation — powered by 50+ models from OpenRouter and
          Groq. Bring your own keys. Own your data. One beautiful workspace.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to={user ? "/app" : "/signup"}
            data-testid="landing-cta-primary"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_32px_rgba(0,243,255,0.3)] transition-all text-sm font-medium"
          >
            {user ? "Open Studio" : "Start free"} <ArrowRight size={14} />
          </Link>
          <Link
            to="/login"
            data-testid="landing-cta-secondary"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-white/10 hover:border-white/30 hover:bg-white/5 transition-colors text-sm"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-5">
          <Feature
            icon={Sparkle}
            title="Multi-model chat"
            desc="Switch between Claude, GPT, Gemini, Llama in one keystroke."
          />
          <Feature
            icon={Lightning}
            title="Groq-fast fallback"
            desc="OpenRouter as primary, Groq as fallback — never blocked."
          />
          <Feature
            icon={Lock}
            title="Bring your own keys"
            desc="Your keys, your data. Stored in your private workspace."
          />
        </div>
      </main>
    </div>
  );
}

function Feature({ icon: Icon, title, desc }) {
  return (
    <div className="surface rounded-lg p-6 hover-neon transition-all">
      <div className="w-10 h-10 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center mb-4">
        <Icon size={20} weight="duotone" />
      </div>
      <h3 className="font-heading text-lg tracking-tight">{title}</h3>
      <p className="text-sm text-zinc-500 mt-1 leading-relaxed">{desc}</p>
    </div>
  );
}
