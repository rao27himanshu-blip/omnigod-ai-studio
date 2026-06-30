import { useEffect, useMemo, useRef, useState, useCallback } from "react";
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
  CircleNotch,
  CheckCircle,
  WarningCircle,
  Stop,
  CaretDown,
  CaretRight,
  Copy,
  Sparkle,
  ListNumbers,
  FileText,
} from "@phosphor-icons/react";
import { api, API } from "@/lib/api";
import { TOOLS } from "@/lib/tools";
import { Markdown } from "@/components/Markdown";
import { ModelPicker } from "@/components/ModelPicker";
import { ProviderHealthBanner } from "@/components/ProviderHealthBanner";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;
const LAST_KEY = (tool) => `omnigod:last:${tool}`;

export function AgentRunner({ tool }) {
  const meta = TOOLS[tool];
  const Icon = meta.icon;
  const navigate = useNavigate();
  const location = useLocation();

  // History panel (mirrors ToolWorkspace UX)
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  // Active conversation (for re-loading prior agent runs)
  const [activeId, setActiveId] = useState(null);
  const [activeRun, setActiveRun] = useState(null); // { goal, plan, steps, final }

  // Compose
  const [goal, setGoal] = useState("");
  const [provider, setProvider] = useState(null);
  const [model, setModel] = useState(null);
  const initialConfig = useMemo(() => {
    const cfg = {};
    Object.entries(meta.config || {}).forEach(([k, v]) => {
      cfg[k] = v.default ?? (v.type === "text" ? "" : "");
    });
    return cfg;
  }, [meta]);
  const [config, setConfig] = useState(initialConfig);

  // Run state
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState(null); // "plan" | "steps" | "synthesize"
  const [planSteps, setPlanSteps] = useState([]); // [{title, objective, status, output, provider, model}]
  const [currentIdx, setCurrentIdx] = useState(null);
  const [finalText, setFinalText] = useState(null);
  const [errorText, setErrorText] = useState(null);
  const [expanded, setExpanded] = useState({}); // index -> bool
  const abortRef = useRef(null);

  const listRef = useRef(null);
  const goalRef = useRef(null);
  const scrollRef = useRef(null);

  // Debounce search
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
        /* ignore */
      } finally {
        setListLoading(false);
      }
    },
    [tool, search],
  );

  useEffect(() => {
    setItems([]);
    loadConversations({ append: false, skip: 0 });
  }, [loadConversations]);

  // Restore last opened on tool change
  useEffect(() => {
    const urlMatch = new URLSearchParams(location.search).get("c");
    const stored = localStorage.getItem(LAST_KEY(tool));
    const candidate = urlMatch || stored;
    setConfig(initialConfig);
    setGoal("");
    setActiveRun(null);
    setPlanSteps([]);
    setFinalText(null);
    setErrorText(null);
    setPhase(null);
    setCurrentIdx(null);
    setExpanded({});
    if (candidate) {
      openConversation(candidate, { silent: true });
    } else {
      setActiveId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  // Auto-scroll on updates
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [planSteps, finalText, phase, currentIdx]);

  const openConversation = async (id, opts = {}) => {
    try {
      const { data } = await api.get(`/conversations/${id}`);
      setActiveId(id);
      localStorage.setItem(LAST_KEY(tool), id);
      const sp = new URLSearchParams(location.search);
      sp.set("c", id);
      navigate({ search: `?${sp.toString()}` }, { replace: true });
      // Find the assistant message with agent_run metadata
      const lastAssistant = [...(data.messages || [])].reverse().find(
        (m) => m.role === "assistant" && m.agent_run,
      );
      const userMsg = [...(data.messages || [])].reverse().find((m) => m.role === "user");
      if (lastAssistant) {
        setActiveRun({
          goal: userMsg?.content || "",
          plan: lastAssistant.agent_run.plan || [],
          steps: lastAssistant.agent_run.steps || [],
          final: lastAssistant.content,
          provider: lastAssistant.provider,
          model: lastAssistant.model,
          depth: lastAssistant.agent_run.depth,
          audience: lastAssistant.agent_run.audience,
        });
        setPlanSteps(
          (lastAssistant.agent_run.steps || []).map((s) => ({
            ...s,
            status: "done",
          })),
        );
        setFinalText(lastAssistant.content);
        setPhase("done");
      } else if (data.messages?.length) {
        // legacy single-shot agent conversation
        const lastA = [...data.messages].reverse().find((m) => m.role === "assistant");
        setActiveRun({
          goal: userMsg?.content || "",
          plan: [],
          steps: [],
          final: lastA?.content || "",
          provider: lastA?.provider,
          model: lastA?.model,
        });
        setPlanSteps([]);
        setFinalText(lastA?.content || "");
        setPhase("done");
      } else {
        setActiveRun(null);
        setPlanSteps([]);
        setFinalText(null);
        setPhase(null);
      }
    } catch {
      if (!opts.silent) toast.error("Failed to load conversation");
      localStorage.removeItem(LAST_KEY(tool));
    }
  };

  const newRun = () => {
    if (running) return;
    setActiveId(null);
    setActiveRun(null);
    setPlanSteps([]);
    setFinalText(null);
    setErrorText(null);
    setPhase(null);
    setCurrentIdx(null);
    setExpanded({});
    setGoal("");
    localStorage.removeItem(LAST_KEY(tool));
    const sp = new URLSearchParams(location.search);
    sp.delete("c");
    navigate({ search: sp.toString() ? `?${sp.toString()}` : "" }, { replace: true });
    goalRef.current?.focus();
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
        setActiveRun(null);
        setPlanSteps([]);
        setFinalText(null);
        setPhase(null);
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

  const stop = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setRunning(false);
    setPhase("cancelled");
    toast.message("Agent stopped");
  };

  const start = async () => {
    if (!goal.trim() || running) return;
    setRunning(true);
    setErrorText(null);
    setPlanSteps([]);
    setFinalText(null);
    setPhase("plan");
    setCurrentIdx(null);
    setExpanded({});

    const controller = new AbortController();
    abortRef.current = controller;

    const body = {
      agent: tool,
      goal: goal.trim(),
      conversation_id: activeId || undefined,
      provider: provider || undefined,
      model: model || undefined,
      depth: config.depth || undefined,
      audience: config.audience || undefined,
      language: config.language || undefined,
    };

    try {
      const resp = await fetch(`${API}/agents/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!resp.ok || !resp.body) {
        let detail = `HTTP ${resp.status}`;
        try {
          const j = await resp.json();
          detail = j.detail || detail;
        } catch {
          /* ignore */
        }
        throw new Error(detail);
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n\n")) !== -1) {
          const raw = buf.slice(0, nl);
          buf = buf.slice(nl + 2);
          const line = raw.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = line.slice(6);
          let evt;
          try {
            evt = JSON.parse(payload);
          } catch {
            continue;
          }
          handleEvent(evt);
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        // already handled in stop()
      } else {
        setErrorText(err.message || "Agent run failed");
        toast.error(err.message || "Agent run failed");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const handleEvent = (evt) => {
    switch (evt.type) {
      case "started":
        setPhase("plan");
        break;
      case "phase":
        setPhase(evt.phase);
        break;
      case "plan": {
        const steps = (evt.steps || []).map((s) => ({
          title: s.title,
          objective: s.objective,
          status: "pending",
          output: null,
          provider: null,
          model: null,
        }));
        setPlanSteps(steps);
        setPhase("steps");
        break;
      }
      case "step_started":
        setCurrentIdx(evt.index);
        setPlanSteps((xs) =>
          xs.map((s, i) =>
            i === evt.index - 1 ? { ...s, status: "running", title: evt.title || s.title } : s,
          ),
        );
        break;
      case "step_complete":
        setPlanSteps((xs) =>
          xs.map((s, i) =>
            i === evt.index - 1
              ? {
                  ...s,
                  status: "done",
                  output: evt.output,
                  provider: evt.provider,
                  model: evt.model,
                  title: evt.title || s.title,
                }
              : s,
          ),
        );
        setExpanded((e) => ({ ...e, [evt.index]: true }));
        break;
      case "final":
        setFinalText(evt.content);
        setPhase("done");
        break;
      case "done":
        setActiveId(evt.conversation_id);
        localStorage.setItem(LAST_KEY(tool), evt.conversation_id);
        const sp = new URLSearchParams(location.search);
        sp.set("c", evt.conversation_id);
        navigate({ search: `?${sp.toString()}` }, { replace: true });
        loadConversations({ append: false, skip: 0 });
        toast.success("Agent complete");
        break;
      case "cancelled":
        setPhase("cancelled");
        toast.message("Agent cancelled");
        break;
      case "error":
        setErrorText(evt.detail || "Agent error");
        toast.error(evt.detail || "Agent error");
        break;
      default:
        break;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      start();
    }
  };

  const phaseLabel = useMemo(() => {
    if (phase === "plan") return "Planning steps…";
    if (phase === "steps") return `Step ${currentIdx || ""} of ${planSteps.length || ""}…`;
    if (phase === "synthesize") return "Synthesizing final deliverable…";
    if (phase === "done") return "Complete";
    if (phase === "cancelled") return "Cancelled";
    return null;
  }, [phase, currentIdx, planSteps.length]);

  return (
    <div className="h-full flex pt-14 md:pt-0" data-testid={`agent-${tool}`}>
      {/* History panel */}
      <div className="hidden lg:flex w-72 shrink-0 border-r border-white/5 flex-col bg-[#07070C]">
        <div className="p-4 border-b border-white/5 space-y-3">
          <button
            onClick={newRun}
            disabled={running}
            data-testid="new-agent-run"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-[#00F3FF]/30 text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_15px_rgba(0,243,255,0.2)] transition-all text-sm disabled:opacity-50"
          >
            <Plus size={16} /> New run
          </button>
          <div className="relative">
            <MagnifyingGlass
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
            />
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
              {search ? "No matches." : "No agent runs yet."}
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
                  >
                    <Check size={12} />
                  </button>
                ) : (
                  <button
                    onClick={(e) => startRename(c, e)}
                    className="p-1 rounded hover:bg-white/10 hover:text-white"
                  >
                    <PencilSimple size={12} />
                  </button>
                )}
                <button
                  onClick={(e) => deleteConversation(c.conversation_id, e)}
                  className="p-1 rounded hover:bg-white/10 hover:text-red-400"
                >
                  <Trash size={12} />
                </button>
              </div>
            </div>
          ))}
          {listLoading && <p className="px-3 py-2 text-xs text-zinc-500">Loading…</p>}
          {!listLoading && items.length > 0 && items.length < total && (
            <button
              onClick={() => loadConversations({ append: true, skip: items.length })}
              className="w-full px-3 py-2 text-xs text-zinc-500 hover:text-white"
            >
              Load more ({total - items.length} remaining)
            </button>
          )}
        </div>
        <div className="border-t border-white/5 px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-zinc-600 flex items-center gap-2">
          <ClockCounterClockwise size={12} /> {total} {total === 1 ? "run" : "runs"}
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
              <h1
                className="font-heading text-lg tracking-tight truncate"
                data-testid="tool-title"
              >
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
          <div className="max-w-4xl mx-auto space-y-5">
            {!phase && !running && (
              <div className="text-center py-12">
                <div className="inline-flex w-12 h-12 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 items-center justify-center text-[#00F3FF] mb-4">
                  <Icon size={22} weight="duotone" />
                </div>
                <h2 className="font-heading text-3xl tracking-tighter mb-2">{meta.title}</h2>
                <p className="text-zinc-500 text-sm max-w-md mx-auto">
                  Give the agent a goal. It will plan → execute steps → synthesize a final deliverable.
                </p>
              </div>
            )}

            {phase && (
              <ProgressStrip
                phase={phase}
                planSteps={planSteps}
                currentIdx={currentIdx}
                running={running}
                onStop={stop}
              />
            )}

            {phaseLabel && running && (
              <div className="flex items-center gap-2 text-xs text-zinc-400" data-testid="agent-phase">
                <CircleNotch size={14} className="animate-spin text-[#00F3FF]" />
                {phaseLabel}
              </div>
            )}

            {planSteps.length > 0 && (
              <div className="space-y-2" data-testid="agent-plan">
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  <ListNumbers size={12} /> Plan ({planSteps.length} steps)
                </div>
                {planSteps.map((s, i) => (
                  <StepCard
                    key={i}
                    index={i + 1}
                    step={s}
                    expanded={!!expanded[i + 1]}
                    onToggle={() => setExpanded((e) => ({ ...e, [i + 1]: !e[i + 1] }))}
                  />
                ))}
              </div>
            )}

            {finalText && (
              <div className="surface rounded-lg p-6" data-testid="agent-final">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[#00F3FF]">
                    <Sparkle size={12} weight="fill" /> Final deliverable
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(finalText);
                      toast.success("Copied");
                    }}
                    className="text-xs text-zinc-500 hover:text-[#00F3FF] inline-flex items-center gap-1"
                    data-testid="agent-final-copy"
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
                <Markdown>{finalText}</Markdown>
              </div>
            )}

            {errorText && (
              <div
                className="surface rounded-lg p-4 border border-red-500/30 bg-red-500/[0.05] text-sm text-red-300 flex items-start gap-2"
                data-testid="agent-error"
              >
                <WarningCircle size={16} className="mt-0.5 shrink-0" />
                <span>{errorText}</span>
              </div>
            )}
          </div>
        </div>

        {/* Composer */}
        <div className="border-t border-white/5 p-4 md:px-8 md:py-5 bg-[#05050A]">
          <div className="max-w-4xl mx-auto space-y-3">
            <ToolConfigStrip meta={meta} config={config} setConfig={setConfig} />
            <div className="relative rounded-lg border border-white/10 bg-[#0B0B10] focus-within:border-[#00F3FF]/50 focus-within:shadow-[0_0_24px_rgba(0,243,255,0.08)] transition-all">
              <textarea
                ref={goalRef}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={meta.placeholder}
                rows={3}
                data-testid="agent-goal"
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-600 resize-none px-4 py-3 pr-14 focus:outline-none max-h-48"
              />
              {running ? (
                <button
                  onClick={stop}
                  data-testid="agent-stop"
                  className="absolute right-2 bottom-2 p-2 rounded-md bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25"
                  title="Stop agent"
                >
                  <Stop size={16} weight="fill" />
                </button>
              ) : (
                <button
                  onClick={start}
                  disabled={!goal.trim()}
                  data-testid="agent-start"
                  className={cn(
                    "absolute right-2 bottom-2 p-2 rounded-md transition-all",
                    goal.trim()
                      ? "bg-[#00F3FF] text-black hover:shadow-[0_0_20px_rgba(0,243,255,0.4)]"
                      : "bg-white/5 text-zinc-600 cursor-not-allowed",
                  )}
                >
                  <PaperPlaneRight size={16} weight="fill" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-zinc-600 text-center">
              <kbd className="font-mono">⌘/Ctrl+Enter</kbd> to run · agent will save the run to Chat
              History automatically
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProgressStrip({ phase, planSteps, currentIdx, running, onStop }) {
  const total = planSteps.length || 0;
  const done = planSteps.filter((s) => s.status === "done").length;
  const isPlan = phase === "plan";
  const isSynth = phase === "synthesize";
  const isDone = phase === "done";
  const isCancelled = phase === "cancelled";

  // Computed progress: plan = 5%, steps = 5%-90%, synth = 90%-100%
  let pct = 0;
  if (isPlan) pct = 5;
  else if (phase === "steps" && total > 0) {
    pct = 5 + (done / total) * 85;
    if (currentIdx && done < total) pct = 5 + ((done + 0.5) / total) * 85;
  } else if (isSynth) pct = 92;
  else if (isDone) pct = 100;
  else if (isCancelled) pct = Math.max(pct, 100);

  return (
    <div className="surface rounded-lg p-4" data-testid="agent-progress">
      <div className="flex items-center justify-between mb-3 gap-3">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 flex items-center gap-2">
          <FileText size={12} /> Agent run
          {isDone && (
            <span className="text-[#00F3FF] inline-flex items-center gap-1">
              · <CheckCircle size={12} weight="fill" /> done
            </span>
          )}
          {isCancelled && <span className="text-amber-300">· cancelled</span>}
        </div>
        {running && (
          <button
            onClick={onStop}
            data-testid="agent-progress-stop"
            className="text-xs px-2 py-1 rounded-md border border-red-500/40 text-red-300 hover:bg-red-500/10 inline-flex items-center gap-1"
          >
            <Stop size={12} weight="fill" /> Stop
          </button>
        )}
      </div>
      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full transition-all duration-500",
            isCancelled
              ? "bg-amber-400"
              : "bg-gradient-to-r from-[#00F3FF] to-[#00F3FF]/60",
          )}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      {total > 0 && (
        <div className="mt-3 flex items-center gap-1.5 flex-wrap" data-testid="agent-progress-pills">
          {planSteps.map((s, i) => (
            <span
              key={i}
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] border",
                s.status === "done"
                  ? "border-[#00F3FF]/50 text-[#00F3FF] bg-[#00F3FF]/5"
                  : s.status === "running"
                    ? "border-amber-400/60 text-amber-300 bg-amber-400/5 animate-pulse"
                    : "border-white/10 text-zinc-500",
              )}
            >
              {i + 1}. {s.title.length > 30 ? s.title.slice(0, 28) + "…" : s.title}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function StepCard({ index, step, expanded, onToggle }) {
  const StatusIcon =
    step.status === "done"
      ? CheckCircle
      : step.status === "running"
        ? CircleNotch
        : null;
  return (
    <div
      className={cn(
        "surface rounded-lg overflow-hidden transition-all",
        step.status === "running" && "border-amber-400/40",
      )}
      data-testid={`agent-step-${index}`}
    >
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] text-left"
        data-testid={`agent-step-${index}-toggle`}
      >
        <span
          className={cn(
            "w-7 h-7 rounded-full border flex items-center justify-center text-xs font-mono shrink-0",
            step.status === "done"
              ? "bg-[#00F3FF]/10 border-[#00F3FF]/40 text-[#00F3FF]"
              : step.status === "running"
                ? "bg-amber-400/10 border-amber-400/40 text-amber-300"
                : "bg-white/5 border-white/10 text-zinc-500",
          )}
        >
          {step.status === "running" ? (
            <CircleNotch size={12} className="animate-spin" />
          ) : (
            index
          )}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{step.title}</div>
          {step.objective && (
            <div className="text-[11px] text-zinc-500 truncate">{step.objective}</div>
          )}
        </div>
        {StatusIcon && step.status === "done" && (
          <StatusIcon size={14} weight="fill" className="text-[#00F3FF] shrink-0" />
        )}
        {step.output &&
          (expanded ? (
            <CaretDown size={14} className="text-zinc-500 shrink-0" />
          ) : (
            <CaretRight size={14} className="text-zinc-500 shrink-0" />
          ))}
      </button>
      {expanded && step.output && (
        <div className="border-t border-white/5 px-4 py-4 bg-[#05050A]/60" data-testid={`agent-step-${index}-output`}>
          <Markdown>{step.output}</Markdown>
          {(step.provider || step.model) && (
            <div className="mt-3 text-[10px] font-mono text-zinc-600">
              {step.provider}/{step.model}
            </div>
          )}
        </div>
      )}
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
