/* global chrome, lakeHtmlToMarkdown */
(() => {
  const statusEl = document.getElementById("status");
  const bookIdEl = document.getElementById("bookId");
  const downloadBtn = document.getElementById("downloadBtn");
  const copyBtn = document.getElementById("copyBtn");
  const BOOK_ID_KEY = "yuque_book_id";

  function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle("error", Boolean(isError));
  }

  function sanitizeFilename(name) {
    return String(name || "yuque-doc")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
  }

  async function getActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
  }

  function extractDocSlugFromUrl(url) {
    try {
      const u = new URL(url);
      if (u.hostname !== "www.yuque.com") return null;
      const parts = u.pathname.split("/").filter(Boolean);
      // Expected: /<user>/<repo>/<docSlug>
      if (parts.length < 3) return null;
      return parts[2];
    } catch {
      return null;
    }
  }

  async function fetchYuqueDocFromPage(tabId, docSlug, bookId) {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: async (slug, bid) => {
        const url = `/api/docs/${encodeURIComponent(slug)}?book_id=${encodeURIComponent(bid)}`;
        const resp = await fetch(url, { method: "GET", credentials: "include" });
        const text = await resp.text();
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
        }
        return JSON.parse(text);
      },
      args: [docSlug, bookId],
    });
    return results?.[0]?.result;
  }

  async function toMarkdownForCurrentTab() {
    const bookId = String(bookIdEl.value || "").trim();
    if (!bookId) {
      throw new Error("请先输入 book_id（例如：41382127）");
    }

    const tab = await getActiveTab();
    if (!tab?.id || !tab.url) {
      throw new Error("未找到当前标签页");
    }

    const docSlug = extractDocSlugFromUrl(tab.url);
    if (!docSlug) {
      throw new Error("当前页面看起来不是语雀文档页（需要 https://www.yuque.com/.../.../...）");
    }

    setStatus(`正在拉取 /api/docs/${docSlug}?book_id=${bookId} ...`);
    let payload;
    try {
      payload = await fetchYuqueDocFromPage(tab.id, docSlug, bookId);
    } catch (e) {
      const msg = e?.message || String(e);
      if (msg.includes("Cannot access a chrome:// URL") || msg.includes("Cannot access contents of")) {
        throw new Error("无法在当前页面执行脚本：请切换到语雀文档页后重试");
      }
      throw e;
    }

    const data = payload?.data || payload;
    const title = data?.title || docSlug;
    const content = data?.content;
    if (!content || typeof content !== "string") {
      throw new Error("接口返回中未找到 data.content 字段（或为空）");
    }

    setStatus("正在将 lake 内容转换为 Markdown ...");
    const body = lakeHtmlToMarkdown(content);
    const md = `# ${title}\n\n${body}`;
    return { title, docSlug, markdown: md };
  }

  async function downloadMarkdown(filenameBase, markdown) {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      await chrome.downloads.download({
        url,
        filename: `${sanitizeFilename(filenameBase)}.md`,
        saveAs: true,
      });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 15_000);
    }
  }

  async function copyToClipboard(text) {
    await navigator.clipboard.writeText(text);
  }

  async function withBusy(button, fn) {
    const prevText = button.textContent;
    button.disabled = true;
    downloadBtn.disabled = true;
    copyBtn.disabled = true;
    try {
      await fn();
    } finally {
      button.disabled = false;
      downloadBtn.disabled = false;
      copyBtn.disabled = false;
      button.textContent = prevText;
    }
  }

  downloadBtn.addEventListener("click", () =>
    withBusy(downloadBtn, async () => {
      downloadBtn.textContent = "处理中…";
      try {
        const { title, docSlug, markdown } = await toMarkdownForCurrentTab();
        setStatus("正在下载 …");
        await downloadMarkdown(title || docSlug, markdown);
        setStatus("完成：已生成并下载 Markdown。");
      } catch (e) {
        setStatus(`失败：${e?.message || String(e)}`, true);
      }
    })
  );

  copyBtn.addEventListener("click", () =>
    withBusy(copyBtn, async () => {
      copyBtn.textContent = "处理中…";
      try {
        const { markdown } = await toMarkdownForCurrentTab();
        await copyToClipboard(markdown);
        setStatus("完成：Markdown 已复制到剪贴板。");
      } catch (e) {
        setStatus(`失败：${e?.message || String(e)}`, true);
      }
    })
  );

  // Persist book_id for convenience (no extra extension permissions needed).
  try {
    const saved = localStorage.getItem(BOOK_ID_KEY);
    if (saved && !bookIdEl.value) bookIdEl.value = saved;
  } catch {
    // ignore
  }
  bookIdEl.addEventListener("input", () => {
    try {
      localStorage.setItem(BOOK_ID_KEY, String(bookIdEl.value || "").trim());
    } catch {
      // ignore
    }
  });
})();
