import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function AuthCallback() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const hash = window.location.hash || "";
    const m = hash.match(/session_id=([^&]+)/);
    if (!m) {
      navigate("/login", { replace: true });
      return;
    }
    const sessionId = decodeURIComponent(m[1]);

    api
      .post("/auth/session", { session_id: sessionId })
      .then(({ data }) => {
        setUser(data);
        // Clean URL fragment then go to app
        window.history.replaceState(null, "", window.location.pathname);
        navigate("/app", { replace: true, state: { user: data } });
      })
      .catch(() => navigate("/login", { replace: true }));
  }, [navigate, setUser]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#05050A] text-zinc-400">
      <div className="flex items-center gap-3 text-sm">
        <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" />
        <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.2s" }} />
        <span className="typing-dot w-2 h-2 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.4s" }} />
        <span className="ml-2">Signing you in…</span>
      </div>
    </div>
  );
}
