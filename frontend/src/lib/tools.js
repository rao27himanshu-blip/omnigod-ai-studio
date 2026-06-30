import { ChatCircleDots, Sparkle, Code, Article, YoutubeLogo, Image, MagnifyingGlass, Megaphone, FileText, Terminal } from "@phosphor-icons/react";

// Centralized config for every AI tool. Adding a new tool = adding an entry here.
// Keys MUST match the backend TOOL_KEYS Literal in server.py.
export const TOOLS = {
  chat: {
    title: "AI Chat",
    subtitle: "Talk to top-tier AI models — Claude, GPT, Gemini, Llama and more.",
    placeholder: "Ask anything…",
    icon: ChatCircleDots,
    path: "/app/chat",
    label: "AI Chat",
    group: "core",
  },
  prompt_improver: {
    title: "Prompt Improver",
    subtitle: "Turn rough ideas into surgical, high-leverage prompts.",
    placeholder: "Paste your raw prompt here…",
    icon: Sparkle,
    path: "/app/prompt-improver",
    label: "Prompt Improver",
    group: "core",
  },
  code_generator: {
    title: "Code Generator",
    subtitle: "Generate production-ready code in any language.",
    placeholder: "Describe the code you need…",
    icon: Code,
    path: "/app/code-generator",
    label: "Code Generator",
    group: "core",
    config: {
      language: {
        type: "chips",
        label: "Language",
        options: ["Python", "JavaScript", "TypeScript", "Go", "Rust", "Java", "C#", "C++", "SQL", "Bash", "HTML/CSS"],
        default: "Python",
      },
    },
  },
  blog_writer: {
    title: "Blog Writer",
    subtitle: "SEO-ready blog posts with hooks, headings and FAQ.",
    placeholder: "What's your blog about? (topic, audience, angle…)",
    icon: Article,
    path: "/app/blog-writer",
    label: "Blog Writer",
    group: "content",
    config: {
      tone: { type: "chips", label: "Tone", options: ["Professional", "Conversational", "Witty", "Persuasive", "Authoritative", "Storytelling"], default: "Professional" },
      word_count: { type: "chips", label: "Word count", options: [500, 800, 1200, 1800, 2500], default: 1200 },
    },
  },
  youtube_script: {
    title: "YouTube Script",
    subtitle: "Long-form and Shorts scripts with hooks, scenes and CTAs.",
    placeholder: "Video topic + angle (e.g. 'why most startups fail in year 2')",
    icon: YoutubeLogo,
    path: "/app/youtube-script",
    label: "YouTube Script",
    group: "content",
    config: {
      format: { type: "chips", label: "Format", options: ["Long-form", "Shorts"], default: "Long-form" },
      style: { type: "chips", label: "Style", options: ["Educational", "Entertaining", "Tutorial", "Storytelling", "Listicle", "Vlog"], default: "Educational" },
    },
  },
  image_prompt: {
    title: "Image Prompt",
    subtitle: "Model-tuned prompts for Midjourney, Flux, Imagen, Veo, ChatGPT Images.",
    placeholder: "Describe the image or video you want…",
    icon: Image,
    path: "/app/image-prompt",
    label: "Image Prompt",
    group: "content",
    config: {
      target_model: { type: "chips", label: "Model", options: ["Midjourney", "Flux", "Imagen", "Veo", "ChatGPT Images"], default: "Midjourney" },
      style: { type: "chips", label: "Style", options: ["Photorealistic", "Cinematic", "Anime", "3D Render", "Sketch", "Watercolor", "Cyberpunk", "Editorial"], default: "Cinematic" },
      negative_prompt: { type: "text", label: "Negative", placeholder: "blurry, low quality, text, watermark…" },
    },
  },
  agent_research: {
    title: "Research Agent",
    subtitle: "Deep multi-step research with plan, findings, summary and next steps.",
    placeholder: "What should I research? (topic, question or hypothesis)",
    icon: MagnifyingGlass,
    path: "/app/agents/research",
    label: "Research Agent",
    group: "agent",
    config: {
      depth: { type: "chips", label: "Depth", options: ["Quick", "Standard", "Deep"], default: "Standard" },
      audience: { type: "text", label: "Audience", placeholder: "e.g. early-stage founders" },
    },
  },
  agent_content: {
    title: "Content Agent",
    subtitle: "End-to-end content strategy + ready-to-publish drafts.",
    placeholder: "Describe the content goal (product, audience, channels)",
    icon: FileText,
    path: "/app/agents/content",
    label: "Content Agent",
    group: "agent",
    config: {
      depth: { type: "chips", label: "Depth", options: ["Quick", "Standard", "Deep"], default: "Standard" },
      audience: { type: "text", label: "Audience", placeholder: "e.g. SaaS marketers" },
    },
  },
  agent_marketing: {
    title: "Marketing Agent",
    subtitle: "Positioning, ICP, funnel plan, ad copy, A/B experiments.",
    placeholder: "Product + market you want to dominate",
    icon: Megaphone,
    path: "/app/agents/marketing",
    label: "Marketing Agent",
    group: "agent",
    config: {
      depth: { type: "chips", label: "Depth", options: ["Quick", "Standard", "Deep"], default: "Standard" },
      audience: { type: "text", label: "Audience", placeholder: "e.g. mid-market B2B" },
    },
  },
  agent_coding: {
    title: "Coding Agent",
    subtitle: "Full implementation plan + multi-file production code + tests.",
    placeholder: "Describe the project, feature or refactor you need",
    icon: Terminal,
    path: "/app/agents/coding",
    label: "Coding Agent",
    group: "agent",
    config: {
      depth: { type: "chips", label: "Depth", options: ["Quick", "Standard", "Deep"], default: "Standard" },
      language: { type: "text", label: "Stack", placeholder: "e.g. FastAPI + React" },
    },
  },
};

export const TOOL_ORDER = [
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
];

export const AGENT_KEYS = ["agent_research", "agent_content", "agent_marketing", "agent_coding"];

export function toolKeyFromPath(pathname) {
  return Object.entries(TOOLS).find(([, v]) => v.path === pathname)?.[0];
}

export function toolPathToKey(slug) {
  const map = {
    "chat": "chat",
    "prompt-improver": "prompt_improver",
    "code-generator": "code_generator",
    "blog-writer": "blog_writer",
    "youtube-script": "youtube_script",
    "image-prompt": "image_prompt",
  };
  return map[slug];
}
