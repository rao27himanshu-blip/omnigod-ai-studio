import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  PaperPlaneRight,
  Plus,
  Trash,
  PencilSimple,
  Check,
  X,
  MagnifyingGlass,
  ClockCounterClockwise,
} from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { MessageBubble } from "@/components/MessageBubble";
import { ModelPicker } from "@/components/ModelPicker";
import { ProviderHealthBanner } from "@/components/ProviderHealthBanner";
import { TOOLS } from "@/lib/tools";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;
const LAST_KEY = (tool) => `omnigod:last:${tool}`;

export function ToolWorkspace({ tool }) {
  const meta = TOOLS[tool];
  const Icon = meta.icon;
  const navigate = useNavigate();
  const location = useLocation();

  // Conversation list state (pagination + search)
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [listLoading, setListLoading] = useState(false);

  // Active conversation
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  // Composer
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Model
  const [provider, setProvider] = useState(null);
  const [model, setModel] = useState(null);

  // Tool-specific config
  const initialConfig = useMemo(() => {
    const cfg = {};
    Object.entries(meta.config || {}).forEach(([k, v]) => {
      cfg[k] = v.default ?? (v.type === "text" ? "" : "");
    });
    return cfg;
  }, [meta]);
  const [config, setConfig] = useState(initialConfig);

  const scrollRef = useRef(null);
  const listRef = useRef(null);
  const textareaRef = useRef(null);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadConversations = useCallback(
    async ({ append = false, skip = 0 } = {}) => {
      setListLoading(true);
      try {
        const { data } = await api.get("/conversations", {
          params: { tool, q: search || undefined, skip, limit: PAGE_SIZE },
        });
        setTotal(data.total);
        setItems((prev) => (append ? [...prev, ...data.items] : data.items));
      } catch {
        // ignore
      } finally {
        setListLoading(false);
      }
    },
    [tool, search],
  );

  // Initial load + reload on tool / search change
  useEffect(() => {
    setItems([]);
    loadConversations({ append: false, skip: 0 });
  }, [loadConversations]);

  // Reset workspace when tool changes; restore last opened
  useEffect(() => {
    const urlMatch = new URLSearchParams(location.search).get("c");
    const stored = localStorage.getItem(LAST_KEY(tool));
    const candidate = urlMatch || stored;
    setConfig(initialConfig);
    setInput("");
    if (candidate) {
      openConversation(candidate, { silent: true });
    } else {
      setActiveId(null);
      setMessages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const openConversation = async (id, opts = {}) => {
    try {
      const { data } = await api.get(`/conversations/${id}`);
      setActiveId(id);
      setMessages(data.messages || []);
      localStorage.setItem(LAST_KEY(tool), id);
      const sp = new URLSearchParams(location.search);
      sp.set("c", id);
      navigate({ search: `?${sp.toString()}` }, { replace: true });
    } catch {
      if (!opts.silent) toast.error("Failed to load conversation");
      localStorage.removeItem(LAST_KEY(tool));
    }
  };

  const newConversation = () => {
    setActiveId(null);
    setMessages([]);
    setInput("");
    localStorage.removeItem(LAST_KEY(tool));
    const sp = new URLSearchParams(location.search);
    sp.delete("c");
    navigate({ search: sp.toString() ? `?${sp.toString()}` : "" }, { replace: true });
    textareaRef.current?.focus();
  };

  const startRename = (c, e) => {
    e.stopPropagation();
    setRenaming(c.conversation_id);
    setRenameValue(c.title || "");
  };

  const submitRename = async (id, e) => {
    e?.stopPropagation();
    const newTitle = renameValue.trim();
    if (!newTitle) {
      setRenaming(null);
      return;
    }
    try {
      await api.patch(`/conversations/${id}`, { title: newTitle });
      setItems((xs) => xs.map((c) => (c.conversation_id === id ? { ...c, title: newTitle } : c)));
      toast.success("Renamed");
    } catch {
      toast.error("Failed to rename");
    } finally {
      setRenaming(null);
    }
  };

  const deleteConversation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/conversations/${id}`);
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
        localStorage.removeItem(LAST_KEY(tool));
      }
      setItems((xs) => xs.filter((c) => c.conversation_id !== id));
      setTotal((t) => Math.max(0, t - 1));
      toast.success("Deleted");
    } catch {
      toast.error("Could not delete");
    }
  };

  const onScrollList = () => {
    const el = listRef.current;
    if (!el || listLoading) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80 && items.length < total) {
      loadConversations({ append: true, skip: items.length });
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
      const payload = {
        tool,
        conversation_id: activeId,
        messages: history.map(({ role, content }) => ({ role, content })),
        provider,
        model,
        ...config,
      };
      // Drop empty config fields
      Object.keys(payload).forEach((k) => {
        if (payload[k] === "" || payload[k] === null || payload[k] === undefined) delete payload[k];
      });
      const { data } = await api.post("/ai/run", payload);
      setActiveId(data.conversation_id);
      localStorage.setItem(LAST_KEY(tool), data.conversation_id);
      const sp = new URLSearchParams(location.search);
      sp.set("c", data.conversation_id);
      navigate({ search: `?${sp.toString()}` }, { replace: true });
      setMessages([
        ...history,
        {
          role: "assistant",
          content: data.content,
          provider: data.provider,
          model: data.model,
        },
      ]);
      loadConversations({ append: false, skip: 0 });
    } catch (err) {
      const detail = err?.response?.data?.detail || "Generation failed";
      toast.error(detail);
      setMessages((m) => [...m, { role: "assistant", content: `**Error:** ${detail}` }]);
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
        <div className="p-4 border-b border-white/5 space-y-3">
          <button
            onClick={newConversation}
            data-testid="new-conversation"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-[#00F3FF]/30 text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_15px_rgba(0,243,255,0.2)] transition-all text-sm"
          >
            <Plus size={16} /> New conversation
          </button>
          <div className="relative">
            <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search history…"
              data-testid="history-search"
              className="w-full pl-9 pr-8 py-2 bg-[#05050A] border border-white/10 rounded-md text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF]"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white"
                data-testid="history-search-clear"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
        <div
          ref={listRef}
          onScroll={onScrollList}
          className="flex-1 overflow-y-auto p-2 space-y-1"
          data-testid="history-list"
        >
          {items.length === 0 && !listLoading && (
            <p className="px-3 py-2 text-xs text-zinc-500">
              {search ? "No matches." : "No history yet."}
            </p>
          )}
          {items.map((c) => (
            <div
              key={c.conversation_id}
              onClick={() => renaming !== c.conversation_id && openConversation(c.conversation_id)}
              data-testid={`history-item-${c.conversation_id}`}
              className={cn(
                "group flex items-center gap-2 px-3 py-2 rounded-md text-sm cursor-pointer transition-colors",
                activeId === c.conversation_id
                  ? "bg-white/5 text-white"
                  : "text-zinc-400 hover:text-white hover:bg-white/5",
              )}
            >
              {renaming === c.conversation_id ? (
                <input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitRename(c.conversation_id, e);
                    if (e.key === "Escape") setRenaming(null);
                  }}
                  onBlur={(e) => submitRename(c.conversation_id, e)}
                  data-testid={`rename-input-${c.conversation_id}`}
                  className="flex-1 bg-[#05050A] border border-[#00F3FF]/40 rounded px-2 py-1 text-xs text-white focus:outline-none"
                />
              ) : (
                <span className="truncate flex-1">{c.title || "Untitled"}</span>
              )}
              <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                {renaming === c.conversation_id ? (
                  <button
                    onClick={(e) => submitRename(c.conversation_id, e)}
                    className="p-1 rounded hover:bg-white/10 hover:text-[#00F3FF]"
                    data-testid={`rename-confirm-${c.conversation_id}`}
                  >
                    <Check size={12} />
                  </button>
                ) : (
                  <button
                    onClick={(e) => startRename(c, e)}
                    className="p-1 rounded hover:bg-white/10 hover:text-white"
                    data-testid={`rename-start-${c.conversation_id}`}
                  >
                    <PencilSimple size={12} />
                  </button>
                )}
                <button
                  onClick={(e) => deleteConversation(c.conversation_id, e)}
                  className="p-1 rounded hover:bg-white/10 hover:text-red-400"
                  data-testid={`delete-${c.conversation_id}`}
                >
                  <Trash size={12} />
                </button>
              </div>
            </div>
          ))}
          {listLoading && (
            <p className="px-3 py-2 text-xs text-zinc-500" data-testid="history-loading">
              Loading…
            </p>
          )}
          {!listLoading && items.length > 0 && items.length < total && (
            <button
              onClick={() => loadConversations({ append: true, skip: items.length })}
              className="w-full px-3 py-2 text-xs text-zinc-500 hover:text-white"
              data-testid="history-load-more"
            >
              Load more ({total - items.length} remaining)
            </button>
          )}
        </div>
        <div className="border-t border-white/5 px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-zinc-600 flex items-center gap-2">
          <ClockCounterClockwise size={12} /> {total} {total === 1 ? "chat" : "chats"}
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b border-white/5 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 flex items-center justify-center text-[#00F3FF] shrink-0">
              <Icon size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-lg tracking-tight truncate" data-testid="tool-title">
                {meta.title}
              </h1>
              <p className="text-xs text-zinc-500 truncate">{meta.subtitle}</p>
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
          <div className="max-w-3xl mx-auto space-y-3">
            <ToolConfigStrip meta={meta} config={config} setConfig={setConfig} />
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
            <p className="text-[10px] text-zinc-600 text-center">
              Press <kbd className="font-mono">Enter</kbd> to send · <kbd className="font-mono">Shift+Enter</kbd> for newline
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolConfigStrip({ meta, config, setConfig }) {
  if (!meta.config) return null;
  return (
    <div className="space-y-2">
      {Object.entries(meta.config).map(([key, def]) => {
        if (def.type === "chips") {
          return (
            <div key={key} className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 shrink-0 w-20">
                {def.label}
              </span>
              {def.options.map((opt) => {
                const isActive = config[key] === opt;
                return (
                  <button
                    key={opt}
                    onClick={() => setConfig((c) => ({ ...c, [key]: opt }))}
                    data-testid={`cfg-${key}-${String(opt).replace(/[\s/]+/g, "-")}`}
                    className={cn(
                      "shrink-0 px-2.5 py-1 rounded-md text-xs border transition-all",
                      isActive
                        ? "border-[#00F3FF] text-[#00F3FF] bg-[#00F3FF]/10"
                        : "border-white/10 text-zinc-400 hover:border-white/30 hover:text-white",
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          );
        }
        if (def.type === "text") {
          return (
            <div key={key} className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 shrink-0 w-20">
                {def.label}
              </span>
              <input
                value={config[key] || ""}
                onChange={(e) => setConfig((c) => ({ ...c, [key]: e.target.value }))}
                placeholder={def.placeholder}
                data-testid={`cfg-${key}`}
                className="flex-1 px-2 py-1 bg-[#0B0B10] border border-white/10 rounded text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF]"
              />
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
