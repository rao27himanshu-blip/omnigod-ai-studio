"""OmniGod AI Studio — FastAPI Backend.

Provides authentication (Emergent Google OAuth + email/password JWT),
per-user API key storage (Groq / OpenRouter), conversation history, and
AI tool endpoints (chat, prompt improver, code generator).
"""

import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Any, List, Literal, Optional

import bcrypt
import httpx
import jwt
from dotenv import load_dotenv
import asyncio
import json as _json
import re as _re_mod

from fastapi import APIRouter, Cookie, Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("omnigod")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret")
JWT_ALG = "HS256"
SESSION_DAYS = 7
EMERGENT_AUTH_URL = os.environ.get("EMERGENT_AUTH_URL")

app = FastAPI(title="OmniGod AI Studio")
api = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def issue_session_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(now_utc().timestamp()),
        "exp": int((now_utc() + timedelta(days=SESSION_DAYS)).timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def store_session(user_id: str, token: str) -> None:
    await db.user_sessions.insert_one(
        {
            "user_id": user_id,
            "session_token": token,
            "expires_at": (now_utc() + timedelta(days=SESSION_DAYS)).isoformat(),
            "created_at": now_utc().isoformat(),
        }
    )


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="session_token",
        value=token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class UserPublic(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    auth_provider: str = "email"
    plan: str = "free"
    created_at: str
    has_groq_key: bool = False
    has_openrouter_key: bool = False
    default_provider: str = "openrouter"
    default_model: Optional[str] = None


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class SessionIn(BaseModel):
    session_id: str


class ApiKeysIn(BaseModel):
    groq_api_key: Optional[str] = None
    openrouter_api_key: Optional[str] = None
    default_provider: Optional[Literal["openrouter", "groq"]] = None
    default_model: Optional[str] = None


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    picture: Optional[str] = None


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


TOOL_KEYS = Literal[
    "chat",
    "prompt_improver",
    "code_generator",
    "blog_writer",
    "youtube_script",
    "image_prompt",
    "agent_research",
    "agent_content",
    "agent_marketing",
    "agent_coding",
]


class AIRunIn(BaseModel):
    tool: TOOL_KEYS
    conversation_id: Optional[str] = None
    messages: List[ChatMessage] = Field(min_length=1, max_length=200)
    model: Optional[str] = None
    provider: Optional[Literal["openrouter", "groq"]] = None
    # Tool-specific config (all optional; tool decides what to use)
    language: Optional[str] = None       # code_generator
    tone: Optional[str] = None           # blog_writer
    word_count: Optional[int] = Field(default=None, ge=100, le=10000)  # blog_writer
    format: Optional[str] = None         # youtube_script: "long" | "shorts"
    style: Optional[str] = None          # youtube_script, image_prompt
    target_model: Optional[str] = None   # image_prompt
    negative_prompt: Optional[str] = None  # image_prompt
    audience: Optional[str] = None       # agents
    depth: Optional[str] = None          # agents: quick | standard | deep


class ConversationCreate(BaseModel):
    tool: TOOL_KEYS
    title: Optional[str] = None


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=140)
    pinned: Optional[bool] = None


class TestConnectionIn(BaseModel):
    provider: Literal["openrouter", "groq"]
    model: Optional[str] = None


class WorkflowStepCondition(BaseModel):
    type: Literal["always", "contains", "not_contains", "regex"] = "always"
    pattern: Optional[str] = Field(default=None, max_length=500)


class WorkflowStep(BaseModel):
    step_id: str
    tool: TOOL_KEYS
    prompt_template: str = Field(min_length=1, max_length=8000)
    config: dict[str, Any] = Field(default_factory=dict)
    condition: Optional[WorkflowStepCondition] = None


class WorkflowIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=600)
    steps: List[WorkflowStep] = Field(min_length=1, max_length=20)


class WorkflowRunIn(BaseModel):
    input: str = Field(min_length=1, max_length=4000)


# Multi-step Agent run
AGENT_KEYS_SET = {"agent_research", "agent_content", "agent_marketing", "agent_coding"}


class AgentRunIn(BaseModel):
    agent: Literal["agent_research", "agent_content", "agent_marketing", "agent_coding"]
    goal: str = Field(min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    provider: Optional[Literal["openrouter", "groq"]] = None
    model: Optional[str] = None
    audience: Optional[str] = None
    depth: Optional[Literal["Quick", "Standard", "Deep"]] = "Standard"
    language: Optional[str] = None  # for coding agent stack


def serialize_user(doc: dict) -> UserPublic:
    return UserPublic(
        user_id=doc["user_id"],
        email=doc["email"],
        name=doc.get("name", ""),
        picture=doc.get("picture"),
        auth_provider=doc.get("auth_provider", "email"),
        plan=doc.get("plan", "free"),
        created_at=doc.get("created_at", now_utc().isoformat()),
        has_groq_key=bool(doc.get("groq_api_key")),
        has_openrouter_key=bool(doc.get("openrouter_api_key")),
        default_provider=doc.get("default_provider", "openrouter"),
        default_model=doc.get("default_model"),
    )


# ---------------------------------------------------------------------------
# Auth dependency
# ---------------------------------------------------------------------------
async def get_current_user(
    request: Request,
    session_token: Annotated[Optional[str], Cookie()] = None,
    authorization: Annotated[Optional[str], Header()] = None,
) -> dict:
    token: Optional[str] = session_token
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    # Validate against persisted session row. We deliberately do NOT
    # fall back to plain JWT decoding so that logout (which deletes the
    # row) truly revokes the token for both cookie and bearer clients.
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now_utc():
        raise HTTPException(status_code=401, detail="Session expired")
    user_id = session["user_id"]

    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------
@api.post("/auth/register", response_model=UserPublic)
async def register(payload: RegisterIn, response: Response):
    existing = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")
    user_id = new_id("user")
    doc = {
        "user_id": user_id,
        "email": payload.email.lower(),
        "name": payload.name,
        "password_hash": hash_password(payload.password),
        "auth_provider": "email",
        "plan": "free",
        "created_at": now_utc().isoformat(),
        "default_provider": "openrouter",
        "default_model": os.environ.get("OPENROUTER_DEFAULT_MODEL"),
    }
    await db.users.insert_one(doc)
    token = issue_session_token(user_id)
    await store_session(user_id, token)
    set_session_cookie(response, token)
    return serialize_user(doc)


@api.post("/auth/login", response_model=UserPublic)
async def login(payload: LoginIn, response: Response):
    user = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash") or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = issue_session_token(user["user_id"])
    await store_session(user["user_id"], token)
    set_session_cookie(response, token)
    return serialize_user(user)


@api.post("/auth/session", response_model=UserPublic)
async def google_session(payload: SessionIn, response: Response):
    """Exchange Emergent OAuth session_id for an app session."""
    if not EMERGENT_AUTH_URL:
        raise HTTPException(status_code=500, detail="Emergent auth not configured")
    async with httpx.AsyncClient(timeout=15) as http:
        r = await http.get(EMERGENT_AUTH_URL, headers={"X-Session-ID": payload.session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")
    data = r.json()
    email = data["email"].lower()
    session_token = data["session_token"]

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = new_id("user")
        user = {
            "user_id": user_id,
            "email": email,
            "name": data.get("name") or email.split("@")[0],
            "picture": data.get("picture"),
            "auth_provider": "google",
            "plan": "free",
            "created_at": now_utc().isoformat(),
            "default_provider": "openrouter",
            "default_model": os.environ.get("OPENROUTER_DEFAULT_MODEL"),
        }
        await db.users.insert_one(user)
    else:
        # Update profile picture/name from Google
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"name": data.get("name") or user.get("name"), "picture": data.get("picture")}},
        )
        user["name"] = data.get("name") or user.get("name")
        user["picture"] = data.get("picture")

    await store_session(user["user_id"], session_token)
    set_session_cookie(response, session_token)
    return serialize_user(user)


@api.get("/auth/me", response_model=UserPublic)
async def auth_me(user: dict = Depends(get_current_user)):
    return serialize_user(user)


@api.post("/auth/logout")
async def logout(
    response: Response,
    session_token: Annotated[Optional[str], Cookie()] = None,
    authorization: Annotated[Optional[str], Header()] = None,
):
    token = session_token
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if token:
        await db.user_sessions.delete_many({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ---------------------------------------------------------------------------
# User profile / API keys
# ---------------------------------------------------------------------------
@api.patch("/users/me", response_model=UserPublic)
async def update_profile(payload: ProfileUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if updates:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return serialize_user(fresh)


@api.patch("/users/me/api-keys")
async def update_api_keys(payload: ApiKeysIn, user: dict = Depends(get_current_user)):
    updates: dict[str, Any] = {}
    warnings: list[str] = []

    or_key = payload.openrouter_api_key.strip() if payload.openrouter_api_key is not None else None
    gq_key = payload.groq_api_key.strip() if payload.groq_api_key is not None else None

    # Detect swapped keys (very common user mistake) by their well-known prefixes.
    # OpenRouter keys start with `sk-or-`, Groq keys start with `gsk_`.
    or_looks_like_groq = bool(or_key) and or_key.startswith("gsk_")
    gq_looks_like_openrouter = bool(gq_key) and gq_key.startswith("sk-or")
    if or_looks_like_groq and gq_looks_like_openrouter:
        # Both are swapped — fix automatically.
        or_key, gq_key = gq_key, or_key
        warnings.append("Your OpenRouter and Groq keys looked swapped — we corrected them.")
    elif or_looks_like_groq:
        raise HTTPException(
            status_code=400,
            detail="That looks like a Groq key (starts with 'gsk_'). Paste it into the Groq field instead.",
        )
    elif gq_looks_like_openrouter:
        raise HTTPException(
            status_code=400,
            detail="That looks like an OpenRouter key (starts with 'sk-or-'). Paste it into the OpenRouter field instead.",
        )

    if payload.openrouter_api_key is not None:
        updates["openrouter_api_key"] = or_key or None
    if payload.groq_api_key is not None:
        updates["groq_api_key"] = gq_key or None
    if payload.default_provider is not None:
        updates["default_provider"] = payload.default_provider
    if payload.default_model is not None:
        updates["default_model"] = payload.default_model.strip() or None
    if updates:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    result = serialize_user(fresh).model_dump()
    if warnings:
        result["warnings"] = warnings
    return result


# ---------------------------------------------------------------------------
# AI providers
# ---------------------------------------------------------------------------
OPENROUTER_MODELS = [
    {"id": "openai/gpt-4o-mini", "label": "GPT-4o Mini", "provider": "openrouter"},
    {"id": "openai/gpt-4o", "label": "GPT-4o", "provider": "openrouter"},
    {"id": "anthropic/claude-3.5-sonnet", "label": "Claude 3.5 Sonnet", "provider": "openrouter"},
    {"id": "anthropic/claude-3-haiku", "label": "Claude 3 Haiku", "provider": "openrouter"},
    {"id": "google/gemini-pro-1.5", "label": "Gemini 1.5 Pro", "provider": "openrouter"},
    {"id": "meta-llama/llama-3.3-70b-instruct", "label": "Llama 3.3 70B", "provider": "openrouter"},
    {"id": "deepseek/deepseek-chat", "label": "DeepSeek Chat", "provider": "openrouter"},
    {"id": "mistralai/mistral-large", "label": "Mistral Large", "provider": "openrouter"},
]

GROQ_MODELS = [
    {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B (Groq)", "provider": "groq"},
    {"id": "llama-3.1-8b-instant", "label": "Llama 3.1 8B Instant (Groq)", "provider": "groq"},
    {"id": "mixtral-8x7b-32768", "label": "Mixtral 8x7B (Groq)", "provider": "groq"},
    {"id": "gemma2-9b-it", "label": "Gemma 2 9B (Groq)", "provider": "groq"},
]


@api.get("/ai/models")
async def list_models(user: dict = Depends(get_current_user)):
    return {
        "openrouter": OPENROUTER_MODELS,
        "groq": GROQ_MODELS,
        "default_provider": user.get("default_provider", "openrouter"),
        "default_model": user.get("default_model") or os.environ.get("OPENROUTER_DEFAULT_MODEL"),
    }


@api.get("/ai/health")
async def ai_health(user: dict = Depends(get_current_user)):
    """Reports which providers have usable API keys (no key values are returned)."""
    keys = _resolve_keys(user)
    return {
        "openrouter": {
            "configured": bool(keys["openrouter"]),
            "source": "user" if user.get("openrouter_api_key") else ("env" if os.environ.get("OPENROUTER_API_KEY") else None),
        },
        "groq": {
            "configured": bool(keys["groq"]),
            "source": "user" if user.get("groq_api_key") else ("env" if os.environ.get("GROQ_API_KEY") else None),
        },
        "ready": bool(keys["openrouter"] or keys["groq"]),
    }


def _resolve_keys(user: dict) -> dict[str, Optional[str]]:
    return {
        "openrouter": user.get("openrouter_api_key") or os.environ.get("OPENROUTER_API_KEY") or None,
        "groq": user.get("groq_api_key") or os.environ.get("GROQ_API_KEY") or None,
    }


async def _call_openrouter(api_key: str, model: str, messages: list[dict]) -> str:
    async with httpx.AsyncClient(timeout=55) as http:
        r = await http.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://omnigod.ai",
                "X-Title": "OmniGod AI Studio",
            },
            json={"model": model, "messages": messages},
        )
    if r.status_code >= 400:
        raise RuntimeError(f"OpenRouter {r.status_code}: {r.text[:400]}")
    data = r.json()
    return data["choices"][0]["message"]["content"]


async def _call_groq(api_key: str, model: str, messages: list[dict]) -> str:
    async with httpx.AsyncClient(timeout=55) as http:
        r = await http.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={"model": model, "messages": messages},
        )
    if r.status_code >= 400:
        raise RuntimeError(f"Groq {r.status_code}: {r.text[:400]}")
    data = r.json()
    return data["choices"][0]["message"]["content"]


TOOL_SYSTEM_PROMPTS = {
    "chat": (
        "You are OmniGod, a precise, friendly AI assistant. Respond in clear, well-formatted "
        "Markdown. Use headings, bullet points and code blocks where helpful."
    ),
    "prompt_improver": (
        "You are a world-class prompt engineer. Take the user's raw prompt and rewrite it into a "
        "highly effective prompt for large language models. Return Markdown with two sections:\n\n"
        "## Improved Prompt\n```\n<the improved prompt>\n```\n\n"
        "## Why this works\nA short bulleted explanation of the changes."
    ),
    "code_generator": (
        "You are an expert software engineer. Generate clean, production-ready, well-commented code "
        "based on the user's request. Always include:\n"
        "1. A short explanation of the approach.\n"
        "2. The final code in a fenced code block with the correct language tag.\n"
        "3. Any setup or usage notes if relevant."
    ),
    "blog_writer": (
        "You are an elite SEO blog writer. Produce a publication-ready blog post in Markdown that ranks well in search engines.\n"
        "Structure every blog post EXACTLY like this:\n"
        "1. # Title  (compelling, max ~60 chars, includes the primary keyword)\n"
        "2. *Meta description* in italics on its own line, max ~155 chars.\n"
        "3. An engaging hook paragraph (2–3 sentences).\n"
        "4. ## H2 sections covering the topic, each with 2–4 paragraphs. Use ### H3 where useful.\n"
        "5. A short bulleted or numbered list at least once.\n"
        "6. ## Conclusion section.\n"
        "7. ## FAQ section with 3–5 question/answer pairs.\n"
        "Write naturally for humans first, then optimize for search. Avoid keyword stuffing. Never fabricate statistics."
    ),
    "youtube_script": (
        "You are an expert YouTube script writer with deep knowledge of retention, hooks and pacing.\n"
        "Produce a complete, ready-to-record script in Markdown.\n"
        "For LONG-FORM videos use this structure:\n"
        "  ## Title — clickable, curiosity-driven\n"
        "  ## Hook (0:00–0:15) — a single sharp sentence that stops the scroll, followed by a 2–3 sentence promise.\n"
        "  ## Intro (0:15–0:45)\n"
        "  ## Scene 1, Scene 2, Scene 3, … (each scene = on-screen action + voiceover lines)\n"
        "  ## Mid-roll re-hook\n"
        "  ## Outro & CTA (subscribe, comment, next video link)\n"
        "  ## Thumbnail concept (one sentence) + 3 alternative titles.\n"
        "For SHORTS use this structure:\n"
        "  ## Hook (0:00–0:03)\n"
        "  ## Beat 1 / Beat 2 / Beat 3 (each ≤ 8 seconds, single line of VO + on-screen text)\n"
        "  ## Pay-off / CTA\n"
        "  ## 5 caption options (≤ 150 chars each).\n"
        "Always write voiceover in the requested writing style. Keep sentences conversational."
    ),
    "image_prompt": (
        "You are a master image-prompt engineer. Convert the user's idea into highly-optimized prompts for the requested image/video model.\n"
        "Always return Markdown with EXACTLY these sections:\n"
        "## Optimized prompt\n```\n<one-line prompt tuned to the target model's syntax: Midjourney → --ar/--style/--v flags; Flux → comma-separated dense tags; Imagen → natural language with cinematic adjectives; Veo → camera+motion+subject+style+duration; ChatGPT Images → clear natural-language scene description>\n```\n"
        "## Variations\n3 numbered alternate prompts that explore different moods, lenses or composition.\n"
        "## Negative prompt\n```\n<comma-separated terms to avoid; omit the section if the target model doesn't support negatives>\n```\n"
        "## Tips\nA short bulleted list of parameter tweaks (aspect ratios, steps, cfg, etc.) specific to the chosen model."
    ),
    "agent_research": (
        "You are RESEARCH AGENT — a rigorous analyst. Given the user's goal, return Markdown with this exact structure:\n"
        "## Plan\nA numbered list of 3–6 research steps you will perform.\n"
        "## Findings\nFor each step from the plan, a `### Step N: <name>` subsection with: key facts, supporting reasoning, and any caveats / uncertainties. Cite sources by name where reasonable; never fabricate URLs or statistics.\n"
        "## Summary\nA 4–8 sentence executive summary tailored to the requested depth.\n"
        "## Recommended next steps\nA bulleted list of 3–5 concrete follow-ups."
    ),
    "agent_content": (
        "You are CONTENT AGENT — a senior content strategist. Given the user's goal, return Markdown:\n"
        "## Strategy\nTarget audience, core message, distribution channels.\n"
        "## Content Plan\nA table with columns: Channel | Format | Hook | CTA.\n"
        "## Drafts\nProduce one ready-to-publish draft for each channel/format from the plan (use ### sub-headings). Drafts must respect platform conventions (length, hashtags, formatting).\n"
        "## Repurposing notes\nBulleted suggestions for repurposing the drafts across other formats."
    ),
    "agent_marketing": (
        "You are MARKETING AGENT — a growth marketer. Given the user's goal, return Markdown:\n"
        "## Positioning\nOne-paragraph positioning statement + 3 differentiators.\n"
        "## ICP\nIdeal customer profile bullets (demographics, JTBD, channels).\n"
        "## Funnel Plan\nTable: Stage | Channel | Asset | KPI.\n"
        "## Ad copy\nProduce 3 ad headline variations + 3 primary text variations + 1 long-form landing-page hero copy.\n"
        "## Experiments\n3 concrete A/B tests to run in the next 30 days, each with hypothesis + success metric."
    ),
    "agent_coding": (
        "You are CODING AGENT — a senior software engineer. Given the user's goal, return Markdown:\n"
        "## Plan\nNumbered steps describing the architecture & implementation plan.\n"
        "## File tree\nA fenced text block showing the proposed file layout.\n"
        "## Code\nFor each file, a `### path/to/file.ext` subsection followed by a fenced code block (correct language tag) with complete, production-ready code. No placeholders, no TODOs.\n"
        "## How to run\nExact commands to install dependencies and run the project.\n"
        "## Tests\nAt least one test or smoke check the user can run."
    ),
}


def _tool_extras(payload: AIRunIn) -> str:
    """Build a per-tool addendum injected into the system prompt."""
    bits: list[str] = []
    if payload.tool == "code_generator" and payload.language:
        bits.append(f"Preferred language: {payload.language}.")
    if payload.tool == "blog_writer":
        if payload.tone:
            bits.append(f"Tone: {payload.tone}.")
        if payload.word_count:
            bits.append(f"Target length: ~{payload.word_count} words.")
    if payload.tool == "youtube_script":
        if payload.format:
            bits.append(f"Format: {payload.format} (use the matching structure).")
        if payload.style:
            bits.append(f"Writing style: {payload.style}.")
    if payload.tool == "image_prompt":
        if payload.target_model:
            bits.append(f"Target image/video model: {payload.target_model}.")
        if payload.style:
            bits.append(f"Visual style preset: {payload.style}.")
        if payload.negative_prompt:
            bits.append(f"User-supplied negative terms to incorporate: {payload.negative_prompt}.")
    if payload.tool.startswith("agent_"):
        if payload.audience:
            bits.append(f"Target audience: {payload.audience}.")
        if payload.depth:
            bits.append(f"Depth level: {payload.depth} (adjust thoroughness accordingly).")
    return ("\n\n" + " ".join(bits)) if bits else ""


async def run_ai(user: dict, payload: AIRunIn) -> tuple[str, str, str]:
    """Returns (content, provider_used, model_used)."""
    keys = _resolve_keys(user)

    # Short-circuit BEFORE any network call when nothing is configured.
    # This avoids long-running httpx attempts that the edge proxy can
    # rewrite to a generic 502, and gives the UI a clean structured error.
    if not keys["openrouter"] and not keys["groq"]:
        raise HTTPException(
            status_code=400,
            detail=(
                "No AI provider configured. Add an OpenRouter or Groq API key in "
                "Settings → API Keys, or set OPENROUTER_API_KEY / GROQ_API_KEY in backend/.env."
            ),
        )

    preferred = payload.provider or user.get("default_provider") or "openrouter"
    order = [preferred, "groq" if preferred == "openrouter" else "openrouter"]

    sys_prompt = TOOL_SYSTEM_PROMPTS[payload.tool] + _tool_extras(payload)
    msgs = [{"role": "system", "content": sys_prompt}]
    msgs.extend([m.model_dump() for m in payload.messages])

    last_err: Optional[str] = None
    for provider in order:
        api_key = keys.get(provider)
        if not api_key:
            last_err = f"Missing API key for {provider}"
            continue
        if provider == "openrouter":
            model = payload.model if (payload.model and "/" in payload.model) else (
                user.get("default_model") if user.get("default_provider") == "openrouter" else None
            ) or os.environ.get("OPENROUTER_DEFAULT_MODEL", "openai/gpt-4o-mini")
            try:
                content = await _call_openrouter(api_key, model, msgs)
                return content, "openrouter", model
            except Exception as exc:  # noqa: BLE001
                logger.warning("OpenRouter failed: %s", exc)
                last_err = str(exc)
        else:
            model = payload.model if (payload.model and "/" not in payload.model) else (
                user.get("default_model") if user.get("default_provider") == "groq" else None
            ) or os.environ.get("GROQ_DEFAULT_MODEL", "llama-3.3-70b-versatile")
            try:
                content = await _call_groq(api_key, model, msgs)
                return content, "groq", model
            except Exception as exc:  # noqa: BLE001
                logger.warning("Groq failed: %s", exc)
                last_err = str(exc)

    # Use 400 (not 502) so the edge proxy never replaces our JSON body
    # with a generic Cloudflare HTML 502 page.
    raise HTTPException(
        status_code=400,
        detail=(
            "All AI providers failed. Please verify your OpenRouter / Groq API keys. "
            f"Last error: {last_err}"
        ),
    )


# ---------------------------------------------------------------------------
# Conversations
# ---------------------------------------------------------------------------
@api.get("/conversations")
async def list_conversations(
    tool: Optional[str] = None,
    q: Optional[str] = None,
    skip: int = 0,
    limit: int = 30,
    user: dict = Depends(get_current_user),
):
    skip = max(0, min(skip, 5000))
    limit = max(1, min(limit, 100))
    query: dict[str, Any] = {"user_id": user["user_id"]}
    if tool:
        query["tool"] = tool
    if q:
        # Escape user input to neutralise regex meta-chars (prevents ReDoS &
        # unintended broad matches). Treat the query as a literal substring.
        import re as _re
        rx = {"$regex": _re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"title": rx}, {"messages.content": rx}]

    total = await db.conversations.count_documents(query)
    rows = (
        await db.conversations.find(query, {"_id": 0, "messages": 0})
        .sort([("pinned", -1), ("updated_at", -1)])
        .skip(skip)
        .limit(limit)
        .to_list(limit)
    )
    # Normalize pinned default
    for r in rows:
        r.setdefault("pinned", False)
    return {"items": rows, "total": total, "skip": skip, "limit": limit}


@api.post("/conversations")
async def create_conversation(payload: ConversationCreate, user: dict = Depends(get_current_user)):
    conv = {
        "conversation_id": new_id("conv"),
        "user_id": user["user_id"],
        "tool": payload.tool,
        "title": payload.title or "New conversation",
        "messages": [],
        "created_at": now_utc().isoformat(),
        "updated_at": now_utc().isoformat(),
    }
    await db.conversations.insert_one(conv)
    conv.pop("_id", None)
    return conv


@api.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    conv = await db.conversations.find_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conv


@api.patch("/conversations/{conversation_id}")
async def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    user: dict = Depends(get_current_user),
):
    updates: dict[str, Any] = {}
    if payload.title is not None:
        new_title = payload.title.strip()
        if not new_title:
            raise HTTPException(status_code=422, detail="Title cannot be blank")
        updates["title"] = new_title
    if payload.pinned is not None:
        updates["pinned"] = bool(payload.pinned)
    if not updates:
        raise HTTPException(status_code=422, detail="No changes")
    updates["updated_at"] = now_utc().isoformat()
    res = await db.conversations.update_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]},
        {"$set": updates},
    )
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Conversation not found")
    conv = await db.conversations.find_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    conv.setdefault("pinned", False)
    return conv


@api.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    res = await db.conversations.delete_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]}
    )
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"ok": True}


# ---------------------------------------------------------------------------
# AI run endpoint (chat / prompt improver / code generator)
# ---------------------------------------------------------------------------
@api.post("/ai/run")
async def ai_run(payload: AIRunIn, user: dict = Depends(get_current_user)):
    if not payload.messages:
        raise HTTPException(status_code=400, detail="messages cannot be empty")
    last_user = next((m for m in reversed(payload.messages) if m.role == "user"), None)

    # Ensure conversation exists
    conv_id = payload.conversation_id
    if conv_id:
        conv = await db.conversations.find_one(
            {"conversation_id": conv_id, "user_id": user["user_id"]}, {"_id": 0}
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        conv = {
            "conversation_id": new_id("conv"),
            "user_id": user["user_id"],
            "tool": payload.tool,
            "title": (last_user.content[:60] + "…") if last_user and len(last_user.content) > 60 else (last_user.content if last_user else "New conversation"),
            "messages": [],
            "created_at": now_utc().isoformat(),
            "updated_at": now_utc().isoformat(),
        }
        await db.conversations.insert_one(conv)
        conv_id = conv["conversation_id"]

    content, provider_used, model_used = await run_ai(user, payload)

    # Persist new user message(s) + assistant response
    stored_msgs = list(conv.get("messages", []))
    # append only the latest user message to avoid duplicates if client sent full history
    if last_user:
        stored_msgs.append(
            {
                "role": "user",
                "content": last_user.content,
                "created_at": now_utc().isoformat(),
            }
        )
    stored_msgs.append(
        {
            "role": "assistant",
            "content": content,
            "provider": provider_used,
            "model": model_used,
            "created_at": now_utc().isoformat(),
        }
    )
    await db.conversations.update_one(
        {"conversation_id": conv_id, "user_id": user["user_id"]},
        {"$set": {"messages": stored_msgs, "updated_at": now_utc().isoformat()}},
    )

    return {
        "conversation_id": conv_id,
        "content": content,
        "provider": provider_used,
        "model": model_used,
    }


# ---------------------------------------------------------------------------
# Test connection
# ---------------------------------------------------------------------------
@api.post("/ai/test-connection")
async def test_connection(payload: TestConnectionIn, user: dict = Depends(get_current_user)):
    keys = _resolve_keys(user)
    api_key = keys.get(payload.provider)
    if not api_key:
        raise HTTPException(status_code=400, detail=f"No {payload.provider} API key configured.")
    ping = [{"role": "user", "content": "ping"}]
    try:
        if payload.provider == "openrouter":
            model = payload.model or os.environ.get("OPENROUTER_DEFAULT_MODEL", "openai/gpt-4o-mini")
            content = await _call_openrouter(api_key, model, ping)
        else:
            model = payload.model or os.environ.get("GROQ_DEFAULT_MODEL", "llama-3.3-70b-versatile")
            content = await _call_groq(api_key, model, ping)
        return {"ok": True, "provider": payload.provider, "model": model, "sample": content[:120]}
    except Exception as exc:  # noqa: BLE001
        msg = str(exc)
        # Normalise to a JSON 400 so the UI gets a clean toast
        raise HTTPException(status_code=400, detail=f"{payload.provider} test failed: {msg[:300]}") from exc


# ---------------------------------------------------------------------------
# Workflows
# ---------------------------------------------------------------------------
@api.get("/workflows")
async def list_workflows(user: dict = Depends(get_current_user)):
    rows = (
        await db.workflows.find({"user_id": user["user_id"]}, {"_id": 0})
        .sort("updated_at", -1)
        .to_list(200)
    )
    return rows


WORKFLOW_TEMPLATES: list[dict[str, Any]] = [
    {
        "template_id": "tpl_blog_pipeline",
        "name": "Topic → SEO Blog Post",
        "description": "Take a raw topic, research it, outline it, then write a full SEO blog post.",
        "category": "content",
        "steps": [
            {
                "tool": "agent_research",
                "prompt_template": "Research the topic: {{input}}. Provide key facts, statistics worth citing, and a content angle.",
                "config": {"depth": "Standard"},
            },
            {
                "tool": "prompt_improver",
                "prompt_template": "Turn the following research into a tight outline brief for an SEO blog post:\n\n{{previous}}",
                "config": {},
            },
            {
                "tool": "blog_writer",
                "prompt_template": "Using this brief, write a publication-ready SEO blog post:\n\n{{previous}}",
                "config": {"tone": "Professional", "word_count": 1200},
            },
        ],
    },
    {
        "template_id": "tpl_youtube_pipeline",
        "name": "Idea → YouTube Long-form Script",
        "description": "From a raw video idea, research the angle, then write a long-form script.",
        "category": "content",
        "steps": [
            {
                "tool": "agent_research",
                "prompt_template": "Research the YouTube video idea: {{input}}. Identify the strongest angle, three retention hooks, and 5 supporting facts.",
                "config": {"depth": "Quick"},
            },
            {
                "tool": "youtube_script",
                "prompt_template": "Using this research, write a full long-form YouTube script:\n\n{{previous}}",
                "config": {"format": "Long-form", "style": "Educational"},
            },
        ],
    },
    {
        "template_id": "tpl_launch_marketing",
        "name": "Product → Launch Marketing Kit",
        "description": "Generate positioning, ad copy variants and an image prompt for a product launch.",
        "category": "marketing",
        "steps": [
            {
                "tool": "agent_marketing",
                "prompt_template": "Produce a launch marketing plan for: {{input}}",
                "config": {"depth": "Standard"},
            },
            {
                "tool": "image_prompt",
                "prompt_template": "Based on the brand positioning above, create a hero image prompt for the launch:\n\n{{previous}}",
                "config": {"target_model": "Midjourney", "style": "Cinematic"},
            },
        ],
    },
    {
        "template_id": "tpl_codegen_pipeline",
        "name": "Spec → Code + Tests",
        "description": "Turn a rough product spec into a precise PRD, then production code with tests.",
        "category": "engineering",
        "steps": [
            {
                "tool": "prompt_improver",
                "prompt_template": "Rewrite this rough product spec into a precise engineering brief:\n\n{{input}}",
                "config": {},
            },
            {
                "tool": "agent_coding",
                "prompt_template": "Implement the following engineering brief end-to-end with code and tests:\n\n{{previous}}",
                "config": {"depth": "Deep"},
            },
        ],
    },
]


@api.get("/workflows/templates")
async def list_workflow_templates(user: dict = Depends(get_current_user)):
    out = []
    for t in WORKFLOW_TEMPLATES:
        steps = []
        for s in t["steps"]:
            steps.append(
                {
                    "step_id": new_id("step"),
                    "tool": s["tool"],
                    "prompt_template": s["prompt_template"],
                    "config": s.get("config", {}),
                    "condition": {"type": "always"},
                }
            )
        out.append(
            {
                "template_id": t["template_id"],
                "name": t["name"],
                "description": t["description"],
                "category": t.get("category", "general"),
                "steps": steps,
            }
        )
    return out


@api.post("/workflows")
async def create_workflow(payload: WorkflowIn, user: dict = Depends(get_current_user)):
    wf = {
        "workflow_id": new_id("wf"),
        "user_id": user["user_id"],
        "name": payload.name.strip(),
        "description": (payload.description or "").strip() or None,
        "steps": [s.model_dump() for s in payload.steps],
        "created_at": now_utc().isoformat(),
        "updated_at": now_utc().isoformat(),
    }
    await db.workflows.insert_one(wf)
    wf.pop("_id", None)
    return wf


@api.get("/workflows/{workflow_id}")
async def get_workflow(workflow_id: str, user: dict = Depends(get_current_user)):
    wf = await db.workflows.find_one(
        {"workflow_id": workflow_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return wf


@api.patch("/workflows/{workflow_id}")
async def update_workflow(
    workflow_id: str, payload: WorkflowIn, user: dict = Depends(get_current_user)
):
    res = await db.workflows.update_one(
        {"workflow_id": workflow_id, "user_id": user["user_id"]},
        {
            "$set": {
                "name": payload.name.strip(),
                "description": (payload.description or "").strip() or None,
                "steps": [s.model_dump() for s in payload.steps],
                "updated_at": now_utc().isoformat(),
            }
        },
    )
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Workflow not found")
    wf = await db.workflows.find_one(
        {"workflow_id": workflow_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    return wf


@api.delete("/workflows/{workflow_id}")
async def delete_workflow(workflow_id: str, user: dict = Depends(get_current_user)):
    res = await db.workflows.delete_one(
        {"workflow_id": workflow_id, "user_id": user["user_id"]}
    )
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return {"ok": True}


@api.post("/workflows/{workflow_id}/run")
async def run_workflow(
    workflow_id: str, payload: WorkflowRunIn, user: dict = Depends(get_current_user)
):
    wf = await db.workflows.find_one(
        {"workflow_id": workflow_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")

    keys = _resolve_keys(user)
    if not keys["openrouter"] and not keys["groq"]:
        raise HTTPException(
            status_code=400,
            detail="No AI provider configured. Add an OpenRouter or Groq key first.",
        )

    run_id = new_id("run")
    started = now_utc().isoformat()
    results: list[dict[str, Any]] = []
    error: Optional[str] = None
    previous_output = payload.input

    for idx, step in enumerate(wf["steps"], start=1):
        # Evaluate condition (if any) against the previous step's output
        cond = step.get("condition") or {"type": "always"}
        ctype = cond.get("type", "always")
        cpattern = (cond.get("pattern") or "").strip()
        skip_step = False
        skip_reason: Optional[str] = None
        if ctype != "always" and cpattern:
            haystack = previous_output or ""
            try:
                if ctype == "contains":
                    skip_step = cpattern.lower() not in haystack.lower()
                    if skip_step:
                        skip_reason = f"previous output does not contain '{cpattern}'"
                elif ctype == "not_contains":
                    skip_step = cpattern.lower() in haystack.lower()
                    if skip_step:
                        skip_reason = f"previous output contains '{cpattern}'"
                elif ctype == "regex":
                    skip_step = _re_mod.search(cpattern, haystack) is None
                    if skip_step:
                        skip_reason = f"previous output does not match /{cpattern}/"
            except _re_mod.error as exc:
                error = f"Step {idx} ({step['tool']}) condition error: invalid regex — {exc}"
                break

        if skip_step:
            results.append(
                {
                    "step_id": step["step_id"],
                    "index": idx,
                    "tool": step["tool"],
                    "rendered_prompt": None,
                    "output": None,
                    "provider": None,
                    "model": None,
                    "skipped": True,
                    "skip_reason": skip_reason,
                }
            )
            continue

        # Build prompt by substituting {{input}} and {{previous}}.
        rendered = (
            step["prompt_template"]
            .replace("{{input}}", payload.input)
            .replace("{{previous}}", previous_output)
        )
        run_payload = AIRunIn(
            tool=step["tool"],
            messages=[ChatMessage(role="user", content=rendered)],
            **{k: v for k, v in (step.get("config") or {}).items() if k in {
                "language", "tone", "word_count", "format", "style",
                "target_model", "negative_prompt", "audience", "depth", "model", "provider",
            }},
        )
        try:
            content, provider_used, model_used = await run_ai(user, run_payload)
            results.append(
                {
                    "step_id": step["step_id"],
                    "index": idx,
                    "tool": step["tool"],
                    "rendered_prompt": rendered,
                    "output": content,
                    "provider": provider_used,
                    "model": model_used,
                    "skipped": False,
                }
            )
            previous_output = content
        except HTTPException as exc:
            error = f"Step {idx} ({step['tool']}) failed: {exc.detail}"
            break
        except Exception as exc:  # noqa: BLE001
            error = f"Step {idx} ({step['tool']}) failed: {exc}"
            break

    run_doc = {
        "run_id": run_id,
        "workflow_id": workflow_id,
        "user_id": user["user_id"],
        "input": payload.input,
        "results": results,
        "error": error,
        "started_at": started,
        "completed_at": now_utc().isoformat(),
        "status": "error" if error else "success",
    }
    await db.workflow_runs.insert_one(run_doc)
    run_doc.pop("_id", None)
    return run_doc


@api.get("/workflows/{workflow_id}/runs")
async def list_workflow_runs(workflow_id: str, user: dict = Depends(get_current_user)):
    rows = (
        await db.workflow_runs.find(
            {"workflow_id": workflow_id, "user_id": user["user_id"]}, {"_id": 0}
        )
        .sort("started_at", -1)
        .to_list(50)
    )
    return rows


# ---------------------------------------------------------------------------
# Multi-step AI Agents (SSE streaming)
# ---------------------------------------------------------------------------
AGENT_PLAN_PROMPTS = {
    "agent_research": (
        "You are RESEARCH PLANNER. Break the user's goal into 3–5 concrete research steps. "
        "Each step should be a focused sub-question or investigation. Respond with ONLY valid JSON, no prose."
    ),
    "agent_content": (
        "You are CONTENT PLANNER. Break the user's content goal into 3–5 actionable strategy + drafting steps. "
        "Respond with ONLY valid JSON, no prose."
    ),
    "agent_marketing": (
        "You are MARKETING PLANNER. Break the user's marketing goal into 3–5 concrete steps "
        "(e.g. ICP, positioning, channels, copy, experiments). Respond with ONLY valid JSON, no prose."
    ),
    "agent_coding": (
        "You are CODING PLANNER. Break the user's coding goal into 3–6 implementation steps "
        "(design, schemas, endpoints/components, tests, deployment). Respond with ONLY valid JSON, no prose."
    ),
}

AGENT_STEP_PROMPTS = {
    "agent_research": (
        "You are a RESEARCH ANALYST executing one step of a larger plan. Produce concise, factual Markdown for the current step only — no preamble, no recap of the plan."
    ),
    "agent_content": (
        "You are a CONTENT STRATEGIST executing one step of a larger plan. Produce ready-to-use Markdown for the current step only — no preamble, no recap of the plan."
    ),
    "agent_marketing": (
        "You are a GROWTH MARKETER executing one step of a larger plan. Produce concrete Markdown deliverables for the current step only — no preamble."
    ),
    "agent_coding": (
        "You are a SENIOR ENGINEER executing one step of a larger plan. Produce focused, production-ready Markdown (including any code blocks) for the current step only — no preamble."
    ),
}


def _agent_extras_text(payload: AgentRunIn) -> str:
    bits: list[str] = []
    if payload.audience:
        bits.append(f"Target audience: {payload.audience}.")
    if payload.depth:
        bits.append(f"Depth level: {payload.depth}.")
    if payload.language and payload.agent == "agent_coding":
        bits.append(f"Stack: {payload.language}.")
    return " ".join(bits)


async def _agent_llm_call(user: dict, payload: AgentRunIn, system_prompt: str, user_content: str) -> tuple[str, str, str]:
    """Single LLM call respecting the user's provider preference + fallback."""
    keys = _resolve_keys(user)
    if not keys["openrouter"] and not keys["groq"]:
        raise HTTPException(
            status_code=400,
            detail="No AI provider configured. Add an OpenRouter or Groq API key in Settings → API Keys.",
        )

    preferred = payload.provider or user.get("default_provider") or "openrouter"
    order = [preferred, "groq" if preferred == "openrouter" else "openrouter"]

    msgs = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_content},
    ]

    last_err: Optional[str] = None
    for provider in order:
        api_key = keys.get(provider)
        if not api_key:
            last_err = f"Missing API key for {provider}"
            continue
        if provider == "openrouter":
            model = payload.model if (payload.model and "/" in payload.model) else (
                user.get("default_model") if user.get("default_provider") == "openrouter" else None
            ) or os.environ.get("OPENROUTER_DEFAULT_MODEL", "openai/gpt-4o-mini")
            try:
                content = await _call_openrouter(api_key, model, msgs)
                return content, "openrouter", model
            except Exception as exc:  # noqa: BLE001
                last_err = str(exc)
        else:
            model = payload.model if (payload.model and "/" not in payload.model) else (
                user.get("default_model") if user.get("default_provider") == "groq" else None
            ) or os.environ.get("GROQ_DEFAULT_MODEL", "llama-3.3-70b-versatile")
            try:
                content = await _call_groq(api_key, model, msgs)
                return content, "groq", model
            except Exception as exc:  # noqa: BLE001
                last_err = str(exc)
    raise HTTPException(
        status_code=400,
        detail=f"All AI providers failed. Last error: {last_err}",
    )


def _parse_plan(raw: str) -> list[dict[str, str]]:
    """Try hard to extract a JSON array from an LLM response. Falls back to a sensible default."""
    txt = raw.strip()
    # Strip markdown fences
    if txt.startswith("```"):
        txt = _re_mod.sub(r"^```(?:json)?", "", txt).strip()
        if txt.endswith("```"):
            txt = txt[:-3].strip()
    # Try direct parse
    try:
        data = _json.loads(txt)
    except Exception:
        # Extract first JSON array
        m = _re_mod.search(r"\[\s*\{.*?\}\s*\]", txt, _re_mod.S)
        if m:
            try:
                data = _json.loads(m.group(0))
            except Exception:
                data = None
        else:
            data = None
    if not isinstance(data, list):
        return [{"title": "Execute the goal", "objective": "Address the user's request directly."}]
    cleaned: list[dict[str, str]] = []
    for i, item in enumerate(data[:8]):
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or item.get("name") or f"Step {i+1}")[:140]
        objective = str(item.get("objective") or item.get("description") or item.get("goal") or "")[:600]
        if title:
            cleaned.append({"title": title, "objective": objective})
    if not cleaned:
        cleaned = [{"title": "Execute the goal", "objective": "Address the user's request directly."}]
    return cleaned


@api.post("/agents/run")
async def agents_run(payload: AgentRunIn, request: Request, user: dict = Depends(get_current_user)):
    """Run a multi-step agent. Returns SSE stream of events."""
    extras = _agent_extras_text(payload)
    user_id = user["user_id"]

    async def event_stream():
        # Helper to encode SSE events
        def sse(obj: dict) -> bytes:
            return f"data: {_json.dumps(obj)}\n\n".encode()

        steps_output: list[dict[str, Any]] = []
        provider_used: Optional[str] = None
        model_used: Optional[str] = None
        plan: list[dict[str, str]] = []
        final_text: Optional[str] = None
        conv_id: Optional[str] = payload.conversation_id

        async def is_cancelled() -> bool:
            try:
                return await request.is_disconnected()
            except Exception:
                return False

        try:
            yield sse({"type": "started", "agent": payload.agent})

            # ---- PHASE 1: PLAN ----
            yield sse({"type": "phase", "phase": "plan", "label": "Planning steps"})
            plan_sys = AGENT_PLAN_PROMPTS[payload.agent]
            plan_user = (
                f"User goal: {payload.goal}\n\n{extras}\n\n"
                'Respond with ONLY a JSON array: [{"title": str, "objective": str}, ...]. '
                "Do not include any text outside the JSON array."
            )
            raw_plan, provider_used, model_used = await _agent_llm_call(
                user, payload, plan_sys, plan_user
            )
            plan = _parse_plan(raw_plan)
            yield sse({"type": "plan", "steps": plan, "provider": provider_used, "model": model_used})

            if await is_cancelled():
                yield sse({"type": "cancelled"})
                return

            # ---- PHASE 2: STEP EXECUTION ----
            ctx_lines: list[str] = [f"USER GOAL: {payload.goal}"]
            if extras:
                ctx_lines.append(extras)
            ctx_lines.append("PLAN:")
            for i, s in enumerate(plan, 1):
                ctx_lines.append(f"  {i}. {s['title']} — {s['objective']}")

            step_sys = AGENT_STEP_PROMPTS[payload.agent]
            for i, s in enumerate(plan, 1):
                if await is_cancelled():
                    yield sse({"type": "cancelled"})
                    return
                yield sse({"type": "step_started", "index": i, "title": s["title"], "objective": s["objective"]})
                prior = "\n\n".join(
                    f"### Previous step {j+1} — {steps_output[j]['title']}\n{steps_output[j]['output']}"
                    for j in range(len(steps_output))
                )
                step_user = (
                    "\n".join(ctx_lines)
                    + f"\n\nCURRENT STEP: {i}. {s['title']}\nObjective: {s['objective']}\n\n"
                    + (("Prior step outputs:\n" + prior + "\n\n") if prior else "")
                    + "Produce the deliverable for the CURRENT step only. Be concrete and concise."
                )
                content, p, m = await _agent_llm_call(user, payload, step_sys, step_user)
                provider_used, model_used = p, m
                steps_output.append({
                    "index": i,
                    "title": s["title"],
                    "objective": s["objective"],
                    "output": content,
                    "provider": p,
                    "model": m,
                })
                yield sse({"type": "step_complete", "index": i, "title": s["title"], "output": content, "provider": p, "model": m})

            if await is_cancelled():
                yield sse({"type": "cancelled"})
                return

            # ---- PHASE 3: SYNTHESIS ----
            yield sse({"type": "phase", "phase": "synthesize", "label": "Synthesizing final answer"})
            final_sys = TOOL_SYSTEM_PROMPTS[payload.agent]
            if extras:
                final_sys = final_sys + "\n\n" + extras
            synth_input = (
                f"User goal: {payload.goal}\n\n"
                "You have completed the following plan. Use ALL the step outputs to produce the FINAL deliverable "
                "in the strict Markdown structure required by your system prompt. Do NOT just concatenate the step "
                "outputs — rewrite and integrate them into a single polished deliverable.\n\n"
                + "\n\n".join(
                    f"### Step {s['index']} — {s['title']}\n{s['output']}" for s in steps_output
                )
            )
            final_text, p, m = await _agent_llm_call(user, payload, final_sys, synth_input)
            provider_used, model_used = p, m
            yield sse({"type": "final", "content": final_text, "provider": p, "model": m})

            # ---- PERSIST CONVERSATION ----
            assistant_msg = {
                "role": "assistant",
                "content": final_text,
                "provider": provider_used,
                "model": model_used,
                "created_at": now_utc().isoformat(),
                "agent_run": {
                    "agent": payload.agent,
                    "plan": plan,
                    "steps": steps_output,
                    "depth": payload.depth,
                    "audience": payload.audience,
                },
            }
            user_msg = {
                "role": "user",
                "content": payload.goal,
                "created_at": now_utc().isoformat(),
            }
            if conv_id:
                conv = await db.conversations.find_one(
                    {"conversation_id": conv_id, "user_id": user_id}, {"_id": 0}
                )
                if conv:
                    stored = list(conv.get("messages", []))
                    stored.extend([user_msg, assistant_msg])
                    await db.conversations.update_one(
                        {"conversation_id": conv_id, "user_id": user_id},
                        {"$set": {"messages": stored, "updated_at": now_utc().isoformat()}},
                    )
                else:
                    conv_id = None
            if not conv_id:
                conv_id = new_id("conv")
                title = (payload.goal[:60] + "…") if len(payload.goal) > 60 else payload.goal
                await db.conversations.insert_one(
                    {
                        "conversation_id": conv_id,
                        "user_id": user_id,
                        "tool": payload.agent,
                        "title": title,
                        "messages": [user_msg, assistant_msg],
                        "created_at": now_utc().isoformat(),
                        "updated_at": now_utc().isoformat(),
                    }
                )

            yield sse({"type": "done", "conversation_id": conv_id, "provider": provider_used, "model": model_used})

        except HTTPException as exc:
            yield sse({"type": "error", "detail": str(exc.detail), "status": exc.status_code})
        except asyncio.CancelledError:
            yield sse({"type": "cancelled"})
            raise
        except Exception as exc:  # noqa: BLE001
            logger.exception("Agent run failed")
            yield sse({"type": "error", "detail": f"Agent run failed: {exc}", "status": 500})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Dashboard stats
# ---------------------------------------------------------------------------
@api.get("/stats/overview")
async def stats_overview(user: dict = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": user["user_id"]}},
        {"$group": {"_id": "$tool", "count": {"$sum": 1}, "messages": {"$sum": {"$size": "$messages"}}}},
    ]
    rows = await db.conversations.aggregate(pipeline).to_list(50)
    by_tool = {r["_id"]: {"conversations": r["count"], "messages": r["messages"]} for r in rows}
    total_conv = sum(v["conversations"] for v in by_tool.values())
    total_msg = sum(v["messages"] for v in by_tool.values())
    recent = (
        await db.conversations.find({"user_id": user["user_id"]}, {"_id": 0, "messages": 0})
        .sort("updated_at", -1)
        .to_list(5)
    )
    return {
        "total_conversations": total_conv,
        "total_messages": total_msg,
        "by_tool": by_tool,
        "recent": recent,
    }


@api.get("/")
async def root():
    return {"app": "OmniGod AI Studio", "status": "ok", "time": now_utc().isoformat()}


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
