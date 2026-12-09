// Pure FL.ru list HTML parser. No Deno or DOM APIs, so it runs identically
// in Edge Functions and in unit tests.

export interface ParsedFlruItem {
  id: string;
  title: string;
  description: string;
  url: string;
  price: string;
  published_at: string;
  skills: string[];
}

export type FlruListItem = ParsedFlruItem;

const FLRU_BASE = "https://www.fl.ru";

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const MONTH_PREFIX_INDEX: Record<string, number> = {
  "янв": 0,
  "фев": 1,
  "мар": 2,
  "апр": 3,
  "май": 4,
  "мая": 4,
  "июн": 5,
  "июл": 6,
  "авг": 7,
  "сен": 8,
  "окт": 9,
  "ноя": 10,
  "дек": 11,
};

interface TagInfo {
  tagName: string;
  attrs: string;
  start: number;
  openEnd: number;
  closing: boolean;
  selfClosing: boolean;
}

function safeFromCodePoint(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      safeFromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_m, dec: string) =>
      safeFromCodePoint(parseInt(dec, 10)),
    )
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, "&");
}

function cleanText(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function scanTags(html: string): TagInfo[] {
  const tags: TagInfo[] = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const attrs = match[3] ?? "";
    const tagName = (match[2] ?? "").toLowerCase();
    tags.push({
      tagName,
      attrs,
      start: match.index,
      openEnd: match.index + match[0].length,
      closing: match[1] === "/",
      selfClosing: /\/\s*$/.test(attrs) || VOID_TAGS.has(tagName),
    });
  }
  return tags;
}

function getAttr(tagOrAttrs: string, name: string): string | null {
  const re = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  );
  const match = tagOrAttrs.match(re);
  if (!match) return null;
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? "");
}

function classTokens(tagOrAttrs: string): string[] {
  const value = getAttr(tagOrAttrs, "class");
  return value ? value.split(/\s+/).filter(Boolean) : [];
}

function findElementInners(
  html: string,
  className: string,
  tagName?: string,
): string[] {
  const tags = scanTags(html);
  const results: string[] = [];
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i];
    if (tag.closing) continue;
    if (tagName && tag.tagName !== tagName) continue;
    if (!classTokens(tag.attrs).includes(className)) continue;
    if (tag.selfClosing) {
      results.push("");
      continue;
    }
    let depth = 1;
    let end = html.length;
    let closeIndex = -1;
    for (let j = i + 1; j < tags.length; j++) {
      const next = tags[j];
      if (next.tagName !== tag.tagName) continue;
      if (!next.closing && !next.selfClosing) {
        depth++;
      } else if (next.closing) {
        depth--;
        if (depth === 0) {
          end = next.start;
          closeIndex = j;
          break;
        }
      }
    }
    results.push(html.slice(tag.openEnd, end));
    if (closeIndex > i) i = closeIndex;
  }
  return results;
}

interface AnchorInfo {
  attrs: string;
  href: string | null;
  inner: string;
}

function findAnchors(html: string): AnchorInfo[] {
  const anchors: AnchorInfo[] = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    anchors.push({
      attrs: match[1] ?? "",
      href: getAttr(match[1] ?? "", "href"),
      inner: match[2] ?? "",
    });
  }
  return anchors;
}

function splitCards(html: string): string[] {
  const starts: number[] = [];
  const re = /<\s*(?:div|article|li|section)\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    if (classTokens(match[0]).includes("b-post__grid")) starts.push(match.index);
  }
  if (starts.length === 0) return [];

  const cards: string[] = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    let end = i + 1 < starts.length ? starts[i + 1] : html.length;
    const tail = html.slice(start, end);
    const paginationIndex = tail.search(
      /<\s*(?:div|nav|ul)\b[^>]*class\s*=\s*["'][^"']*(?:pagination|pager)[^"']*["']/i,
    );
    const mainCloseIndex = tail.toLowerCase().indexOf("</main>");
    const clips = [paginationIndex, mainCloseIndex].filter((n) => n >= 0);
    if (clips.length > 0) end = start + Math.min(...clips);
    cards.push(html.slice(start, end));
  }
  return cards;
}

function extractId(card: string, href: string | null): string {
  const patterns = [
    /prj_name_(\d+)/i,
    /\bdata-project-id\s*=\s*["']?(\d+)/i,
    /\bdata-id\s*=\s*["']?(\d+)/i,
    /\/projects\/(\d+)/i,
    /\b(?:prj|project)[_-](\d+)/i,
    /\bid\s*=\s*["'](\d+)["']/i,
  ];
  const sources = [card, href ?? ""];
  for (const pattern of patterns) {
    for (const source of sources) {
      const match = source.match(pattern);
      if (match?.[1]) return match[1];
    }
  }
  return "";
}

function normalizeUrl(hrefRaw: string): string {
  const href = decodeHtmlEntities(hrefRaw).trim();
  if (!href) return "";
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("//")) return `https:${href}`;
  if (href.startsWith("/")) return `${FLRU_BASE}${href}`;
  if (href.startsWith("./")) return `${FLRU_BASE}/${href.slice(2)}`;
  return `${FLRU_BASE}/${href}`;
}

function extractTitle(card: string): { title: string; href: string | null } {
  const headingCandidates: Array<{ title: string; href: string | null }> = [];
  const headingRe = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let heading: RegExpExecArray | null;
  while ((heading = headingRe.exec(card)) !== null) {
    const inner = heading[1] ?? "";
    const anchorMatch = inner.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
    if (anchorMatch) {
      const href = getAttr(anchorMatch[1] ?? "", "href");
      const title = cleanText(anchorMatch[2] ?? "");
      if (!title) continue;
      if (href && /\/projects\/\d+/i.test(href)) return { title, href };
      headingCandidates.push({ title, href });
    } else {
      const title = cleanText(inner);
      if (title) headingCandidates.push({ title, href: null });
    }
  }

  for (const cls of ["b-post__title", "b-project__title"]) {
    for (const inner of findElementInners(card, cls)) {
      const anchorMatch = inner.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
      const title = cleanText(anchorMatch ? (anchorMatch[2] ?? "") : inner);
      if (title) {
        return { title, href: anchorMatch ? getAttr(anchorMatch[1] ?? "", "href") : null };
      }
    }
  }

  if (headingCandidates.length > 0) return headingCandidates[0];

  for (const anchor of findAnchors(card)) {
    if (anchor.href && /\/projects\/\d+/i.test(anchor.href)) {
      const title = cleanText(anchor.inner);
      if (title) return { title, href: anchor.href };
    }
  }
  return { title: "", href: null };
}

function extractDescription(card: string): string {
  for (const cls of ["b-post__txt", "b-post__description", "b-project__description"]) {
    const inners = findElementInners(card, cls);
    if (inners.length > 0) {
      const text = cleanText(inners[0]);
      if (text) return text;
    }
  }
  return "";
}

function extractPrice(card: string): string {
  const inners = findElementInners(card, "b-post__price");
  if (inners.length > 0) {
    const text = cleanText(inners[0]);
    if (text) return text;
  }
  const fallback = card.match(
    /<[^>]*class\s*=\s*["'][^"']*price[^"']*["'][^>]*>([\s\S]*?)<\/\w+>/i,
  );
  if (fallback?.[1]) {
    const text = cleanText(fallback[1]);
    if (/\d/.test(text)) return text;
  }
  return "";
}

function extractSkills(card: string): string[] {
  let values = findElementInners(card, "b-post__tag", "a")
    .map(cleanText)
    .filter(Boolean);
  if (values.length === 0) {
    values = findElementInners(card, "b-post__tag")
      .map(cleanText)
      .filter(Boolean);
  }
  return [...new Set(values)];
}

function resolveNow(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(value.getTime());
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value.trim());
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (typeof value === "object" && value !== null && "now" in value) {
    return resolveNow((value as { now: unknown }).now);
  }
  return new Date();
}

function applyTimeOfDay(base: Date, text: string): Date {
  const match = text.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      base.setHours(hours, minutes, 0, 0);
    }
  }
  return base;
}

function makeLocalDate(
  year: number,
  monthIndex: number,
  day: number,
): Date | null {
  const date = new Date(year, monthIndex, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== monthIndex ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function parseFlruDateText(rawText: string, ref: Date): string | null {
  const text = cleanText(rawText);
  if (!text) return null;
  const lower = text.toLowerCase();

  const minuteMatch = lower.match(/(\d+)\s*(?:мин[а-я]*\.?|min(?:ute|utes)?\.?)/i);
  if (minuteMatch?.[1]) {
    const minutes = parseInt(minuteMatch[1], 10);
    if (Number.isFinite(minutes)) {
      return new Date(ref.getTime() - minutes * 60000).toISOString();
    }
  }

  const hourMatch = lower.match(/(\d+)\s*(?:час[а-я]*|ч\.?|hours?|hrs?\.?)/i);
  if (hourMatch?.[1]) {
    const hours = parseInt(hourMatch[1], 10);
    if (Number.isFinite(hours)) {
      return new Date(ref.getTime() - hours * 3600000).toISOString();
    }
  }

  if (lower.includes("сегодня")) {
    return applyTimeOfDay(new Date(ref.getTime()), text).toISOString();
  }
  if (lower.includes("вчера")) {
    const base = new Date(ref.getTime() - 86400000);
    return applyTimeOfDay(base, text).toISOString();
  }
  if (lower.includes("только что")) {
    return ref.toISOString();
  }

  const numericDate = text.match(/(\d{1,2})\.(\d{1,2})(?:\.(\d{4}|\d{2}))?/);
  if (numericDate?.[1] && numericDate?.[2]) {
    const day = parseInt(numericDate[1], 10);
    const month = parseInt(numericDate[2], 10);
    let year = ref.getFullYear();
    if (numericDate[3]) {
      year = numericDate[3].length === 2 ? 2000 + parseInt(numericDate[3], 10) : parseInt(numericDate[3], 10);
    }
    const date = makeLocalDate(year, month - 1, day);
    if (date) return applyTimeOfDay(date, text).toISOString();
  }

  const monthNameDate = lower.match(/(\d{1,2})\s+([а-я]+)(?:\s+(\d{4}))?/);
  if (monthNameDate?.[1] && monthNameDate?.[2]) {
    const monthIndex = MONTH_PREFIX_INDEX[monthNameDate[2].slice(0, 3)];
    if (monthIndex !== undefined) {
      const day = parseInt(monthNameDate[1], 10);
      const year = monthNameDate[3] ? parseInt(monthNameDate[3], 10) : ref.getFullYear();
      const date = makeLocalDate(year, monthIndex, day);
      if (date) return applyTimeOfDay(date, text).toISOString();
    }
  }

  const isoMatch = text.match(
    /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?/,
  );
  if (isoMatch?.[0]) {
    const parsed = new Date(isoMatch[0]);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  if (/\d/.test(text)) {
    const generic = Date.parse(text);
    if (!Number.isNaN(generic)) return new Date(generic).toISOString();
  }

  return null;
}

function extractPublishedAt(card: string, ref: Date): string {
  const timeTag = card.match(
    /<time\b[^>]*\bdatetime\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
  );
  const datetimeValue = (timeTag?.[1] ?? timeTag?.[2] ?? timeTag?.[3] ?? "").trim();
  if (datetimeValue) {
    const parsed = parseFlruDateText(datetimeValue, ref);
    if (parsed) return parsed;
    const date = new Date(datetimeValue);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  for (const inner of findElementInners(card, "b-post__date")) {
    const parsed = parseFlruDateText(inner, ref);
    if (parsed) return parsed;
  }

  const timeInner = card.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i);
  if (timeInner?.[1]) {
    const parsed = parseFlruDateText(timeInner[1], ref);
    if (parsed) return parsed;
  }

  return ref.toISOString();
}

export function parseFlruList(
  html: string,
  now?: Date | string | number | { now?: Date | string | number },
): ParsedFlruItem[] {
  if (typeof html !== "string" || !html) return [];
  const ref = resolveNow(now);
  const items: ParsedFlruItem[] = [];

  for (const card of splitCards(html)) {
    const { title, href } = extractTitle(card);
    const id = extractId(card, href);
    if (!id || !title) continue;

    const projectAnchor =
      href ??
      findAnchors(card).find((a) => a.href && /\/projects\/\d+/i.test(a.href))?.href ??
      null;

    items.push({
      id,
      title,
      description: extractDescription(card),
      url: normalizeUrl(projectAnchor ?? ""),
      price: extractPrice(card),
      published_at: extractPublishedAt(card, ref),
      skills: extractSkills(card),
    });
  }

  return items;
}
