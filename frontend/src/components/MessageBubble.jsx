import { useState } from "react";
import { Copy, Check, ArrowsClockwise, DownloadSimple, User, Robot } from "@phosphor-icons/react";
import { Markdown } from "@/components/Markdown";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function MessageBubble({ message, onRegenerate, isLast }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1500);
  };

  const exportMd = () => {
    const blob = new Blob([message.content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `omnigod-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported as Markdown");
  };

  return (
    <div
      className={cn("flex gap-4 fade-up", isUser ? "justify-end" : "justify-start")}
      data-testid={isUser ? "message-user" : "message-assistant"}
    >
      {!isUser && (
        <div className="shrink-0 w-8 h-8 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 flex items-center justify-center text-[#00F3FF]">
          <Robot size={16} weight="duotone" />
        </div>
      )}
      <div className={cn("max-w-[85%] space-y-2", isUser && "text-right")}>
        <div
          className={cn(
            "inline-block text-left rounded-lg px-4 py-3 leading-relaxed",
            isUser
              ? "bg-white/[0.04] border border-white/10 text-zinc-100"
              : "bg-transparent text-zinc-200",
          )}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap text-sm">{message.content}</p>
          ) : (
            <Markdown>{message.content}</Markdown>
          )}
        </div>
        {!isUser && (
          <div className="flex items-center gap-1 text-xs text-zinc-500">
            <button
              onClick={copy}
              data-testid="msg-copy"
              className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/5 hover:text-white transition-colors"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              onClick={exportMd}
              data-testid="msg-export"
              className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/5 hover:text-white transition-colors"
            >
              <DownloadSimple size={12} /> Export
            </button>
            {isLast && onRegenerate && (
              <button
                onClick={onRegenerate}
                data-testid="msg-regenerate"
                className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/5 hover:text-white transition-colors"
              >
                <ArrowsClockwise size={12} /> Regenerate
              </button>
            )}
            {message.model && (
              <span className="ml-1 font-mono text-[10px] text-zinc-600">
                · {message.provider}/{message.model}
              </span>
            )}
          </div>
        )}
      </div>
      {isUser && (
        <div className="shrink-0 w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center">
          <User size={16} weight="duotone" />
        </div>
      )}
    </div>
  );
}
