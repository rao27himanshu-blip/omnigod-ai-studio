import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  House,
  ChatCircleDots,
  Sparkle,
  Code,
  Article,
  YoutubeLogo,
  Image,
  ClockCounterClockwise,
  Stack,
  GearSix,
  User,
  Key,
  SignOut,
  List,
  X,
  Robot,
  FlowArrow,
} from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/app", label: "Home", icon: House, end: true, testId: "nav-home" },
  { to: "/app/chat", label: "AI Chat", icon: ChatCircleDots, testId: "nav-chat" },
  { to: "/app/prompt-improver", label: "Prompt Improver", icon: Sparkle, testId: "nav-prompt" },
  { to: "/app/code-generator", label: "Code Generator", icon: Code, testId: "nav-code" },
  { to: "/app/blog-writer", label: "Blog Writer", icon: Article, testId: "nav-blog" },
  { to: "/app/youtube-script", label: "YouTube Script", icon: YoutubeLogo, testId: "nav-youtube" },
  { to: "/app/image-prompt", label: "Image Prompt", icon: Image, testId: "nav-image" },
  { to: "/app/agents", label: "AI Agents", icon: Robot, testId: "nav-agents" },
  { to: "/app/workflows", label: "Workflows", icon: FlowArrow, testId: "nav-workflows" },
  { to: "/app/history", label: "Chat History", icon: ClockCounterClockwise, testId: "nav-history" },
  { to: "/app/tools", label: "AI Tools", icon: Stack, testId: "nav-tools" },
];

const SECONDARY = [
  { to: "/app/api-keys", label: "API Keys", icon: Key, testId: "nav-api-keys" },
  { to: "/app/settings", label: "Settings", icon: GearSix, testId: "nav-settings" },
  { to: "/app/profile", label: "Profile", icon: User, testId: "nav-profile" },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 bg-[#05050A]/90 backdrop-blur-xl border-b border-white/5">
        <Link to="/app" className="flex items-center gap-2" data-testid="brand-link-mobile">
          <div className="w-7 h-7 rounded-md bg-[#00F3FF] flex items-center justify-center text-black font-bold">
            Ω
          </div>
          <span className="font-heading text-base tracking-tight">OmniGod</span>
        </Link>
        <button
          data-testid="sidebar-toggle"
          onClick={() => setMobileOpen((v) => !v)}
          className="p-2 rounded-md hover:bg-white/5 transition-colors"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X size={22} /> : <List size={22} />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        data-testid="sidebar"
        className={cn(
          "fixed md:static z-30 w-64 h-screen bg-[#05050A] border-r border-white/5 flex flex-col",
          "transition-transform duration-300 ease-out",
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          "pt-14 md:pt-0",
        )}
      >
        <div className="px-5 py-5 hidden md:flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-[#00F3FF] flex items-center justify-center text-black font-bold text-lg">
            Ω
          </div>
          <div className="leading-tight">
            <div className="font-heading text-base tracking-tight">OmniGod</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">AI Studio</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
            Workspace
          </div>
          {NAV.map((item) => (
            <NavItem key={item.to} item={item} onClick={() => setMobileOpen(false)} />
          ))}
          <div className="px-3 pt-5 pb-2 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
            Account
          </div>
          {SECONDARY.map((item) => (
            <NavItem key={item.to} item={item} onClick={() => setMobileOpen(false)} />
          ))}
        </nav>

        <div className="border-t border-white/5 p-3">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#00F3FF]/30 to-[#FF0055]/20 border border-white/10 flex items-center justify-center overflow-hidden">
              {user?.picture ? (
                <img src={user.picture} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs font-medium">{(user?.name || "?")[0]?.toUpperCase()}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm truncate">{user?.name}</div>
              <div className="text-xs text-zinc-500 truncate">{user?.email}</div>
            </div>
            <button
              data-testid="logout-button"
              onClick={handleLogout}
              className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
              title="Log out"
            >
              <SignOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 z-20"
          onClick={() => setMobileOpen(false)}
        />
      )}
    </>
  );
}

function NavItem({ item, onClick }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      data-testid={item.testId}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-all",
          "text-zinc-400 hover:text-white hover:bg-white/5",
          isActive && "bg-white/5 text-white border border-white/5",
        )
      }
    >
      <Icon size={18} weight="duotone" />
      <span>{item.label}</span>
    </NavLink>
  );
}
