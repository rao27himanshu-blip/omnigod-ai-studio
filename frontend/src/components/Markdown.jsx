import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check } from "@phosphor-icons/react";
import { toast } from "sonner";

function CodeBlock({ inline, className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || "");
  const lang = match ? match[1] : "text";
  const raw = String(children).replace(/\n$/, "");

  if (inline) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(raw);
    setCopied(true);
    toast.success("Code copied");
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="not-prose my-4 rounded-md overflow-hidden border border-white/5 bg-[#000]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-white/[0.02] border-b border-white/5">
        <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-mono">
          {lang}
        </span>
        <button
          onClick={copy}
          data-testid={`copy-code-${lang}`}
          className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#00F3FF] transition-colors"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        language={lang}
        style={oneDark}
        customStyle={{
          margin: 0,
          padding: "1rem",
          background: "transparent",
          fontSize: "0.85rem",
        }}
        wrapLongLines
      >
        {raw}
      </SyntaxHighlighter>
    </div>
  );
}

export function Markdown({ children }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code: CodeBlock,
        }}
      >
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
