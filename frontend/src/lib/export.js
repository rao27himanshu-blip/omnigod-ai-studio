// Conversation export helpers.

export function conversationToMarkdown(conv) {
  const header = [
    `# ${conv.title || "Untitled"}`,
    "",
    `> Tool: \`${conv.tool}\``,
    `> Created: ${conv.created_at}`,
    `> Updated: ${conv.updated_at}`,
    "",
    "---",
    "",
  ].join("\n");
  const body = (conv.messages || [])
    .map((m) => {
      const role = m.role === "user" ? "🧑 You" : m.role === "assistant" ? "🤖 OmniGod" : m.role;
      const meta = m.model ? ` _(${m.provider}/${m.model})_` : "";
      return `## ${role}${meta}\n\n${m.content}\n`;
    })
    .join("\n---\n\n");
  return header + body;
}

export function conversationToText(conv) {
  const lines = [
    conv.title || "Untitled",
    `Tool: ${conv.tool}`,
    `Updated: ${conv.updated_at}`,
    "================================",
    "",
  ];
  (conv.messages || []).forEach((m) => {
    lines.push(`[${m.role.toUpperCase()}]`);
    lines.push(m.content);
    lines.push("");
  });
  return lines.join("\n");
}

export function download(content, filename, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function slugify(s) {
  return (s || "untitled")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "untitled";
}
