const WEBLANCER_BASE_URL = "https://www.weblancer.net";

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  laquo: "«",
  raquo: "»",
  copy: "©",
};

const COUNT_TOKEN = String.raw`\d{1,3}(?:[\s.,]\d{3})+|\d+`;

function decodeHtmlEntities(text) {
  return String(text || "").replace(
    /&(#x[0-9a-fA-F]+|#X[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g,
    (match, entity) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const codePoint = Number.parseInt(entity.slice(2), 16);
        return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
      }
      if (entity.startsWith("#")) {
        const codePoint = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    }
  );
}

function cleanText(html) {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function resolveUrl(href) {
  const value = decodeHtmlEntities(String(href || "")).trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  if (value.startsWith("/")) return `${WEBLANCER_BASE_URL}${value}`;
  return `${WEBLANCER_BASE_URL}/${value}`;
}

function extractSourceId(url) {
  const path = String(url || "").split(/[?#]/)[0];
  const suffix = path.match(/-(\d+)\/?$/);
  if (suffix) return suffix[1];
  const segment = path.match(/-(\d+)(?:\/|$)/);
  return segment ? segment[1] : null;
}

function parseCountToken(token) {
  const digits = String(token || "").replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : null;
}

function isoFromYmd(year, month, day) {
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}

function parseDdMmYyyy(text) {
  const match = String(text || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!match) return null;
  return isoFromYmd(Number.parseInt(match[3], 10), Number.parseInt(match[2], 10), Number.parseInt(match[1], 10));
}

function extractDescription(articleHtml) {
  const candidates = [];
  for (const match of articleHtml.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = match[1] || "";
    const text = cleanText(match[2]);
    if (!text) continue;
    const isMeta =
      /(budget|price|cost|amount|date|meta)/i.test(attrs) ||
      /^(\$?\s*\d[\d\s.,]*\s*\$?|\d{1,2}\.\d{1,2}\.\d{4})$/.test(text);
    candidates.push({ text, isMeta });
  }
  const preferred = candidates.find((candidate) => !candidate.isMeta);
  return (preferred || candidates[0])?.text || "";
}

function extractSkills(articleHtml) {
  const skills = [];
  const seen = new Set();
  const addSkill = (value) => {
    const text = cleanText(value);
    if (!text || text.length > 60) return;
    const key = text.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    skills.push(text);
  };

  for (const match of articleHtml.matchAll(
    /<(?:a|span|li)\b[^>]*class="[^"]*(?:tag|skill|chip)[^"]*"[^>]*>([\s\S]*?)<\/(?:a|span|li)>/gi
  )) {
    addSkill(match[1]);
  }

  if (skills.length === 0) {
    for (const match of articleHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const anchor = match[1].match(/<a\b[^>]*>([\s\S]*?)<\/a>/i);
      addSkill(anchor ? anchor[1] : match[1]);
    }
  }

  if (skills.length === 0) {
    for (const match of articleHtml.matchAll(
      /<(?:a|span)\b[^>]*class="[^"]*(?:label|badge)[^"]*"[^>]*>([\s\S]*?)<\/(?:a|span)>/gi
    )) {
      addSkill(match[1]);
    }
  }

  return skills;
}

function extractPublishedAt(articleHtml, articleText) {
  const timeWithDatetime = articleHtml.match(
    /<time\b[^>]*datetime="([^"]+)"[^>]*>([\s\S]*?)<\/time>/i
  );
  if (timeWithDatetime) {
    const fromText = parseDdMmYyyy(cleanText(timeWithDatetime[2]));
    if (fromText) return fromText;
    const isoMatch = timeWithDatetime[1].match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const fromIso = isoFromYmd(
        Number.parseInt(isoMatch[1], 10),
        Number.parseInt(isoMatch[2], 10),
        Number.parseInt(isoMatch[3], 10)
      );
      if (fromIso) return fromIso;
    }
  }

  const timeTag = articleHtml.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i);
  if (timeTag) {
    const fromTime = parseDdMmYyyy(cleanText(timeTag[1]));
    if (fromTime) return fromTime;
  }

  const dateElement = articleHtml.match(
    /<(?:span|div|time|p)\b[^>]*class="[^"]*(?:date|published)[^"]*"[^>]*>([\s\S]*?)<\/(?:span|div|time|p)>/i
  );
  if (dateElement) {
    const fromElement = parseDdMmYyyy(cleanText(dateElement[1]));
    if (fromElement) return fromElement;
  }

  return parseDdMmYyyy(articleText);
}

function normalizeMoneyText(text) {
  return String(text || "").replace(/\s+/g, " ").trim().replace(/[\s.,]+$/, "").trim();
}

function extractMoneyToken(text) {
  const match = String(text || "").match(/\$\s*\d[\d\s.,]*|\d[\d\s.,]*\s*\$|\d[\d\s.,]*\s*USD\b/i);
  if (!match) return null;
  const normalized = normalizeMoneyText(cleanText(match[0]));
  return normalized || null;
}

function extractBudgetText(articleHtml, articleText) {
  const classMatch = articleHtml.match(
    /<(?:span|div|strong|b|p|a)\b[^>]*class="[^"]*(?:budget|price|cost)[^"]*"[^>]*>([\s\S]*?)<\/(?:span|div|strong|b|p|a)>/i
  );
  if (classMatch) {
    const text = cleanText(classMatch[1]);
    if (text) return text.length <= 60 ? normalizeMoneyText(text) : extractMoneyToken(text);
  }

  const labelled = articleText.match(
    /(?:бюджет|стоимость|цена|оплата|budget|price)\s*[:：]?\s*(\$\s*\d[\d\s.,]*|\d[\d\s.,]*\s*\$|\d[\d\s.,]*\s*USD\b)/i
  );
  if (labelled) return normalizeMoneyText(labelled[1]);

  return extractMoneyToken(articleText);
}

function extractCount(articleHtml, articleText, classPattern, labels) {
  const classRegex = new RegExp(
    `<(?:span|div|strong|b|a|li)\\b[^>]*class="[^"]*(?:${classPattern})[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:span|div|strong|b|a|li)>`,
    "i"
  );
  const classMatch = articleHtml.match(classRegex);
  if (classMatch) {
    const numberMatch = cleanText(classMatch[1]).match(new RegExp(`(?:${COUNT_TOKEN})`));
    if (numberMatch) {
      const value = parseCountToken(numberMatch[0]);
      if (value !== null) return value;
    }
  }

  const labelGroup = labels.join("|");
  const afterLabel = new RegExp(`(?<!\\d)((?:${COUNT_TOKEN}))\\s*(?:${labelGroup})`, "i");
  const numberFirst = articleText.match(afterLabel);
  if (numberFirst) {
    const value = parseCountToken(numberFirst[1]);
    if (value !== null) return value;
  }

  const beforeLabel = new RegExp(`(?:${labelGroup})\\s*[:：#]?\\s*(?<!\\d)((?:${COUNT_TOKEN}))`, "i");
  const labelFirst = articleText.match(beforeLabel);
  if (labelFirst) {
    const value = parseCountToken(labelFirst[1]);
    if (value !== null) return value;
  }

  return null;
}

export function parseWeblancerHtml(html) {
  if (!html) return [];

  const source = String(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ");

  const items = [];

  for (const articleMatch of source.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)) {
    const articleHtml = articleMatch[1];
    const titleAnchor =
      articleHtml.match(/<h2\b[^>]*>[\s\S]*?<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i) ||
      articleHtml.match(/<a\b[^>]*href="([^"]*-\d+\/?[^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!titleAnchor) continue;

    const rawHref = decodeHtmlEntities(titleAnchor[1]).trim();
    const url = resolveUrl(rawHref);
    const sourceId = extractSourceId(url) || extractSourceId(rawHref);
    const title = cleanText(titleAnchor[2]);
    if (!sourceId || !title || !url) continue;

    const description = extractDescription(articleHtml);
    const articleText = cleanText(articleHtml);
    const skills = extractSkills(articleHtml);
    const bids = extractCount(
      articleHtml,
      articleText,
      "bid|bids|response|responses|offer|offers|proposal|proposals",
      ["ставок", "ставки", "ставка", "предложений", "предложения", "предложение", "откликов", "отклика", "отклик", "bids?", "offers?", "responses?"]
    );
    const views = extractCount(articleHtml, articleText, "view|views", [
      "просмотров",
      "просмотра",
      "просмотр",
      "views?",
      "viewed",
    ]);

    items.push({
      source_id: sourceId,
      url,
      title,
      text: description,
      price_text: extractBudgetText(articleHtml, articleText),
      published_at: extractPublishedAt(articleHtml, articleText),
      raw: {
        skills,
        bids,
        views,
        description,
      },
    });
  }

  return items;
}

export const parseWeblancer = parseWeblancerHtml;
export const parseWeblancerList = parseWeblancerHtml;

export default parseWeblancerHtml;
