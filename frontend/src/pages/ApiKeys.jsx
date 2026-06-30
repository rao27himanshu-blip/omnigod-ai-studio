import { useEffect, useState } from "react";
import { Key, Check, Warning, EyeSlash } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function ApiKeys() {
  const { user, refresh } = useAuth();
  const [groqKey, setGroqKey] = useState("");
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [defaultProvider, setDefaultProvider] = useState("openrouter");
  const [defaultModel, setDefaultModel] = useState("");
  const [models, setModels] = useState({ openrouter: [], groq: [] });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/ai/models").then(({ data }) => setModels(data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setDefaultProvider(user.default_provider || "openrouter");
      setDefaultModel(user.default_model || "");
    }
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        default_provider: defaultProvider,
        default_model: defaultModel || null,
      };
      if (groqKey) payload.groq_api_key = groqKey;
      if (openrouterKey) payload.openrouter_api_key = openrouterKey;
      const { data } = await api.patch("/users/me/api-keys", payload);
      setGroqKey("");
      setOpenrouterKey("");
      await refresh();
      if (data?.warnings?.length) {
        data.warnings.forEach((w) => toast.warning(w));
      } else {
        toast.success("API keys updated");
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const removeKey = async (which) => {
    try {
      await api.patch("/users/me/api-keys", { [which]: "" });
      await refresh();
      toast.success("Key removed");
    } catch {
      toast.error("Could not remove");
    }
  };

  const providerModels = models[defaultProvider] || [];

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-3xl mx-auto px-6 md:px-10 py-10">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Account · API Keys
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-2">API Keys</h1>
        <p className="text-zinc-500 mb-8">
          Bring your own keys for OpenRouter and Groq. Keys are stored in your private workspace
          and never shared.
        </p>

        <KeyCard
          title="OpenRouter"
          desc="Access 50+ models — Claude, GPT, Gemini, Llama, and more."
          hasKey={user?.has_openrouter_key}
          value={openrouterKey}
          onChange={setOpenrouterKey}
          onRemove={() => removeKey("openrouter_api_key")}
          testIdPrefix="openrouter"
          helpUrl="https://openrouter.ai/keys"
        />

        <KeyCard
          title="Groq"
          desc="Ultra-fast inference on Llama, Mixtral, Gemma."
          hasKey={user?.has_groq_key}
          value={groqKey}
          onChange={setGroqKey}
          onRemove={() => removeKey("groq_api_key")}
          testIdPrefix="groq"
          helpUrl="https://console.groq.com/keys"
        />

        <div className="surface rounded-lg p-6 mt-6">
          <h2 className="font-heading text-lg tracking-tight mb-1">Default model</h2>
          <p className="text-sm text-zinc-500 mb-5">
            Used when no model is explicitly selected in a tool.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
                Provider
              </label>
              <select
                value={defaultProvider}
                onChange={(e) => {
                  setDefaultProvider(e.target.value);
                  setDefaultModel("");
                }}
                data-testid="default-provider"
                className="w-full px-3 py-2.5 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="groq">Groq</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
                Model
              </label>
              <select
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                data-testid="default-model"
                className="w-full px-3 py-2.5 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
              >
                <option value="">Auto</option>
                {providerModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <button
            onClick={save}
            disabled={saving}
            data-testid="save-api-keys"
            className="px-6 py-2.5 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function KeyCard({ title, desc, hasKey, value, onChange, onRemove, testIdPrefix, helpUrl }) {
  return (
    <div className="surface rounded-lg p-6 mb-4">
      <div className="flex items-start justify-between mb-1 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Key size={16} className="text-[#00F3FF]" weight="duotone" />
            <h3 className="font-heading text-lg tracking-tight">{title}</h3>
            {hasKey ? (
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#00F3FF] flex items-center gap-1 ml-2">
                <Check size={10} weight="bold" /> Configured
              </span>
            ) : (
              <span className="text-[10px] uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1 ml-2">
                <Warning size={10} weight="bold" /> Not set
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500 mt-1">{desc}</p>
        </div>
        <a
          href={helpUrl}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-[#00F3FF] hover:underline shrink-0"
        >
          Get key →
        </a>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <div className="relative flex-1">
          <EyeSlash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="password"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={hasKey ? "•••••••••••• (replace key)" : "Paste key"}
            data-testid={`${testIdPrefix}-key-input`}
            className="w-full pl-9 pr-3 py-2.5 bg-[#05050A] border border-white/10 rounded-md text-sm font-mono placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF]"
          />
        </div>
        {hasKey && (
          <button
            onClick={onRemove}
            data-testid={`${testIdPrefix}-remove-key`}
            className="px-3 py-2.5 text-xs text-zinc-400 hover:text-red-400 border border-white/10 hover:border-red-500/30 rounded-md transition-colors"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
