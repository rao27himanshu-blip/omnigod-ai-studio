import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Palette, Lightning, Database } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Settings() {
  const { user, refresh } = useAuth();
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
      await api.patch("/users/me/api-keys", {
        default_provider: defaultProvider,
        default_model: defaultModel || null,
      });
      await refresh();
      toast.success("Settings saved");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const providerModels = models[defaultProvider] || [];

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-3xl mx-auto px-6 md:px-10 py-10">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Account · Settings
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-8">Settings</h1>

        <Section icon={Palette} title="Appearance" subtitle="Dark mode by default. More themes coming.">
          <div className="flex gap-3">
            <ThemeChip active label="Void Black" />
            <ThemeChip label="Aurora · soon" disabled />
            <ThemeChip label="Editorial · soon" disabled />
          </div>
        </Section>

        <Section icon={Lightning} title="AI defaults" subtitle="Provider and model used when nothing is selected in a tool.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              label="Default provider"
              value={defaultProvider}
              onChange={(v) => {
                setDefaultProvider(v);
                setDefaultModel("");
              }}
              testId="settings-default-provider"
              options={[
                { value: "openrouter", label: "OpenRouter (primary)" },
                { value: "groq", label: "Groq (fallback)" },
              ]}
            />
            <Select
              label="Default model"
              value={defaultModel}
              onChange={setDefaultModel}
              testId="settings-default-model"
              options={[
                { value: "", label: "Auto" },
                ...providerModels.map((m) => ({ value: m.id, label: m.label })),
              ]}
            />
          </div>
        </Section>

        <Section icon={Database} title="Data" subtitle="Your conversations are stored in your private workspace.">
          <p className="text-sm text-zinc-500">
            Use the Conversations tab inside each tool to delete history. Bulk export is coming soon.
          </p>
        </Section>

        <div className="mt-8 flex justify-end">
          <button
            onClick={save}
            disabled={saving}
            data-testid="save-settings"
            className="px-6 py-2.5 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="surface rounded-lg p-6 mb-4">
      <div className="flex items-center gap-2 mb-1">
        <Icon size={16} className="text-[#00F3FF]" weight="duotone" />
        <h2 className="font-heading text-lg tracking-tight">{title}</h2>
      </div>
      <p className="text-sm text-zinc-500 mb-5">{subtitle}</p>
      {children}
    </div>
  );
}

function Select({ label, value, onChange, options, testId }) {
  return (
    <div>
      <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full px-3 py-2.5 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ThemeChip({ label, active, disabled }) {
  return (
    <button
      disabled={disabled}
      className={`px-3 py-1.5 rounded-md text-xs border transition-all ${
        active
          ? "border-[#00F3FF] text-[#00F3FF] bg-[#00F3FF]/10"
          : "border-white/10 text-zinc-500"
      } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
    >
      {label}
    </button>
  );
}
