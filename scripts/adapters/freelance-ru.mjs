import { parseFreelanceRuListHtml } from "../lib/freelance-ru-parse.mjs";

// ysf.sources.key for Freelance.ru; the row stays disabled until promoted.
export const meta = { key: "freelance_ru", name: "Freelance.ru" };

const TASK_URL = "https://freelance.ru/task";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "ru-RU,ru;q=0.9",
  Referer: "https://freelance.ru/task",
};
const CHALLENGE_PATTERN =
  /cf-challenge|challenge-platform|cdn-cgi\/challenge|cf-turnstile|just a moment|are you (?:a )?human|проверк[а-яА-ЯёЁ]*\s+безопасности|подтвердите,?\s+что\s+вы\s+не\s+робот/i;

function formatError(e) {
  if (e instanceof Error) {
    return `${e.message}${e.cause ? ` (${e.cause.code || e.cause.message || String(e.cause)})` : ""}`;
  }
  return String(e);
}

function combinedSignal(signal) {
  const timeout = AbortSignal.timeout(30000);
  if (!signal) return timeout;
  return typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeout]) : timeout;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error("Aborted"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error("Aborted"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function collect({ pages = 1, signal, logger } = {}) {
  const pageErrors = [];
  if (!pages || Number(pages) < 1) {
    return { items: [], pageErrors: [{ page: 1, message: "No pages requested" }] };
  }

  try {
    await sleep(2500 + Math.floor(Math.random() * 1001), signal);

    const res = await fetch(TASK_URL, {
      headers: HEADERS,
      signal: combinedSignal(signal),
    });
    const html = await res.text();

    if (res.status === 403 || res.status === 429) {
      const message = `Freelance.ru HTTP ${res.status}`;
      pageErrors.push({ page: 1, message });
      logger?.error?.(message);
      return { items: [], pageErrors };
    }
    if (CHALLENGE_PATTERN.test(html)) {
      const message = "Freelance.ru challenge detected";
      pageErrors.push({ page: 1, message });
      logger?.error?.(message);
      return { items: [], pageErrors };
    }
    if (!res.ok) {
      const message = `Freelance.ru HTTP ${res.status}`;
      pageErrors.push({ page: 1, message });
      logger?.error?.(message);
      return { items: [], pageErrors };
    }

    const parsed = parseFreelanceRuListHtml(html, "https://freelance.ru");
    if (!parsed.length) {
      const message = "Freelance.ru returned no task cards";
      pageErrors.push({ page: 1, message });
      logger?.error?.(message);
      return { items: [], pageErrors };
    }

    const items = parsed.map((item) => ({
      source_id: item.id,
      url: item.url,
      title: item.title,
      text: item.text && item.text !== item.title ? `${item.title} ${item.text}`.trim() : item.title,
      ...(item.budget ? { price_text: item.budget } : {}),
      ...(item.published_at ? { published_at: item.published_at } : {}),
      raw: item,
    }));
    return { items, pageErrors };
  } catch (e) {
    const message = formatError(e);
    pageErrors.push({ page: 1, message });
    logger?.error?.(`Freelance.ru fetch failed: ${message}`);
    return { items: [], pageErrors };
  }
}
