import { useEffect, useRef, useState, useCallback } from "react";
import { PaperPlaneRight, Plus, Trash, ChatCircleDots, Sparkle, Code } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { MessageBubble } from "@/components/MessageBubble";
import { ModelPicker } from "@/components/ModelPicker";
import { ProviderHealthBanner } from "@/components/ProviderHealthBanner";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const TOOL_META = {
  chat: {
    title: "AI Chat",
    subtitle: "Talk to top-tier AI models — Claude, GPT, Gemini, Llama and more.",
    placeholder: "Ask anything…",
    icon: ChatCircleDots,
  },
  prompt_improver: {
    title: "Prompt Improver",
    subtitle: "Turn rough ideas into surgical, high-leverage prompts.",
    placeholder: "Paste your raw prompt here…",
    icon: Sparkle,
  },
  code_generator: {
    title: "Code Generator",
    subtitle: "Generate production-ready code in any language.",
    placeholder: "Describe the code you need…",
    icon: Code,
  },
};

const LANGUAGES = [
  "Python", "JavaScript", "TypeScript", "Go", "Rust",
  "Java", "C#", "C++", "SQL", "Bash", "HTML/CSS",
];

export function ToolWorkspace({ tool }) {
  const meta = TOOL_META[tool];
  const Icon = meta.icon;
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState(null);
  const [model, setModel] = useState(null);
  const [language, setLanguage] = useState("Python");
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const { data } = await api.get("/conversations", { params: { tool } });
      setConversations(data);
    } catch {
      // ignore
    }
  }, [tool]);

  useEffect(() => {
    loadConversations();
    setActiveId(null);
    setMessages([]);
  }, [tool, loadConversations]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const openConversation = async (id) => {
    try {
      const { data } = await api.get(`/conversations/${id}`);
      setActiveId(id);
      setMessages(data.messages || []);
    } catch {
      toast.error("Failed to load conversation");
    }
  };

  const newConversation = () => {
    setActiveId(null);
    setMessages([]);
    setInput("");
    textareaRef.current?.focus();
  };

  const deleteConversation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/conversations/${id}`);
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
      }
      setConversations((cs) => cs.filter((c) => c.conversation_id !== id));
      toast.success("Conversation deleted");
    } catch {
      toast.error("Could not delete");
    }
  };

  const send = async (override = null) => {
    const text = override ?? input.trim();
    if (!text || loading) return;

    const userMsg = { role: "user", content: text };
    const history = override ? messages.slice(0, -1) : [...messages, userMsg];
    setMessages(override ? messages : history);
    setInput("");
    setLoading(true);

    try {
      const { data } = await api.post("/ai/run", {
        tool,
        conversation_id: activeId,
        messages: history.map(({ role, content }) => ({ role, content })),
        provider,
        model,
        language: tool === "code_generator" ? language : undefined,
      });
      setActiveId(data.conversation_id);
      setMessages([
        ...history,
        {
          role: "assistant",
          content: data.content,
          provider: data.provider,
          model: data.model,
        },
      ]);
      loadConversations();
    } catch (err) {
      const detail = err?.response?.data?.detail || "Generation failed";
      toast.error(detail);
      setMessages((m) => [
        ...m,
        { role: "assistant", content: `**Error:** ${detail}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const regenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) send(lastUser.content);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="h-full flex pt-14 md:pt-0" data-testid={`tool-${tool}`}>
      {/* History panel */}
      <div className="hidden lg:flex w-72 shrink-0 border-r border-white/5 flex-col bg-[#07070C]">
        <div className="p-4 border-b border-white/5">
          <button
            onClick={newConversation}
            data-testid="new-conversation"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-[#00F3FF]/30 text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_15px_rgba(0,243,255,0.2)] transition-all text-sm"
          >
            <Plus size={16} /> New conversation
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 && (
            <p className="px-3 py-2 text-xs text-zinc-500">No history yet.</p>
          )}
          {conversations.map((c) => (
            <button
              key={c.conversation_id}
              onClick={() => openConversation(c.conversation_id)}
              data-testid={`history-item-${c.conversation_id}`}
              className={cn(
                "group w-full flex items-start justify-between gap-2 px-3 py-2 rounded-md text-left text-sm transition-colors",
                activeId === c.conversation_id
                  ? "bg-white/5 text-white"
                  : "text-zinc-400 hover:text-white hover:bg-white/5",
              )}
            >
              <span className="truncate flex-1">{c.title || "Untitled"}</span>
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => deleteConversation(c.conversation_id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 hover:text-red-400 transition-all"
              >
                <Trash size={14} />
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b border-white/5 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 flex items-center justify-center text-[#00F3FF]">
              <Icon size={18} weight="duotone" />
            </div>
            <div>
              <h1 className="font-heading text-lg tracking-tight" data-testid="tool-title">
                {meta.title}
              </h1>
              <p className="text-xs text-zinc-500">{meta.subtitle}</p>
            </div>
          </div>
          <ModelPicker
            provider={provider}
            model={model}
            onChange={(p, m) => {
              setProvider(p);
              setModel(m);
            }}
          />
        </header>

        <ProviderHealthBanner />

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 && !loading && (
              <div className="text-center py-16">
                <div className="inline-flex w-12 h-12 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 items-center justify-center text-[#00F3FF] mb-4">
                  <Icon size={22} weight="duotone" />
                </div>
                <h2 className="font-heading text-3xl tracking-tighter mb-2">{meta.title}</h2>
                <p className="text-zinc-500 text-sm max-w-md mx-auto">{meta.subtitle}</p>
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBubble
                key={i}
                message={m}
                isLast={i === messages.length - 1 && m.role === "assistant" && !loading}
                onRegenerate={regenerate}
              />
            ))}
            {loading && (
              <div className="flex gap-4 fade-up">
                <div className="shrink-0 w-8 h-8 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 flex items-center justify-center text-[#00F3FF]">
                  <Icon size={16} weight="duotone" />
                </div>
                <div className="flex items-center gap-1 pt-3">
                  <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0s" }} />
                  <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.2s" }} />
                  <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.4s" }} />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-white/5 p-4 md:px-8 md:py-5 bg-[#05050A]">
          <div className="max-w-3xl mx-auto">
            {tool === "code_generator" && (
              <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1">
                <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 shrink-0">
                  Language
                </span>
                {LANGUAGES.map((l) => (
                  <button
                    key={l}
                    onClick={() => setLanguage(l)}
                    data-testid={`lang-${l}`}
                    className={cn(
                      "shrink-0 px-3 py-1 rounded-md text-xs border transition-all",
                      language === l
                        ? "border-[#00F3FF] text-[#00F3FF] bg-[#00F3FF]/10"
                        : "border-white/10 text-zinc-400 hover:border-white/30 hover:text-white",
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
            <div className="relative rounded-lg border border-white/10 bg-[#0B0B10] focus-within:border-[#00F3FF]/50 focus-within:shadow-[0_0_24px_rgba(0,243,255,0.08)] transition-all">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={meta.placeholder}
                rows={2}
                data-testid="tool-input"
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-600 resize-none px-4 py-3 pr-14 focus:outline-none max-h-48"
              />
              <button
                onClick={() => send()}
                disabled={loading || !input.trim()}
                data-testid="tool-send"
                className={cn(
                  "absolute right-2 bottom-2 p-2 rounded-md transition-all",
                  input.trim() && !loading
                    ? "bg-[#00F3FF] text-black hover:shadow-[0_0_20px_rgba(0,243,255,0.4)]"
                    : "bg-white/5 text-zinc-600 cursor-not-allowed",
                )}
              >
                <PaperPlaneRight size={16} weight="fill" />
              </button>
            </div>
            <p className="text-[10px] text-zinc-600 mt-2 text-center">
              Press <kbd className="font-mono">Enter</kbd> to send · <kbd className="font-mono">Shift+Enter</kbd> for newline
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
