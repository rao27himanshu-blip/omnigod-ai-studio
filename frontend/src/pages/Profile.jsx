import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { User, EnvelopeSimple, Calendar, ShieldCheck } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Profile() {
  const { user, refresh } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [picture, setPicture] = useState(user?.picture || "");
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const save = async () => {
    setSaving(true);
    try {
      await api.patch("/users/me", { name, picture: picture || null });
      await refresh();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-3xl mx-auto px-6 md:px-10 py-10">
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
          Account · Profile
        </div>
        <h1 className="font-heading text-4xl tracking-tighter mb-8">Your profile</h1>

        <div className="surface rounded-lg p-6 mb-6 flex items-center gap-5">
          <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-to-br from-[#00F3FF]/20 to-[#FF0055]/10 border border-white/10 flex items-center justify-center text-xl shrink-0">
            {picture ? (
              <img src={picture} alt={name} className="w-full h-full object-cover" />
            ) : (
              <span className="font-heading">{name?.[0]?.toUpperCase() || "U"}</span>
            )}
          </div>
          <div className="flex-1">
            <div className="font-heading text-xl">{user.name}</div>
            <div className="text-sm text-zinc-500">{user.email}</div>
            <div className="mt-2 flex items-center gap-3 text-xs">
              <span className="px-2 py-0.5 rounded-full bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] uppercase tracking-[0.15em]">
                {user.plan}
              </span>
              <span className="text-zinc-500 capitalize">via {user.auth_provider}</span>
            </div>
          </div>
        </div>

        <div className="surface rounded-lg p-6 space-y-5">
          <Row label="Name" icon={User}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="profile-name"
              className="w-full px-3 py-2 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
            />
          </Row>
          <Row label="Email" icon={EnvelopeSimple}>
            <input
              value={user.email}
              disabled
              data-testid="profile-email"
              className="w-full px-3 py-2 bg-[#05050A]/60 border border-white/5 rounded-md text-sm text-zinc-500 cursor-not-allowed"
            />
          </Row>
          <Row label="Avatar URL" icon={User}>
            <input
              value={picture}
              onChange={(e) => setPicture(e.target.value)}
              placeholder="https://…"
              data-testid="profile-picture"
              className="w-full px-3 py-2 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
            />
          </Row>
          <Row label="Provider" icon={ShieldCheck}>
            <div className="px-3 py-2 text-sm capitalize text-zinc-400">{user.auth_provider}</div>
          </Row>
          <Row label="Member since" icon={Calendar}>
            <div className="px-3 py-2 text-sm text-zinc-400">
              {new Date(user.created_at).toLocaleDateString()}
            </div>
          </Row>
        </div>

        <div className="mt-8 flex justify-end">
          <button
            onClick={save}
            disabled={saving}
            data-testid="save-profile"
            className="px-6 py-2.5 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, icon: Icon, children }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-3 items-center">
      <label className="flex items-center gap-2 text-xs uppercase tracking-[0.15em] text-zinc-500">
        <Icon size={12} /> {label}
      </label>
      {children}
    </div>
  );
}
