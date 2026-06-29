# OmniGod AI Studio — Product Requirements Document

_Last updated: 2026-06-29_

## Original problem statement
Build a production-ready AI SaaS web application called "OmniGod AI Studio".

A modern, premium AI platform that combines multiple AI tools into one dashboard. The UI should feel like ChatGPT, Claude, Perplexity and Notion combined.

Stack: React + Tailwind + FastAPI + MongoDB. Dark mode by default. Modular architecture, responsive, ready for deployment.

## User choices captured at kickoff
- **Auth**: Email/password + Google (Emergent OAuth)
- **AI providers**: OpenRouter (primary) + Groq (fallback). Keys loaded from env or per-user.
- **Default model strategy**: User-selectable via OpenRouter, sensible default = `openai/gpt-4o-mini`.
- **Design**: Premium minimal (Linear/Vercel) + futuristic neon glassmorphism. Cyan accent #00F3FF on near-black #05050A.
- **Scope v1**: Full MVP (auth, dashboard, AI Chat, Prompt Improver, Code Generator, Settings, Profile, API Keys, responsive).

## Architecture
```
/app
├── backend/                        FastAPI single-file server
│   ├── server.py                   auth + users + ai + conversations + stats
│   └── .env                        MONGO_URL, JWT_SECRET, GROQ_API_KEY, OPENROUTER_API_KEY, *_DEFAULT_MODEL
└── frontend/src
    ├── App.js                      Router (BrowserRouter)
    ├── context/AuthContext.js      Global auth state, /auth/me check
    ├── layouts/AppShell.jsx        Sidebar + Outlet
    ├── components/
    │   ├── Sidebar.jsx             Responsive nav (collapsible on mobile)
    │   ├── ToolWorkspace.jsx       Shared chat-like UI for the 3 tools
    │   ├── MessageBubble.jsx       Copy / Regenerate / Export + markdown
    │   ├── Markdown.jsx            react-markdown + Prism highlighter
    │   ├── ModelPicker.jsx         Provider + model dropdown
    │   └── ProtectedRoute.jsx
    └── pages/                      Landing, Login, Signup, AuthCallback,
                                    Home, Chat, PromptImprover, CodeGenerator,
                                    Tools, ApiKeys, Settings, Profile
```

## v1 — Implemented (2026-06-29)
- Premium dark UI with cyan neon accent, Outfit/Inter/JetBrains Mono fonts, glassmorphism surfaces.
- **Auth**: email/password (bcrypt + JWT session row in MongoDB) + Emergent Google OAuth (`session_id` exchange, cookie + bearer support). Logout properly revokes the token server-side.
- **Dashboard / Home** with usage stats, tool launcher cards, recent activity.
- **AI Chat / Prompt Improver / Code Generator** — share `ToolWorkspace`: history sidebar, model picker, copy / regenerate / export, markdown + syntax-highlighted code blocks, language selector for code tool.
- **Conversations CRUD** scoped per user (`/api/conversations*`).
- **API Keys page**: BYO Groq + OpenRouter keys, masked input, default provider + model.
- **Profile, Settings, Tools gallery** (with 7 coming-soon tool stubs already wired).
- **Provider routing**: OpenRouter → fallback to Groq automatically on error or missing key.
- Responsive sidebar (mobile hamburger), data-testid on every interactive element.

## v1 — Test results
- Backend: 19/19 endpoints verified (after logout-revocation fix).
- Frontend: all routes, auth, sidebar, tools, persistence flows verified by automated agent.
- Known: `/api/ai/run` returns 502 when no API keys are configured — intentional and surfaced via toast + inline error.

## Prioritized backlog
### P1 — User has flagged these for v2
- YouTube Script Generator
- Story Writer
- Blog Writer (SEO-optimised)
- Image Prompt Generator
- Video Generator
- AI Agents (goal-oriented autonomous loops)
- Workflow Automation (compose tools)

### P2 — Nice to have
- Streaming responses (SSE) for chat
- Conversation rename / pin / share link
- Bulk export of conversations
- Aurora / Editorial theme variants
- Team / workspace plans
- Billing & paid tier (Stripe)

## Next action items
1. Wait for user to add real `GROQ_API_KEY` and `OPENROUTER_API_KEY` to `backend/.env` (or paste personal keys in API Keys page).
2. After user validates v1, ship the next AI tool (likely Blog Writer or YouTube Script Generator).
