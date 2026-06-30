import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  MagnifyingGlass,
  X,
  Trash,
  PencilSimple,
  Check,
  ClockCounterClockwise,
  Funnel,
} from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { TOOLS, TOOL_ORDER } from "@/lib/tools";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 40;

export default function ChatHistory() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [toolFilter, setToolFilter] = useState(null);
  const [loading, setLoading] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(
    async ({ append = false, skip = 0 } = {}) => {
      setLoading(true);
      try {
        const { data } = await api.get("/conversations", {
          params: {
            tool: toolFilter || undefined,
            q: search || undefined,
            skip,
            limit: PAGE_SIZE,
          },
        });
        setTotal(data.total);
        setItems((prev) => (append ? [...prev, ...data.items] : data.items));
      } catch {
        toast.error("Failed to load history");
      } finally {
        setLoading(false);
      }
    },
    [toolFilter, search],
  );

  useEffect(() => {
    setItems([]);
    load({ append: false, skip: 0 });
  }, [load]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el || loading) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100 && items.length < total) {
      load({ append: true, skip: items.length });
    }
  };

  const startRename = (c) => {
    setRenaming(c.conversation_id);
    setRenameValue(c.title || "");
  };

  const submitRename = async (id) => {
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

  const remove = async (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await api.delete(`/conversations/${id}`);
      setItems((xs) => xs.filter((c) => c.conversation_id !== id));
      setTotal((t) => Math.max(0, t - 1));
      toast.success("Deleted");
    } catch {
      toast.error("Could not delete");
    }
  };

  return (
    <div className="h-full overflow-hidden pt-14 md:pt-0 flex flex-col">
      <div className="max-w-5xl w-full mx-auto px-6 md:px-10 py-8 flex-1 flex flex-col overflow-hidden">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Workspace · Chat History
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-6">All your conversations.</h1>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-3 mb-5">
          <div className="relative flex-1">
            <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title or message content…"
              data-testid="ch-search"
              className="w-full pl-9 pr-9 py-2.5 bg-[#0B0B10] border border-white/10 rounded-md text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF]"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                data-testid="ch-search-clear"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white"
              >
                <X size={12} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            <Funnel size={12} className="text-zinc-500 shrink-0 mr-1" />
            <FilterChip active={!toolFilter} onClick={() => setToolFilter(null)} testId="ch-filter-all">
              All
            </FilterChip>
            {TOOL_ORDER.map((k) => (
              <FilterChip
                key={k}
                active={toolFilter === k}
                onClick={() => setToolFilter(k)}
                testId={`ch-filter-${k}`}
              >
                {TOOLS[k].label}
              </FilterChip>
            ))}
          </div>
        </div>

        <div
          ref={listRef}
          onScroll={onScroll}
          className="flex-1 overflow-y-auto rounded-lg border border-white/5"
          data-testid="ch-list"
        >
          {items.length === 0 && !loading && (
            <div className="p-10 text-center text-sm text-zinc-500">
              {search || toolFilter ? "No matching conversations." : "No conversations yet."}
            </div>
          )}
          {items.map((c) => {
            const meta = TOOLS[c.tool] || TOOLS.chat;
            const Icon = meta.icon;
            const isRenaming = renaming === c.conversation_id;
            return (
              <div
                key={c.conversation_id}
                data-testid={`ch-row-${c.conversation_id}`}
                className="group border-b border-white/5 last:border-b-0 hover:bg-white/[0.02] transition-colors"
              >
                <Link
                  to={`${meta.path}?c=${c.conversation_id}`}
                  className="flex items-center gap-4 px-4 py-3"
                  onClick={(e) => {
                    if (isRenaming) e.preventDefault();
                  }}
                >
                  <div className="w-8 h-8 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center shrink-0">
                    <Icon size={14} weight="duotone" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onClick={(e) => e.preventDefault()}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === "Enter") submitRename(c.conversation_id);
                          if (e.key === "Escape") setRenaming(null);
                        }}
                        onBlur={() => submitRename(c.conversation_id)}
                        data-testid={`ch-rename-input-${c.conversation_id}`}
                        className="w-full bg-[#05050A] border border-[#00F3FF]/40 rounded px-2 py-1 text-sm focus:outline-none"
                      />
                    ) : (
                      <div className="text-sm truncate">{c.title || "Untitled"}</div>
                    )}
                    <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">
                      {meta.label} · updated {formatDate(c.updated_at)}
                    </div>
                  </div>
                  <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                    {isRenaming ? (
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          submitRename(c.conversation_id);
                        }}
                        data-testid={`ch-rename-confirm-${c.conversation_id}`}
                        className="p-1.5 rounded hover:bg-white/10 hover:text-[#00F3FF]"
                      >
                        <Check size={14} />
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startRename(c);
                        }}
                        data-testid={`ch-rename-${c.conversation_id}`}
                        className="p-1.5 rounded hover:bg-white/10 hover:text-white"
                      >
                        <PencilSimple size={14} />
                      </button>
                    )}
                    <button
                      onClick={(e) => remove(c.conversation_id, e)}
                      data-testid={`ch-delete-${c.conversation_id}`}
                      className="p-1.5 rounded hover:bg-white/10 hover:text-red-400"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </Link>
              </div>
            );
          })}
          {loading && (
            <div className="p-4 text-center text-xs text-zinc-500" data-testid="ch-loading">
              Loading…
            </div>
          )}
          {!loading && items.length > 0 && items.length < total && (
            <button
              onClick={() => load({ append: true, skip: items.length })}
              data-testid="ch-load-more"
              className="w-full p-4 text-center text-xs text-zinc-500 hover:text-white"
            >
              Load more ({total - items.length} remaining)
            </button>
          )}
        </div>

        <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-zinc-600 flex items-center gap-2">
          <ClockCounterClockwise size={12} />
          <span data-testid="ch-total">{total}</span> total {total === 1 ? "chat" : "chats"}
        </div>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, children, testId }) {
  return (
    <button
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "shrink-0 px-2.5 py-1 rounded-md text-xs border transition-all",
        active
          ? "border-[#00F3FF] text-[#00F3FF] bg-[#00F3FF]/10"
          : "border-white/10 text-zinc-400 hover:border-white/30 hover:text-white",
      )}
    >
      {children}
    </button>
  );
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
