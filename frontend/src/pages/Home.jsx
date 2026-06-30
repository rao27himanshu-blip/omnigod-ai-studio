import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChatCircleDots,
  Sparkle,
  Code,
  Article,
  YoutubeLogo,
  Image,
  Lightning,
  TrendUp,
  Clock,
  ArrowRight,
} from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { TOOLS } from "@/lib/tools";

const TOOL_CARDS = [
  { to: "/app/chat", title: "AI Chat", desc: "Multi-model chat with Claude, GPT, Gemini, Llama.", icon: ChatCircleDots, testId: "card-chat" },
  { to: "/app/prompt-improver", title: "Prompt Improver", desc: "Rewrite messy prompts into surgical ones.", icon: Sparkle, testId: "card-prompt" },
  { to: "/app/code-generator", title: "Code Generator", desc: "Production-ready code in 11+ languages.", icon: Code, testId: "card-code" },
  { to: "/app/blog-writer", title: "Blog Writer", desc: "SEO blog posts with hooks, headings, FAQ.", icon: Article, testId: "card-blog" },
  { to: "/app/youtube-script", title: "YouTube Script", desc: "Long-form & Shorts scripts with hooks + CTAs.", icon: YoutubeLogo, testId: "card-youtube" },
  { to: "/app/image-prompt", title: "Image Prompt", desc: "Tuned prompts for Midjourney, Flux, Imagen, Veo.", icon: Image, testId: "card-image" },
];

export default function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    total_conversations: 0,
    total_messages: 0,
    by_tool: {},
    recent: [],
  });

  useEffect(() => {
    api
      .get("/stats/overview")
      .then(({ data }) => setStats(data))
      .catch(() => {});
  }, []);

  const firstName = (user?.name || "there").split(" ")[0];

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-10">
        <header className="mb-10">
          <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
            Workspace · Home
          </div>
          <h1 className="font-heading text-4xl md:text-5xl tracking-tighter mb-2">
            Hi {firstName}, what shall we build today?
          </h1>
          <p className="text-zinc-500 max-w-2xl">
            OmniGod is your unified AI studio. Pick a tool below, or jump back into a recent
            conversation.
          </p>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <Stat
            icon={Lightning}
            label="Conversations"
            value={stats.total_conversations}
            testId="stat-conversations"
          />
          <Stat
            icon={TrendUp}
            label="Messages"
            value={stats.total_messages}
            testId="stat-messages"
          />
          <Stat
            icon={ChatCircleDots}
            label="Chats"
            value={stats.by_tool?.chat?.conversations || 0}
            testId="stat-chat"
          />
          <Stat
            icon={Code}
            label="Code runs"
            value={stats.by_tool?.code_generator?.conversations || 0}
            testId="stat-code"
          />
        </div>

        {/* Tool cards */}
        <section className="mb-10">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-heading text-xl tracking-tight">Your tools</h2>
            <Link
              to="/app/tools"
              className="text-xs text-[#00F3FF] hover:underline flex items-center gap-1"
              data-testid="view-all-tools"
            >
              View all <ArrowRight size={12} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {TOOL_CARDS.map((c) => (
              <Link
                key={c.to}
                to={c.to}
                data-testid={c.testId}
                className="group relative p-6 rounded-lg surface hover-neon transition-all"
              >
                <div className="w-10 h-10 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 flex items-center justify-center text-[#00F3FF] mb-4 group-hover:shadow-[0_0_24px_rgba(0,243,255,0.2)] transition-all">
                  <c.icon size={20} weight="duotone" />
                </div>
                <h3 className="font-heading text-lg tracking-tight mb-1">{c.title}</h3>
                <p className="text-sm text-zinc-500 leading-relaxed">{c.desc}</p>
                <ArrowRight
                  size={16}
                  className="absolute top-6 right-6 text-zinc-700 group-hover:text-[#00F3FF] group-hover:translate-x-1 transition-all"
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Recent */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Clock size={14} className="text-zinc-500" />
            <h2 className="font-heading text-xl tracking-tight">Recent activity</h2>
          </div>
          {stats.recent.length === 0 ? (
            <div className="surface rounded-lg p-8 text-center text-sm text-zinc-500">
              No activity yet. Start a conversation to see it here.
            </div>
          ) : (
            <div className="space-y-2">
              {stats.recent.map((r) => (
                <Link
                  key={r.conversation_id}
                  to={`/app/${toolToPath(r.tool)}?c=${r.conversation_id}`}
                  className="flex items-center justify-between p-4 surface hover-neon rounded-md transition-all"
                  data-testid={`recent-${r.conversation_id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-mono shrink-0 w-32 truncate">
                      {r.tool.replace("_", " ")}
                    </span>
                    <span className="text-sm truncate">{r.title}</span>
                  </div>
                  <span className="text-xs text-zinc-600 shrink-0 ml-3">
                    {formatDate(r.updated_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, testId }) {
  return (
    <div className="surface rounded-lg p-5" data-testid={testId}>
      <div className="flex items-center justify-between mb-3">
        <Icon size={16} className="text-[#00F3FF]" weight="duotone" />
        <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{label}</span>
      </div>
      <div className="font-heading text-3xl tracking-tighter">{value}</div>
    </div>
  );
}

function toolToPath(t) {
  return TOOLS[t]?.path?.replace("/app/", "") || "chat";
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString();
}
