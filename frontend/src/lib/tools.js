import { ChatCircleDots, Sparkle, Code, Article, YoutubeLogo, Image } from "@phosphor-icons/react";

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
  },
  prompt_improver: {
    title: "Prompt Improver",
    subtitle: "Turn rough ideas into surgical, high-leverage prompts.",
    placeholder: "Paste your raw prompt here…",
    icon: Sparkle,
    path: "/app/prompt-improver",
    label: "Prompt Improver",
  },
  code_generator: {
    title: "Code Generator",
    subtitle: "Generate production-ready code in any language.",
    placeholder: "Describe the code you need…",
    icon: Code,
    path: "/app/code-generator",
    label: "Code Generator",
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
    config: {
      tone: {
        type: "chips",
        label: "Tone",
        options: ["Professional", "Conversational", "Witty", "Persuasive", "Authoritative", "Storytelling"],
        default: "Professional",
      },
      word_count: {
        type: "chips",
        label: "Word count",
        options: [500, 800, 1200, 1800, 2500],
        default: 1200,
      },
    },
  },
  youtube_script: {
    title: "YouTube Script",
    subtitle: "Long-form and Shorts scripts with hooks, scenes and CTAs.",
    placeholder: "Video topic + angle (e.g. 'why most startups fail in year 2')",
    icon: YoutubeLogo,
    path: "/app/youtube-script",
    label: "YouTube Script",
    config: {
      format: {
        type: "chips",
        label: "Format",
        options: ["Long-form", "Shorts"],
        default: "Long-form",
      },
      style: {
        type: "chips",
        label: "Style",
        options: ["Educational", "Entertaining", "Tutorial", "Storytelling", "Listicle", "Vlog"],
        default: "Educational",
      },
    },
  },
  image_prompt: {
    title: "Image Prompt",
    subtitle: "Model-tuned prompts for Midjourney, Flux, Imagen, Veo, ChatGPT Images.",
    placeholder: "Describe the image or video you want…",
    icon: Image,
    path: "/app/image-prompt",
    label: "Image Prompt",
    config: {
      target_model: {
        type: "chips",
        label: "Model",
        options: ["Midjourney", "Flux", "Imagen", "Veo", "ChatGPT Images"],
        default: "Midjourney",
      },
      style: {
        type: "chips",
        label: "Style",
        options: ["Photorealistic", "Cinematic", "Anime", "3D Render", "Sketch", "Watercolor", "Cyberpunk", "Editorial"],
        default: "Cinematic",
      },
      negative_prompt: {
        type: "text",
        label: "Negative prompt (optional)",
        placeholder: "blurry, low quality, text, watermark…",
      },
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
];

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
