const DEFAULT_BASE_URL = "https://freelance.ru";
const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;

function decodeEntities(text) {
  return String(text || "")
    .replace(/&nbsp;|&#0*160;|&#x0*a0;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function cleanText(value) {
  return decodeEntities(String(value || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractByClass(segment, className) {
  const pattern = new RegExp(
    `<([a-z][\\w-]*)\\b[^>]*class="[^"]*${className}[^"]*"[^>]*>([\\s\\S]*?)<\\/\\1>`,
    "i"
  );
  const match = segment.match(pattern);
  return match ? cleanText(match[2]) : "";
}

function extractTitle(segment, id) {
  const heading = segment.match(
    /<h[2-4][^>]*>[\s\S]*?<a\b[^>]*href="[^"]*\/task\/view\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/i
  );
  const headingTitle = heading ? cleanText(heading[1]) : "";
  if (headingTitle) return headingTitle;

  const titled = segment.match(
    /<a\b[^>]*class="[^"]*(?:task-card__title|task__title|task-title)[^"]*"[^>]*>([\s\S]*?)<\/a>/i
  );
  const titledText = titled ? cleanText(titled[1]) : "";
  if (titledText) return titledText;

  for (const match of segment.matchAll(/<a\b[^>]*href="([^"]*\/task\/view\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    if (!match[1].includes(`/task/view/${id}`)) continue;
    const text = cleanText(match[2]);
    if (text) return text;
  }
  return "";
}

function extractBodyText(segment, title) {
  for (const className of [
    "task-card__description",
    "task-card__text",
    "task-card__desc",
    "task__description",
    "task-description",
  ]) {
    const text = extractByClass(segment, className);
    if (text && text !== title) return text;
  }

  const paragraphs = [...segment.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => cleanText(match[1]))
    .filter((text) => text && text !== title && !/только\s+для\s+премиум/i.test(text))
    .sort((a, b) => b.length - a.length);
  return paragraphs[0] || "";
}

function extractBudget(segment, segmentText) {
  for (const className of ["task-card__price", "task__price", "task-card__budget", "task__budget", "price", "budget"]) {
    const text = extractByClass(segment, className);
    if (text && /\d/.test(text)) return text;
  }

  const match = segmentText.match(
    /(?:от\s+)?\d[\d\s]*(?:[.,]\d+)?(?:\s*(?:—|–|-)\s*\d[\d\s]*(?:[.,]\d+)?)?\s*(?:₽|руб\.?|rub|тенге|₸)/i
  );
  return match ? match[0].replace(/\s+/g, " ").trim() : null;
}

function mskToIso(day, month, year, hour = 0, minute = 0, second = 0) {
  const parts = [day, month, year, hour, minute, second];
  if (parts.some((value) => !Number.isFinite(value))) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - MSK_OFFSET_MS;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return null;
  const msk = new Date(date.getTime() + MSK_OFFSET_MS);
  if (
    msk.getUTCFullYear() !== year ||
    msk.getUTCMonth() !== month - 1 ||
    msk.getUTCDate() !== day ||
    msk.getUTCHours() !== hour ||
    msk.getUTCMinutes() !== minute ||
    msk.getUTCSeconds() !== second
  ) {
    return null;
  }
  return date.toISOString();
}

function parseAbsoluteTitleDate(value) {
  const match = String(value || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return null;
  return mskToIso(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    match[4] ? Number(match[4]) : 0,
    match[5] ? Number(match[5]) : 0,
    match[6] ? Number(match[6]) : 0
  );
}

function parseDatetimeAttr(value) {
  const text = String(value || "").trim();
  if (!text) return null;

  const iso = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i
  );
  if (iso) {
    if (iso[7]) {
      const parsed = new Date(text.replace(" ", "T"));
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    return mskToIso(
      Number(iso[3]),
      Number(iso[2]),
      Number(iso[1]),
      iso[4] ? Number(iso[4]) : 0,
      iso[5] ? Number(iso[5]) : 0,
      iso[6] ? Number(iso[6]) : 0
    );
  }

  const titleDate = parseAbsoluteTitleDate(text);
  if (titleDate) return titleDate;

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function extractPublishedAt(segment) {
  const timeTags = [...segment.matchAll(/<time\b[^>]*>/gi)].map((match) => match[0]);

  for (const tag of timeTags) {
    const title = tag.match(/\btitle="([^"]+)"/i);
    const parsed = title ? parseAbsoluteTitleDate(title[1]) : null;
    if (parsed) return parsed;
  }

  for (const tag of timeTags) {
    const datetime = tag.match(/\bdatetime="([^"]+)"/i);
    const parsed = datetime ? parseDatetimeAttr(datetime[1]) : null;
    if (parsed) return parsed;
  }

  for (const match of segment.matchAll(/\btitle="(\d{1,2}\.\d{1,2}\.\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)"/gi)) {
    const parsed = parseAbsoluteTitleDate(match[1]);
    if (parsed) return parsed;
  }

  return null;
}

export function parseFreelanceRuListHtml(html, baseUrl = DEFAULT_BASE_URL) {
  const source = String(html || "");
  const openings = [...source.matchAll(/<(?:article|div)\b[^>]*class="[^"]*\btask-card\b[^"]*"[^>]*>/gi)];
  if (!openings.length) return [];

  const base = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const seen = new Set();
  const items = [];

  for (let index = 0; index < openings.length; index++) {
    const start = openings[index].index;
    const nextStart = index + 1 < openings.length ? openings[index + 1].index : source.length;
    let segment = source.slice(start, nextStart);
    const mainClose = segment.indexOf("</main>");
    if (mainClose > 0) segment = segment.slice(0, mainClose);

    const idMatch = segment.match(/\/task\/view\/(\d+)/i);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (seen.has(id)) continue;
    seen.add(id);

    const title = extractTitle(segment, id);
    if (!title) continue;

    const segmentText = cleanText(segment);
    const text = extractBodyText(segment, title) || title;
    items.push({
      id,
      url: `${base}/task/view/${id}`,
      title,
      text,
      budget: extractBudget(segment, segmentText),
      published_at: extractPublishedAt(segment),
      premium: /task-card--premium/i.test(segment) || /только\s+для\s+премиум/i.test(segmentText),
    });
  }

  return items;
}

export default parseFreelanceRuListHtml;
