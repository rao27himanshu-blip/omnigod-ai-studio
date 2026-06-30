"""Backend integration tests for OmniGod AI Studio.

Covers auth (register / login / me / logout), profile + API key persistence,
conversations CRUD, stats overview, and AI run failure (no provider keys).
"""

import os
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://ai-dashboard-pro-15.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

SMOKE_EMAIL = "smoke@example.com"
SMOKE_PASSWORD = "secret123"

# Real Google-OAuth user with REAL working OpenRouter + Groq keys (do NOT overwrite)
REAL_USER_TOKEN = os.environ.get(
    "REAL_USER_BEARER", "leIsi_PvXLN65KQmgIWIqPKfaBm4D2F1tMINpE1PblM"
)
REAL_USER_EMAIL = "rao27himanshu@gmail.com"


# -------------------- Fixtures --------------------
@pytest.fixture(scope="module")
def smoke_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": SMOKE_EMAIL, "password": SMOKE_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"smoke login failed: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def fresh_user():
    """Register a brand new user for isolated tests."""
    s = requests.Session()
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"  # server lowercases emails
    r = s.post(
        f"{API}/auth/register",
        json={"email": email, "password": "abc123", "name": "Tester"},
        timeout=20,
    )
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    return {"session": s, "email": email, "user": r.json()}


# -------------------- Health --------------------
def test_root_ok():
    r = requests.get(f"{API}/", timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert data.get("status") == "ok"


# -------------------- Auth --------------------
class TestAuth:
    def test_register_creates_user_and_cookie(self, fresh_user):
        sess = fresh_user["session"]
        u = fresh_user["user"]
        assert u["email"] == fresh_user["email"]
        assert u["auth_provider"] == "email"
        assert u["plan"] == "free"
        assert u["has_openrouter_key"] is False
        assert u["has_groq_key"] is False
        # cookie present
        assert sess.cookies.get("session_token"), "session_token cookie not set on register"

    def test_register_duplicate_email_returns_409(self, fresh_user):
        r = requests.post(
            f"{API}/auth/register",
            json={"email": fresh_user["email"], "password": "abc123", "name": "Dup"},
            timeout=20,
        )
        assert r.status_code == 409

    def test_login_smoke_user(self):
        s = requests.Session()
        r = s.post(f"{API}/auth/login", json={"email": SMOKE_EMAIL, "password": SMOKE_PASSWORD}, timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == SMOKE_EMAIL
        assert "user_id" in data
        assert s.cookies.get("session_token")

    def test_login_invalid_credentials(self):
        r = requests.post(f"{API}/auth/login", json={"email": SMOKE_EMAIL, "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_me_returns_current_user_via_cookie(self, smoke_session):
        r = smoke_session.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 200
        assert r.json()["email"] == SMOKE_EMAIL

    def test_me_returns_current_user_via_bearer(self):
        # Login to get cookie, then send same value as Bearer
        s = requests.Session()
        s.post(f"{API}/auth/login", json={"email": SMOKE_EMAIL, "password": SMOKE_PASSWORD}, timeout=20)
        token = s.cookies.get("session_token")
        assert token
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=20)
        assert r.status_code == 200
        assert r.json()["email"] == SMOKE_EMAIL

    def test_me_unauthorized_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_logout_clears_session(self):
        s = requests.Session()
        s.post(f"{API}/auth/login", json={"email": SMOKE_EMAIL, "password": SMOKE_PASSWORD}, timeout=20)
        token = s.cookies.get("session_token")
        r = s.post(f"{API}/auth/logout", timeout=20)
        assert r.status_code == 200
        # subsequent /me with the same bearer must fail
        r2 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=20)
        assert r2.status_code == 401


# -------------------- Profile + API Keys --------------------
class TestProfileAndKeys:
    def test_update_profile_persists(self, fresh_user):
        s = fresh_user["session"]
        r = s.patch(f"{API}/users/me", json={"name": "Updated Name", "picture": "https://x.test/a.png"}, timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["name"] == "Updated Name"
        assert data["picture"] == "https://x.test/a.png"
        # verify via me
        me = s.get(f"{API}/auth/me", timeout=20).json()
        assert me["name"] == "Updated Name"

    def test_update_api_keys_sets_flags(self, fresh_user):
        s = fresh_user["session"]
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={
                "openrouter_api_key": "sk-or-test-xxxxx",
                "groq_api_key": "gsk-test-xxxxx",
                "default_provider": "groq",
                "default_model": "llama-3.3-70b-versatile",
            },
            timeout=20,
        )
        assert r.status_code == 200
        data = r.json()
        assert data["has_openrouter_key"] is True
        assert data["has_groq_key"] is True
        assert data["default_provider"] == "groq"
        assert data["default_model"] == "llama-3.3-70b-versatile"
        # me reflects flags
        me = s.get(f"{API}/auth/me", timeout=20).json()
        assert me["has_openrouter_key"] is True
        assert me["has_groq_key"] is True

    def test_clear_api_keys_with_empty_string(self, fresh_user):
        s = fresh_user["session"]
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={"openrouter_api_key": "", "groq_api_key": ""},
            timeout=20,
        )
        assert r.status_code == 200
        assert r.json()["has_openrouter_key"] is False
        assert r.json()["has_groq_key"] is False


# -------------------- Conversations CRUD --------------------
class TestConversations:
    def test_create_list_get_delete_conversation(self, fresh_user):
        s = fresh_user["session"]
        # Create
        r = s.post(f"{API}/conversations", json={"tool": "chat", "title": "TEST_conv"}, timeout=20)
        assert r.status_code == 200
        conv = r.json()
        assert conv["tool"] == "chat"
        assert conv["title"] == "TEST_conv"
        assert "conversation_id" in conv
        cid = conv["conversation_id"]
        assert "_id" not in conv  # Mongo _id excluded

        # List
        r = s.get(f"{API}/conversations", timeout=20)
        assert r.status_code == 200
        assert any(c["conversation_id"] == cid for c in r.json())

        # Get by id
        r = s.get(f"{API}/conversations/{cid}", timeout=20)
        assert r.status_code == 200
        assert r.json()["conversation_id"] == cid

        # Delete
        r = s.delete(f"{API}/conversations/{cid}", timeout=20)
        assert r.status_code == 200

        # Get returns 404
        r = s.get(f"{API}/conversations/{cid}", timeout=20)
        assert r.status_code == 404

    def test_conversations_are_user_scoped(self, smoke_session, fresh_user):
        # Create conversation as fresh user
        s_fresh = fresh_user["session"]
        cid = s_fresh.post(f"{API}/conversations", json={"tool": "chat", "title": "TEST_scope"}, timeout=20).json()[
            "conversation_id"
        ]
        # Smoke user should NOT see it
        r = smoke_session.get(f"{API}/conversations/{cid}", timeout=20)
        assert r.status_code == 404
        s_fresh.delete(f"{API}/conversations/{cid}", timeout=20)


# -------------------- Stats --------------------
class TestStats:
    def test_stats_overview_shape(self, smoke_session):
        r = smoke_session.get(f"{API}/stats/overview", timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert "total_conversations" in data
        assert "total_messages" in data
        assert "by_tool" in data
        assert "recent" in data
        assert isinstance(data["recent"], list)


# -------------------- AI Run (expected failure with empty keys) --------------------
class TestAIRun:
    def test_ai_run_short_circuits_400_when_no_keys(self, fresh_user):
        """BUG FIX VERIFICATION: with no keys, run_ai short-circuits BEFORE httpx
        and returns a clean structured JSON 400 (NOT Cloudflare HTML 502)."""
        s = fresh_user["session"]
        # Ensure no personal keys
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "", "groq_api_key": ""}, timeout=20)
        r = s.post(
            f"{API}/ai/run",
            json={"tool": "chat", "messages": [{"role": "user", "content": "Hello"}]},
            timeout=30,
        )
        assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text[:300]}"
        # Must be JSON (not Cloudflare HTML)
        body = r.json()
        assert "detail" in body
        assert body["detail"].startswith("No AI provider configured"), body["detail"]
        # Must NOT contain HTML
        assert "<html" not in r.text.lower()

    def test_ai_run_short_circuit_for_all_tools(self, fresh_user):
        """All 3 tools must return the same 400 short-circuit when no keys."""
        s = fresh_user["session"]
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "", "groq_api_key": ""}, timeout=20)
        for tool in ("chat", "prompt_improver", "code_generator"):
            r = s.post(
                f"{API}/ai/run",
                json={"tool": tool, "messages": [{"role": "user", "content": "hi"}]},
                timeout=30,
            )
            assert r.status_code == 400, f"{tool}: {r.status_code}"
            assert r.json()["detail"].startswith("No AI provider configured")

    def test_ai_run_returns_400_with_invalid_keys(self, fresh_user):
        """With INVALID keys, fallback runs and returns 400 with 'All AI providers failed'.
        Last error must reference Groq (the second/fallback provider attempted)."""
        s = fresh_user["session"]
        s.patch(
            f"{API}/users/me/api-keys",
            json={"openrouter_api_key": "sk-invalid-or-test", "groq_api_key": "gsk-invalid-test"},
            timeout=20,
        )
        r = s.post(
            f"{API}/ai/run",
            json={"tool": "chat", "messages": [{"role": "user", "content": "Hello"}]},
            timeout=90,
        )
        # Cleanup
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "", "groq_api_key": ""}, timeout=20)
        assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text[:300]}"
        body = r.json()
        detail = body.get("detail", "")
        assert "All AI providers failed" in detail
        assert "Last error" in detail
        # Fallback path: groq attempted last
        assert "Groq" in detail or "groq" in detail.lower()

    def test_ai_run_empty_messages_400(self, smoke_session):
        r = smoke_session.post(
            f"{API}/ai/run", json={"tool": "chat", "messages": []}, timeout=20
        )
        assert r.status_code == 400

    def test_ai_run_unauthenticated(self):
        r = requests.post(
            f"{API}/ai/run",
            json={"tool": "chat", "messages": [{"role": "user", "content": "hi"}]},
            timeout=20,
        )
        assert r.status_code == 401


# -------------------- /api/ai/health (new) --------------------
class TestAIHealth:
    def test_health_not_ready_with_no_keys(self, fresh_user):
        s = fresh_user["session"]
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "", "groq_api_key": ""}, timeout=20)
        r = s.get(f"{API}/ai/health", timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["ready"] is False
        assert data["openrouter"]["configured"] is False
        assert data["openrouter"]["source"] is None
        assert data["groq"]["configured"] is False
        assert data["groq"]["source"] is None

    def test_health_ready_after_user_key_saved(self, fresh_user):
        s = fresh_user["session"]
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "sk-or-test-XYZ123"}, timeout=20)
        r = s.get(f"{API}/ai/health", timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["openrouter"]["configured"] is True
        assert data["openrouter"]["source"] == "user"
        assert data["ready"] is True
        # KEY VALUES MUST NEVER BE RETURNED
        assert "sk-or-test-XYZ123" not in r.text
        # Cleanup
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": ""}, timeout=20)

    def test_health_unauthenticated(self):
        r = requests.get(f"{API}/ai/health", timeout=20)
        assert r.status_code == 401


# -------------------- API key secrecy --------------------
class TestKeySecrecy:
    def test_key_values_never_returned_anywhere(self, fresh_user):
        s = fresh_user["session"]
        secret = "sk-test-XYZ123-DO-NOT-LEAK"
        r = s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": secret}, timeout=20)
        assert r.status_code == 200
        assert secret not in r.text, "PATCH /api-keys leaked the key value!"
        # /auth/me
        me = s.get(f"{API}/auth/me", timeout=20)
        assert secret not in me.text, "/auth/me leaked the key value!"
        # /ai/health
        h = s.get(f"{API}/ai/health", timeout=20)
        assert secret not in h.text, "/ai/health leaked the key value!"
        # Cleanup
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": ""}, timeout=20)


# -------------------- Swap detection (PRIMARY FIX) --------------------
class TestApiKeySwapDetection:
    """Iteration 3: PATCH /api/users/me/api-keys auto-swaps when both fields hold
    each other's keys, and returns 400 with a hint on single-side mismatch."""

    def _fresh(self):
        s = requests.Session()
        email = f"test_{uuid.uuid4().hex[:8]}@example.com"
        r = s.post(
            f"{API}/auth/register",
            json={"email": email, "password": "abc123", "name": "Swap"},
            timeout=20,
        )
        assert r.status_code == 200
        return s

    def test_auto_swap_when_both_sides_swapped(self):
        s = self._fresh()
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={
                "openrouter_api_key": "gsk_DUMMY_FAKE",   # Groq-prefixed in OR field
                "groq_api_key": "sk-or-v1-DUMMY_FAKE",   # OR-prefixed in Groq field
            },
            timeout=20,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert "warnings" in data, "warnings field missing from response"
        assert isinstance(data["warnings"], list) and len(data["warnings"]) >= 1
        joined = " ".join(data["warnings"]).lower()
        assert "swap" in joined, f"unexpected warning text: {data['warnings']}"
        assert data["has_openrouter_key"] is True
        assert data["has_groq_key"] is True
        # /auth/me confirms both flags
        me = s.get(f"{API}/auth/me", timeout=20).json()
        assert me["has_openrouter_key"] is True
        assert me["has_groq_key"] is True
        # Secrecy
        assert "gsk_DUMMY_FAKE" not in r.text and "sk-or-v1-DUMMY_FAKE" not in r.text
        assert "gsk_DUMMY_FAKE" not in me.get("name", "")

    def test_single_side_groq_in_openrouter_returns_400(self):
        s = self._fresh()
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={"openrouter_api_key": "gsk_FAKE"},
            timeout=20,
        )
        assert r.status_code == 400, r.text
        detail = r.json().get("detail", "")
        assert "Groq key" in detail or "gsk_" in detail, detail

    def test_single_side_openrouter_in_groq_returns_400(self):
        s = self._fresh()
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={"groq_api_key": "sk-or-FAKE"},
            timeout=20,
        )
        assert r.status_code == 400, r.text
        detail = r.json().get("detail", "")
        assert "OpenRouter key" in detail or "sk-or-" in detail, detail

    def test_correctly_prefixed_keys_save_without_warnings(self):
        s = self._fresh()
        r = s.patch(
            f"{API}/users/me/api-keys",
            json={"openrouter_api_key": "sk-or-FAKE", "groq_api_key": "gsk_FAKE"},
            timeout=20,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["has_openrouter_key"] is True
        assert data["has_groq_key"] is True
        # No warnings should be present when prefixes are correct
        assert "warnings" not in data or not data["warnings"], f"unexpected warnings: {data.get('warnings')}"


# -------------------- Real-keys AI call tests (Google OAuth user) --------------------
@pytest.fixture(scope="module")
def real_user_headers():
    """Use the long-lived session token for the Google OAuth user
    (rao27himanshu@gmail.com) — has REAL OpenRouter + Groq keys saved."""
    headers = {"Authorization": f"Bearer {REAL_USER_TOKEN}"}
    # Sanity check token is alive
    r = requests.get(f"{API}/auth/me", headers=headers, timeout=20)
    if r.status_code != 200 or r.json().get("email") != REAL_USER_EMAIL:
        pytest.skip(f"Real-user bearer token invalid/expired: {r.status_code} {r.text[:200]}")
    me = r.json()
    if not (me.get("has_openrouter_key") and me.get("has_groq_key")):
        pytest.skip("Real user no longer has both keys saved")
    return headers


class TestRealAIRun:
    """End-to-end smoke tests of /api/ai/run for all 3 tools with REAL keys.
    These make actual network calls to OpenRouter/Groq — allow up to 60s each."""

    def test_chat_returns_non_empty_content(self, real_user_headers):
        r = requests.post(
            f"{API}/ai/run",
            headers=real_user_headers,
            json={
                "tool": "chat",
                "messages": [{"role": "user", "content": "Reply with exactly: Hello"}],
            },
            timeout=90,
        )
        assert r.status_code == 200, f"{r.status_code}: {r.text[:400]}"
        body = r.json()
        assert "content" in body and isinstance(body["content"], str)
        assert len(body["content"].strip()) > 0, "empty content from chat"
        assert "provider" in body and body["provider"] in ("openrouter", "groq")
        assert "model" in body and body["model"]

    def test_prompt_improver_returns_improved_markdown(self, real_user_headers):
        r = requests.post(
            f"{API}/ai/run",
            headers=real_user_headers,
            json={
                "tool": "prompt_improver",
                "messages": [{"role": "user", "content": "write a tweet about cats"}],
            },
            timeout=90,
        )
        assert r.status_code == 200, f"{r.status_code}: {r.text[:400]}"
        content = r.json().get("content", "")
        assert len(content) > 20
        assert "## Improved Prompt" in content, f"Missing '## Improved Prompt' section. content[:400]={content[:400]}"

    def test_code_generator_returns_python_fenced_block(self, real_user_headers):
        r = requests.post(
            f"{API}/ai/run",
            headers=real_user_headers,
            json={
                "tool": "code_generator",
                "language": "Python",
                "messages": [{"role": "user", "content": "Write a function that adds two numbers"}],
            },
            timeout=90,
        )
        assert r.status_code == 200, f"{r.status_code}: {r.text[:400]}"
        content = r.json().get("content", "")
        assert "```python" in content.lower() or "```py" in content.lower(), (
            f"Missing fenced python block. content[:400]={content[:400]}"
        )

    def test_groq_provider_explicit(self, real_user_headers):
        r = requests.post(
            f"{API}/ai/run",
            headers=real_user_headers,
            json={
                "tool": "chat",
                "provider": "groq",
                "messages": [{"role": "user", "content": "Reply with exactly: ok"}],
            },
            timeout=90,
        )
        assert r.status_code == 200, f"{r.status_code}: {r.text[:400]}"
        body = r.json()
        assert body.get("provider") == "groq"
        model = body.get("model", "")
        assert model.startswith("llama-3") or "llama" in model.lower(), f"unexpected model: {model}"
        assert len(body.get("content", "").strip()) > 0


class TestRealUserKeySecrecy:
    def test_real_keys_never_leak_in_me_or_health(self, real_user_headers):
        me = requests.get(f"{API}/auth/me", headers=real_user_headers, timeout=20)
        assert me.status_code == 200
        body = me.text
        # Must NOT contain the literal characters of a real key
        assert "sk-or-v" not in body, "OpenRouter key leaked in /auth/me"
        assert "gsk_G" not in body, "Groq key leaked in /auth/me"
        # health
        h = requests.get(f"{API}/ai/health", headers=real_user_headers, timeout=20)
        assert h.status_code == 200
        hbody = h.text
        assert "sk-or-v" not in hbody, "OpenRouter key leaked in /ai/health"
        assert "gsk_G" not in hbody, "Groq key leaked in /ai/health"
        # ready=true now
        hjson = h.json()
        assert hjson.get("ready") is True
        # source must be 'user' (or env) but not a literal key
        assert hjson["openrouter"]["source"] in ("user", "env")
        assert hjson["groq"]["source"] in ("user", "env")


# -------------------- Models endpoint --------------------
def test_list_models(smoke_session):
    r = smoke_session.get(f"{API}/ai/models", timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert "openrouter" in data and "groq" in data
    assert isinstance(data["openrouter"], list) and len(data["openrouter"]) > 0
    assert isinstance(data["groq"], list) and len(data["groq"]) > 0
