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
    def test_ai_run_returns_502_when_no_keys(self, fresh_user):
        s = fresh_user["session"]
        # Ensure no personal keys
        s.patch(f"{API}/users/me/api-keys", json={"openrouter_api_key": "", "groq_api_key": ""}, timeout=20)
        r = s.post(
            f"{API}/ai/run",
            json={
                "tool": "chat",
                "messages": [{"role": "user", "content": "Hello"}],
            },
            timeout=30,
        )
        assert r.status_code == 502
        # Body may be FastAPI JSON {"detail":"..."} or CDN HTML on intermittent 502.
        # Verify detail when JSON parses; otherwise accept the status code.
        try:
            detail = r.json().get("detail", "")
            assert "providers failed" in detail.lower() or "All AI providers failed" in detail
        except ValueError:
            pass  # CDN-level 502 HTML, status is enough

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


# -------------------- Models endpoint --------------------
def test_list_models(smoke_session):
    r = smoke_session.get(f"{API}/ai/models", timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert "openrouter" in data and "groq" in data
    assert isinstance(data["openrouter"], list) and len(data["openrouter"]) > 0
    assert isinstance(data["groq"], list) and len(data["groq"]) > 0
