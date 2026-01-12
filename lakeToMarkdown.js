/* global window */
(() => {
  function collapseInlineWhitespace(text) {
    return String(text || "")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t\r\n]+/g, " ")
      .trim();
  }

  function decodeCardValue(value) {
    if (!value) return null;
    let raw = value;
    if (raw.startsWith("data:")) raw = raw.slice("data:".length);
    try {
      const decoded = decodeURIComponent(raw);
      return JSON.parse(decoded);
    } catch {
      return null;
    }
  }

  function escapeInlineCode(text) {
    return String(text || "").replace(/`/g, "\\`");
  }

  function normalizeNewlines(text) {
    return String(text || "").replace(/\r\n/g, "\n");
  }

  function prefixLines(text, prefix) {
    return normalizeNewlines(text)
      .split("\n")
      .map((line) => (line.trim() ? `${prefix}${line}` : prefix.trimEnd()))
      .join("\n");
  }

  function renderInline(node) {
    if (!node) return "";
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue || "";
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();

    if (tag === "span" || tag === "div") {
      return Array.from(node.childNodes).map(renderInline).join("");
    }

    if (tag === "strong" || tag === "b") {
      const inner = collapseInlineWhitespace(
        Array.from(node.childNodes).map(renderInline).join("")
      );
      return inner ? `**${inner}**` : "";
    }

    if (tag === "em" || tag === "i") {
      const inner = collapseInlineWhitespace(
        Array.from(node.childNodes).map(renderInline).join("")
      );
      return inner ? `*${inner}*` : "";
    }

    if (tag === "code") {
      const inner = collapseInlineWhitespace(
        escapeInlineCode(Array.from(node.childNodes).map(renderInline).join(""))
      );
      return inner ? `\`${inner}\`` : "";
    }

    if (tag === "br") {
      return "  \n";
    }

    if (tag === "a") {
      const href = (node.getAttribute("href") || "").trim();
      const text =
        collapseInlineWhitespace(Array.from(node.childNodes).map(renderInline).join("")) ||
        href;
      if (!href) return text;
      return `[${text}](${href})`;
    }

    if (tag === "img") {
      const src = (node.getAttribute("src") || "").trim();
      const alt = (node.getAttribute("alt") || "").trim();
      if (!src) return "";
      return `![${alt}](${src})`;
    }

    if (tag === "card") {
      const name = (node.getAttribute("name") || "").trim();
      const value = node.getAttribute("value") || "";
      const decoded = decodeCardValue(value);
      if (name === "math" && decoded) {
        let code = String(decoded.code || "");
        const match = code.match(/^(.*?)([、,.;:])?$/);
        let base = (match?.[1] || "").trim();
        const punct = match?.[2] || "";
        if (
          base &&
          !base.startsWith("$") &&
          /^[A-Za-z][A-Za-z0-9_]*$/.test(base)
        ) {
          base = `$${base}`;
        }
        if (!base) return punct;
        return `\`${escapeInlineCode(base)}\`${punct}`;
      }
      return "";
    }

    return Array.from(node.childNodes).map(renderInline).join("");
  }

  function renderBlock(node) {
    if (!node) return "";
    if (node.nodeType === Node.TEXT_NODE) {
      const t = collapseInlineWhitespace(node.nodeValue || "");
      return t ? `${t}\n\n` : "";
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();

    // Some inline tags can appear directly where we expect blocks (e.g. inside <li>).
    if (["span", "strong", "b", "em", "i", "a", "img", "code"].includes(tag)) {
      return renderInline(node);
    }

    if (tag === "meta") return "";

    if (tag === "p") {
      const inner = collapseInlineWhitespace(
        Array.from(node.childNodes).map(renderInline).join("")
      );
      return inner ? `${inner}\n\n` : "\n";
    }

    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag.slice(1));
      const inner = collapseInlineWhitespace(
        Array.from(node.childNodes).map(renderInline).join("")
      );
      return inner ? `${"#".repeat(level)} ${inner}\n\n` : "";
    }

    if (tag === "blockquote") {
      const inner = Array.from(node.childNodes).map(renderBlock).join("").trimEnd();
      if (!inner) return "";
      return `${prefixLines(inner, "> ")}\n\n`;
    }

    if (tag === "ul" || tag === "ol") {
      const ordered = tag === "ol";
      const lines = [];
      let index = 1;
      for (const child of Array.from(node.children)) {
        if (child.tagName.toLowerCase() !== "li") continue;
        const itemRaw = Array.from(child.childNodes).map(renderBlock).join("");
        const item = normalizeNewlines(itemRaw).replace(/\n{3,}/g, "\n\n").trim();
        const itemLines = item ? item.split("\n") : [""];
        const marker = ordered ? `${index}.` : "-";
        lines.push(`${marker} ${itemLines[0]}`.trimEnd());
        const indent = " ".repeat(marker.length + 1);
        for (const ln of itemLines.slice(1)) {
          lines.push((ln ? `${indent}${ln}` : indent.trimEnd()).trimEnd());
        }
        index += 1;
      }
      return lines.length ? `${lines.join("\n")}\n\n` : "";
    }

    if (tag === "pre") {
      const text = normalizeNewlines(node.textContent || "").replace(/\n$/, "");
      const fence = text.includes("```") ? "````" : "```";
      return `${fence}\n${text}\n${fence}\n\n`;
    }

    if (tag === "div" || tag === "section" || tag === "article") {
      return Array.from(node.childNodes).map(renderBlock).join("");
    }

    if (tag === "card") {
      const name = (node.getAttribute("name") || "").trim();
      const value = node.getAttribute("value") || "";
      const decoded = decodeCardValue(value);
      if (name === "hr") return "---\n\n";
      if (name === "codeblock" && decoded) {
        const lang = String(decoded.mode || "").trim();
        const code = normalizeNewlines(String(decoded.code || "")).replace(/\n$/, "");
        const fence = code.includes("```") ? "````" : "```";
        return lang ? `${fence}${lang}\n${code}\n${fence}\n\n` : `${fence}\n${code}\n${fence}\n\n`;
      }
      if (name === "math" && decoded) {
        const inline = renderInline(node);
        return inline ? `${inline}\n\n` : "";
      }
      return "";
    }

    const inlineFallback = collapseInlineWhitespace(
      Array.from(node.childNodes).map(renderInline).join("")
    );
    return inlineFallback ? `${inlineFallback}\n\n` : "";
  }

  function lakeHtmlToMarkdown(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(html || ""), "text/html");
    const body = doc.body || doc.documentElement;
    const md = Array.from(body.childNodes).map(renderBlock).join("");
    return normalizeNewlines(md).replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  window.lakeHtmlToMarkdown = lakeHtmlToMarkdown;
})();

