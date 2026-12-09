export const meta = { key: "flru", name: "FL.ru" };

const FLRU_BASE = "https://www.fl.ru";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "ru-RU,ru;q=0.9",
  Referer: "https://www.fl.ru/projects/",
};

const clean = (text) => String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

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

async function fetchFlru(page, signal) {
  const res = await fetch(`${FLRU_BASE}/projects/?page=${page}&kind=5`, {
    headers: HEADERS,
    signal: combinedSignal(signal),
  });
  if (!res.ok) throw new Error(`FL.ru HTTP ${res.status}`);
  const html = await res.text();
  const items = [];
  const regex = /<div[^>]*class="[^"]*b-post__grid[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*b-post__grid|<\/main>|$)/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const article = match[1];
    const idMatch = article.match(/id="prj_name_(\d+)"/i) || article.match(/\/projects\/(\d+)\//i);
    const titleMatch = article.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const hrefMatch = article.match(/href="(\/projects\/[^"]+)"/i);
    const priceMatch = article.match(/b-post__price[^>]*>([\s\S]*?)<\/div>/i);
    if (!idMatch || !titleMatch || !hrefMatch) continue;
    const title = clean(titleMatch[1]);
    if (!title) continue;
    const url = `${FLRU_BASE}${hrefMatch[1]}`;
    const price = priceMatch ? clean(priceMatch[1]) : null;
    const description = "";
    items.push({
      source_id: idMatch[1],
      url,
      title,
      text: clean(`${title} ${description}`),
      ...(price ? { price_text: price } : {}),
      raw: {
        id: idMatch[1],
        title,
        url,
        price,
        description,
        source: "flru",
      },
    });
  }
  return items;
}

export async function collect({ pages = 2, signal, logger } = {}) {
  const items = [];
  const pageErrors = [];

  for (let page = 1; page <= pages; page++) {
    let pageItems;
    try {
      pageItems = await fetchFlru(page, signal);
    } catch (e) {
      const message = formatError(e);
      pageErrors.push({ page, message });
      logger?.error?.(`Page ${page}: ${message}`);
      break;
    }
    if (!pageItems.length) break;
    items.push(...pageItems);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (signal?.aborted) break;
  }

  return { items, pageErrors };
}
