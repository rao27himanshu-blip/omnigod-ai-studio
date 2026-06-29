import { useEffect, useState } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";

export function ModelPicker({ provider, model, onChange }) {
  const [data, setData] = useState({ openrouter: [], groq: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/ai/models")
      .then(({ data }) => {
        setData(data);
        if (!provider) {
          onChange(data.default_provider, data.default_model);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentLabel = (() => {
    if (loading) return "Loading…";
    const all = [...(data.openrouter || []), ...(data.groq || [])];
    const m = all.find((x) => x.id === model && x.provider === provider);
    return m ? m.label : "Auto";
  })();

  const select = (p, m) => onChange(p, m);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          data-testid="model-picker"
          className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-white/10 hover:border-white/30 hover:bg-white/5 text-sm text-zinc-300 transition-colors"
        >
          <span className="font-mono text-xs text-zinc-500 hidden sm:inline">
            {provider || "auto"}
          </span>
          <span className="max-w-[140px] truncate">{currentLabel}</span>
          <CaretDown size={12} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="bg-[#0B0B10] border-white/10 text-white w-64"
      >
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
          OpenRouter (primary)
        </DropdownMenuLabel>
        {(data.openrouter || []).map((m) => (
          <DropdownMenuItem
            key={m.id}
            onClick={() => select("openrouter", m.id)}
            className="flex justify-between cursor-pointer focus:bg-white/5"
            data-testid={`model-${m.id.replace(/\//g, "-")}`}
          >
            <span className="truncate">{m.label}</span>
            {provider === "openrouter" && model === m.id && (
              <Check size={14} className="text-[#00F3FF]" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="bg-white/5" />
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
          Groq (fallback)
        </DropdownMenuLabel>
        {(data.groq || []).map((m) => (
          <DropdownMenuItem
            key={m.id}
            onClick={() => select("groq", m.id)}
            className="flex justify-between cursor-pointer focus:bg-white/5"
            data-testid={`model-${m.id}`}
          >
            <span className="truncate">{m.label}</span>
            {provider === "groq" && model === m.id && (
              <Check size={14} className="text-[#00F3FF]" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
