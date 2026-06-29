import {
  ChatCircleDots,
  Sparkle,
  Code,
  YoutubeLogo,
  PencilLine,
  Article,
  Image,
  Video,
  Robot,
  FlowArrow,
  Lock,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";

const ACTIVE = [
  { title: "AI Chat", desc: "Multi-model chat.", icon: ChatCircleDots, to: "/app/chat" },
  { title: "Prompt Improver", desc: "Surgical prompt rewriter.", icon: Sparkle, to: "/app/prompt-improver" },
  { title: "Code Generator", desc: "Code in any language.", icon: Code, to: "/app/code-generator" },
];

const COMING_SOON = [
  { title: "YouTube Script Generator", desc: "Turn ideas into watch-time-winning scripts.", icon: YoutubeLogo },
  { title: "Story Writer", desc: "Long-form fiction with character consistency.", icon: PencilLine },
  { title: "Blog Writer", desc: "SEO-optimized articles with internal links.", icon: Article },
  { title: "Image Prompt Generator", desc: "Craft cinematic prompts for image models.", icon: Image },
  { title: "Video Generator", desc: "Storyboard → script → render pipeline.", icon: Video },
  { title: "AI Agents", desc: "Goal-oriented autonomous agents.", icon: Robot },
  { title: "Workflow Automation", desc: "Compose tools into multi-step flows.", icon: FlowArrow },
];

export default function Tools() {
  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-10">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Workspace · AI Tools
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-2">All your AI tools.</h1>
        <p className="text-zinc-500 max-w-2xl mb-10">
          Active tools you can use right now, plus a peek at what's launching next.
        </p>

        <h2 className="font-heading text-xl tracking-tight mb-4">Available now</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-12">
          {ACTIVE.map((t) => (
            <Link
              key={t.title}
              to={t.to}
              data-testid={`tool-card-${t.title.toLowerCase().replace(/\s+/g, "-")}`}
              className="group surface rounded-lg p-6 hover-neon transition-all"
            >
              <div className="w-10 h-10 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center mb-4">
                <t.icon size={20} weight="duotone" />
              </div>
              <h3 className="font-heading text-lg tracking-tight">{t.title}</h3>
              <p className="text-sm text-zinc-500 mt-1">{t.desc}</p>
              <span className="mt-4 inline-block text-[10px] uppercase tracking-[0.2em] text-[#00F3FF]">
                Launch →
              </span>
            </Link>
          ))}
        </div>

        <h2 className="font-heading text-xl tracking-tight mb-4">Coming soon</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {COMING_SOON.map((t) => (
            <div
              key={t.title}
              className="relative surface rounded-lg p-6 opacity-70"
              data-testid={`tool-card-${t.title.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <Lock size={12} className="absolute top-4 right-4 text-zinc-600" />
              <div className="w-10 h-10 rounded-md bg-white/5 border border-white/10 text-zinc-400 flex items-center justify-center mb-4">
                <t.icon size={20} weight="duotone" />
              </div>
              <h3 className="font-heading text-lg tracking-tight">{t.title}</h3>
              <p className="text-sm text-zinc-500 mt-1">{t.desc}</p>
              <span className="mt-4 inline-block text-[10px] uppercase tracking-[0.2em] text-zinc-600">
                Coming soon
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
