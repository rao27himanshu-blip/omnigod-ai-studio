import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Warning, ArrowRight, X } from "@phosphor-icons/react";
import { api } from "@/lib/api";

export function ProviderHealthBanner() {
  const [health, setHealth] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    api.get("/ai/health").then(({ data }) => setHealth(data)).catch(() => {});
  }, []);

  if (!health || health.ready || dismissed) return null;

  return (
    <div
      data-testid="provider-health-banner"
      className="mx-4 md:mx-8 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 flex items-start gap-3 fade-up"
    >
      <Warning size={18} weight="duotone" className="text-amber-400 mt-0.5 shrink-0" />
      <div className="flex-1 text-sm">
        <div className="text-amber-200 font-medium">No AI provider configured</div>
        <div className="text-zinc-400 text-xs mt-1">
          Add an OpenRouter or Groq API key to start generating. Your keys are stored in your
          private workspace and never exposed to the browser.
        </div>
      </div>
      <Link
        to="/app/api-keys"
        data-testid="banner-add-keys"
        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-400/40 text-amber-300 hover:bg-amber-500/10 text-xs transition-colors"
      >
        Add keys <ArrowRight size={12} />
      </Link>
      <button
        onClick={() => setDismissed(true)}
        data-testid="banner-dismiss"
        className="shrink-0 p-1 text-zinc-500 hover:text-white"
        aria-label="Dismiss"
      >
        <X size={14} />
      </button>
    </div>
  );
}
