import { parseWeblancerHtml } from "../lib/weblancer-parse.mjs";

export const meta = { key: "weblancer", name: "Weblancer" };

const BASE_URL = "https://www.weblancer.net";
const LIST_PATH = "/freelance/";
const PAGE_DELAY_MS = 2500;
const REQUEST_TIMEOUT_MS = 30000;

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
  Referer: `${BASE_URL}${LIST_PATH}`,
};

class WeblancerBlockedError extends Error {}

function normalizePages(pages) {
  const value = Number(pages);
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(20, Math.floor(value));
}

function buildPageUrl(page) {
  if (!Number.isInteger(page) || page < 1) {
    throw new Error(`Invalid Weblancer page: ${page}`);
  }
  // Only the bare list URL and numeric ?page=N pagination are ever requested.
  return page === 1 ? `${BASE_URL}${LIST_PATH}` : `${BASE_URL}${LIST_PATH}?page=${page}`;
}

function isChallengePage(html, headers) {
  const mitigated = headers?.get?.("cf-mitigated");
  if (typeof mitigated === "string" && mitigated.toLowerCase().includes("challenge")) return true;
  if (!html) return false;
  const lower = String(html).toLowerCase();
  return [
    "challenge-platform",
    "cf-chl-",
    "just a moment",
    "attention required",
    "cf-turnstile",
    "checking your browser before you access",
    "проверьте, что вы не робот",
    "подтвердите, что вы не робот",
  ].some((marker) => lower.includes(marker));
}

function logMessage(logger, level, message) {
  try {
    const fn = logger?.[level];
    if (typeof fn === "function") fn.call(logger, message);
  } catch {
    // A broken logger must never break collection.
  }
}

function delay(ms, signal) {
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
      signal?.removeEventListener?.("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });
}

async function fetchPageHtml(page, externalSignal) {
  const url = buildPageUrl(page);
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  } else {
    externalSignal?.addEventListener?.("abort", onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, {
      headers: HEADERS,
      signal: controller.signal,
      redirect: "follow",
    });
  } catch (error) {
    if (timedOut) {
      throw new Error(`Weblancer request timed out after ${REQUEST_TIMEOUT_MS} ms (page ${page})`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener?.("abort", onExternalAbort);
  }

  if (response.status === 403 || response.status === 429) {
    let body = "";
    try {
      body = await response.text();
    } catch {
      body = "";
    }
    const challenge = isChallengePage(body, response.headers) ? " possible Cloudflare challenge;" : "";
    const reason = response.status === 403 ? "blocked" : "rate limited";
    throw new WeblancerBlockedError(
      `Weblancer ${reason} (HTTP ${response.status}):${challenge} stopping collection (page ${page})`
    );
  }

  const html = await response.text();

  if (isChallengePage(html, response.headers)) {
    throw new WeblancerBlockedError(
      `Weblancer returned a bot challenge page (possible Cloudflare); stopping collection (page ${page})`
    );
  }

  if (!response.ok) {
    throw new Error(`Weblancer HTTP ${response.status} (page ${page})`);
  }

  return html;
}

export async function collect({ pages, signal, logger } = {}) {
  const items = [];
  const pageErrors = [];
  const totalPages = normalizePages(pages);

  for (let page = 1; page <= totalPages; page += 1) {
    if (signal?.aborted) break;

    if (page > 1) {
      try {
        await delay(PAGE_DELAY_MS, signal);
      } catch {
        break;
      }
      if (signal?.aborted) break;
    }

    let html;
    try {
      html = await fetchPageHtml(page, signal);
    } catch (error) {
      if (signal?.aborted) break;
      const message = error instanceof Error ? error.message : String(error);
      pageErrors.push({ page, message });
      logMessage(logger, "error", `Weblancer page ${page}: ${message}`);
      // Blocked (403/429/challenge) and any other fetch failure stop pagination
      // instead of hammering the site with further requests.
      break;
    }

    const parsed = parseWeblancerHtml(html);
    items.push(...parsed);
    if (parsed.length === 0) break;
  }

  return { items, pageErrors };
}

export const adapter = { meta, collect };

export default adapter;
