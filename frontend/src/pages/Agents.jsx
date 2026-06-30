import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Robot, ArrowRight } from "@phosphor-icons/react";
import { TOOLS, AGENT_KEYS } from "@/lib/tools";
import { AgentRunner } from "@/components/AgentRunner";

const SLUG_TO_KEY = {
  research: "agent_research",
  content: "agent_content",
  marketing: "agent_marketing",
  coding: "agent_coding",
};

export default function Agents() {
  const params = useParams();
  const key = SLUG_TO_KEY[params.slug];

  // Agent workspace (multi-step runner)
  if (key) {
    return <AgentRunner tool={key} />;
  }

  // Agent gallery
  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-10">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Workspace · AI Agents
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-2">Specialist AI agents.</h1>
        <p className="text-zinc-500 max-w-2xl mb-10">
          Each agent runs a structured plan → execution → deliverable loop tuned for its domain.
          Pick one, give it a goal, get back a publication-ready output.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {AGENT_KEYS.map((k) => {
            const t = TOOLS[k];
            const Icon = t.icon;
            const slug = Object.entries(SLUG_TO_KEY).find(([, v]) => v === k)?.[0];
            return (
              <Link
                key={k}
                to={`/app/agents/${slug}`}
                data-testid={`agent-card-${slug}`}
                className="group surface rounded-lg p-7 hover-neon transition-all flex gap-5"
              >
                <div className="w-14 h-14 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center shrink-0 group-hover:shadow-[0_0_24px_rgba(0,243,255,0.2)] transition-all">
                  <Icon size={26} weight="duotone" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Robot size={12} className="text-zinc-500" />
                    <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                      Agent
                    </span>
                  </div>
                  <h3 className="font-heading text-xl tracking-tight">{t.title}</h3>
                  <p className="text-sm text-zinc-400 mt-1 leading-relaxed">{t.subtitle}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs text-[#00F3FF]">
                    Launch agent <ArrowRight size={12} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
