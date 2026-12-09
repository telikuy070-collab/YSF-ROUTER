export const CATEGORY_SLUGS = [
  "web-dev",
  "bots-telegram",
  "ai-automation",
  "crm-integrations",
  "design-ux",
  "marketing-performance",
  "seo",
  "content-video",
  "analytics-data",
  "nocode-lowcode",
  "devops-qa",
  "support-ops",
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export const PROJECT_BOARD_SOURCES = [
  "flru",
  "kwork",
  "habr_freelance",
  "weblancer",
  "freelancehunt",
  "freelance_ru",
] as const;

export function isProjectBoardSource(source: string): boolean {
  return (PROJECT_BOARD_SOURCES as readonly string[]).includes(source);
}

export const CATEGORY_KEYWORDS: Record<CategorySlug, string[]> = {
  "web-dev": [
    "сайт",
    "веб-сайт",
    "лендинг",
    "landing",
    "веб-приложение",
    "web app",
    "интернет-магазин",
    "e-commerce",
    "маркетплейс",
    "админка",
    "панель управления",
    "дашборд",
    "dashboard",
    "личный кабинет",
    "каталог",
    "корзина",
    "laravel",
    "wordpress",
    "битрикс",
    "1с-битрикс",
    "wp",
    "верстка",
    "фронтенд",
    "бэкенд",
    "frontend",
    "backend",
    "react",
    "vue",
    "django",
    "php",
    "python",
    "next.js",
    "интернет магазин",
    "ios",
    "android",
    "мобильное приложение",
    "flutter",
    "react native",
  ],
  "bots-telegram": [
    "бот",
    "telegram bot",
    "тг-бот",
    "телеграм бот",
    "mini app",
    "мини-апп",
    "web app телеграм",
    "telegram webapp",
  ],
  "ai-automation": [
    "llm",
    "rag",
    "чат-бот с ии",
    "ии-агент",
    "ai agent",
    "автоматизация",
    "n8n",
    "make.com",
    "zapier",
    "workflow",
    "интеграция ии",
  ],
  "crm-integrations": [
    "битрикс24",
    "bitrix24",
    "amocrm",
    "kommo",
    "crm",
    "настройка crm",
    "вебхук",
    "webhook",
    "api интеграция",
    "виджет crm",
    "интеграция",
    "1с",
    "erp",
    "erpnext",
    "odoo",
    "сбис",
  ],
  "design-ux": [
    "ui/ux",
    "дизайн",
    "прототип",
    "фигма",
    "figma",
    "дизайн-система",
    "ui kit",
    "юзабилити",
    "usability",
    "исследование пользователей",
    "3d-моделирование",
    "3d моделирование",
    "3d модель",
    "3д-моделирование",
    "3д моделирование",
    "3д модель",
    "логотип",
    "фирменный стиль",
    "брендинг",
    "иллюстрация",
  ],
  "marketing-performance": [
    "таргет",
    "таргетинг",
    "контекст",
    "яндекс директ",
    "вк реклама",
    "smm",
    "контент-маркетинг",
    "email-маркетинг",
    "пуш-уведомления",
    "кро",
    "a/b тест",
    "аб тест",
    "оптимизация конверсии",
  ],
  seo: [
    "seo",
    "ссылки",
    "линкбилдинг",
    "технический аудит",
    "кластеризация",
    "семантическое ядро",
    "ееат",
    "e-e-a-t",
    "продвижение",
    "seo-аудит",
    "seo аудит",
  ],
  "content-video": [
    "копирайтинг",
    "рерайт",
    "статьи",
    "контент",
    "видеомонтаж",
    "монтаж видео",
    "видеоролик",
    "моушн",
    "анимация",
    "дипфейк",
    "reels",
    "shorts",
    "ютуб",
    "youtube",
    "подкаст",
  ],
  "analytics-data": [
    "ga4",
    "gtm",
    "google analytics",
    "метрика",
    "яндекс метрика",
    "дашборд",
    "bi",
    "metabase",
    "superset",
    "power bi",
    "looker",
    "парсинг",
    "скрапинг",
    "etl",
    "сбор данных",
  ],
  "nocode-lowcode": [
    "bubble",
    "flutterflow",
    "airtable",
    "softr",
    "glide",
    "nocode",
    "low-code",
    "no-code",
    "без кода",
  ],
  "devops-qa": [
    "ci/cd",
    "github actions",
    "gitlab ci",
    "docker",
    "kubernetes",
    "k8s",
    "terraform",
    "ansible",
    "автотесты",
    "playwright",
    "cypress",
    "k6",
    "нагрузочное тестирование",
  ],
  "support-ops": [
    "хелпдеск",
    "техподдержка",
    "модерация",
    "поддержка пользователей",
    "zendesk",
    "intercom",
    "операционные задачи",
  ],
};

const ALL_DIGITAL_KEYWORDS = Object.values(CATEGORY_KEYWORDS).flat();

const STRONG_DEMAND = [
  "нужен",
  "нужна",
  "нужно",
  "требуется",
  "требуются",
  "ищу",
  "ищем",
  "хочу заказать",
  "планирую заказать",
  "нужен специалист",
  "ищу разработчика",
  "ищу исполнителя",
  "кто может сделать",
  "кто сделает",
  "подскажите кого",
  "закажу",
  "заказать",
  "сделать заказ",
  "оформить заказ",
];

const SUPPLY_OFFER = [
  "оказываю",
  "предлагаю",
  "мои услуги",
  "портфолио",
  "опыт работы",
  "готов выполнить",
  "прайс",
  "тариф",
  "партнер по привлечению",
];

const SUPPLY_GENERIC = [
  "делаю",
  "сделаю",
  "разрабатываю",
  "создаю",
  "строю",
  "настрою",
  "напишу",
  "спроектирую",
  "фрилансер",
  "исполнитель",
  "студия",
  "агентство",
  "цена",
  "стоимость",
  "бюджет от",
  "от 5000",
  "от 10000",
  "пакет",
  "под ключ",
];

const WORK_SEEKING = [
  "ищу работу",
  "ищу подработку",
  "ищу проект",
  "ищу заказчик",
  "ищу клиента",
  "ищу заказы",
  "хочу работать",
  "доступен для",
  "открыт для предложений",
  "резюме",
  "cv",
  "портфолио",
  "junior",
  "middle",
  "senior",
  "team lead",
  "тимлид",
  "вакансия",
  "требуется сотрудник",
  "набираем в команду",
];

const COURSES = [
  "курс",
  "обучение",
  "урок",
  "марафон",
  "интенсив",
  "научу",
  "преподаю",
  "ментор",
  "куратор",
  "школа",
  "академия",
  "сертификат",
  "диплом",
  "вебинар",
];

const PHYSICAL = [
  "ремонт квартир",
  "строительство",
  "электрик",
  "сантехник",
  "переезд",
  "грузчики",
  "клининг",
  "уборка",
  "няня",
  "сиделка",
  "водитель",
  "курьер",
  "доставка",
  "перевозка",
  "мебель",
  "двери",
  "окна",
  "потолки",
  "плитка",
  "автомойка",
  "автоподбор",
  "шиномонтаж",
  "автосервис",
  "сто",
  "гараж",
  "недвижимость",
  "аренда",
  "сдам",
  "сдаю",
  "продам",
  "интерьер",
  "могил",
  "памятник",
  "надгробие",
  "квартир",
];

const SPAM = [
  "перейти по ссылке",
  "оставить отзыв",
  "оставить отзывы",
  "публикация отзывов",
  "накрутк",
  "отзывы на заказ",
];

const VOWEL_ENDINGS = ["а", "я", "о", "е", "у", "ю", "ы", "и", "э"];

const CYRILLIC_ENDINGS = [
  "",
  "а",
  "я",
  "у",
  "ю",
  "е",
  "о",
  "ы",
  "и",
  "ой",
  "ей",
  "ом",
  "ем",
  "ам",
  "ям",
  "ах",
  "ях",
  "ов",
  "ев",
  "ий",
  "ый",
  "ая",
  "ое",
  "ые",
  "ие",
  "ую",
  "юю",
  "ого",
  "его",
  "ому",
  "ему",
  "ыми",
  "ими",
  "ут",
  "ют",
  "ат",
  "ят",
  "ет",
  "ер",
  "ера",
  "еру",
  "ером",
  "еры",
  "еров",
  "ерам",
  "ерах",
];

const KEYWORD_REGEX_CACHE = new Map<string, RegExp[]>();
const LATIN_OR_DIGIT = /[\p{Script=Latin}\p{N}]/u;
const CYRILLIC_KEYWORD = /^[а-яё\s-]+$/iu;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keywordRegexes(keyword: string): RegExp[] {
  const normalized = normalize(keyword);
  const cached = KEYWORD_REGEX_CACHE.get(normalized);
  if (cached) return cached;

  const regexes: RegExp[] = [];
  if (CYRILLIC_KEYWORD.test(normalized) && !LATIN_OR_DIGIT.test(normalized)) {
    const forms = new Set<string>([normalized]);
    const last = normalized[normalized.length - 1];
    if (VOWEL_ENDINGS.includes(last)) forms.add(normalized.slice(0, -1));

    const endings = CYRILLIC_ENDINGS.map(escapeRegex).join("|");
    for (const form of forms) {
      regexes.push(
        new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegex(form)}(?:${endings})(?=$|[^\\p{L}\\p{N}])`, "iu")
      );
    }
  } else {
    regexes.push(
      new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegex(normalized)}(?=$|[^\\p{L}\\p{N}])`, "iu")
    );
  }

  KEYWORD_REGEX_CACHE.set(normalized, regexes);
  return regexes;
}

function textVariants(text: string): string[] {
  const base = normalize(text);
  const spaced = base.replace(/[-–—/]/g, " ");
  return spaced === base ? [base] : [base, spaced];
}

function matchesKeyword(variants: string[], keyword: string): boolean {
  const regexes = keywordRegexes(keyword);
  for (const variant of variants) {
    for (const regex of regexes) {
      if (regex.test(variant)) return true;
    }
  }
  return false;
}

function countMatches(variants: string[], keywords: string[]): { count: number; matched: string[] } {
  const matched: string[] = [];
  for (const keyword of keywords) {
    if (matchesKeyword(variants, keyword)) matched.push(keyword);
  }
  return { count: matched.length, matched };
}

function keywordWeight(keyword: string): number {
  return keyword.length >= 6 ? 2 : 1;
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ёъь]/g, (char) => (char === "ё" ? "е" : ""))
    .trim();
}

function scoreCategory(variants: string[], slug: CategorySlug): number {
  let score = 0;
  for (const keyword of CATEGORY_KEYWORDS[slug]) {
    if (matchesKeyword(variants, keyword)) score += keywordWeight(keyword);
  }
  return score;
}

function detectCategoryIn(variants: string[]): CategorySlug | null {
  let bestSlug: CategorySlug | null = null;
  let bestScore = 0;

  for (const slug of CATEGORY_SLUGS) {
    const score = scoreCategory(variants, slug);
    if (score > bestScore) {
      bestScore = score;
      bestSlug = slug;
    }
  }

  return bestSlug;
}

export function detectCategory(text: string): CategorySlug | null {
  return detectCategoryIn(textVariants(text));
}

export function extractBudget(text: string): { min: number | null; max: number | null; text: string | null } {
  const patterns = [
    /(\d[\d\s]*)\s*[-–—]\s*(\d[\d\s]*)\s*(?:руб|₽|р\.)/i,
    /от\s+(\d[\d\s]*)\s*(?:руб|₽|р\.)/i,
    /до\s+(\d[\d\s]*)\s*(?:руб|₽|р\.)/i,
    /бюджет[:\s]+(\d[\d\s]*)\s*[-–—]?\s*(\d[\d\s]*)?\s*(?:руб|₽|р\.)?/i,
    /(\d[\d\s]*)\s*(?:руб|₽|р\.)/i,
    /\$(\d[\d\s]*)\s*[-–—]?\s*\$?(\d[\d\s]*)?/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const min = match[1] ? parseInt(match[1].replace(/\s/g, "")) : null;
      const max = match[2] ? parseInt(match[2].replace(/\s/g, "")) : min;
      return { min, max, text: match[0] };
    }
  }
  return { min: null, max: null, text: null };
}

const SKILL_KEYWORDS = [
  "react",
  "vue",
  "angular",
  "svelte",
  "next.js",
  "nuxt",
  "node.js",
  "python",
  "django",
  "fastapi",
  "flask",
  "go",
  "golang",
  "rust",
  "java",
  "spring",
  "kotlin",
  "php",
  "laravel",
  "symfony",
  "wordpress",
  "postgresql",
  "mysql",
  "mongodb",
  "redis",
  "clickhouse",
  "docker",
  "kubernetes",
  "aws",
  "gcp",
  "yandex cloud",
  "figma",
  "photoshop",
  "illustrator",
  "n8n",
  "make",
  "zapier",
  "airtable",
  "bubble",
  "flutterflow",
  "llm",
  "openai",
  "anthropic",
  "langchain",
  "rag",
  "ga4",
  "gtm",
  "metabase",
  "superset",
  "power bi",
];

export function extractSkills(text: string): string[] {
  const variants = textVariants(text);
  const skills: string[] = [];
  for (const keyword of SKILL_KEYWORDS) {
    if (matchesKeyword(variants, keyword)) skills.push(keyword);
  }
  return [...new Set(skills)];
}

export interface NormalizedPayloadFields {
  text: string;
  currency: string | null;
  language: string;
  published_at: string;
  skills: string[];
  budget_min: number | null;
  budget_max: number | null;
  budget_text: string | null;
  source_kind: string;
}

const API_SOURCE_KEYS = new Set(["freelancehunt", "vk", "freelancer", "hhru"]);

const CURRENCY_CODE_MAP: Record<string, string> = {
  RUB: "RUB",
  RUR: "RUB",
  "₽": "RUB",
  "РУБ": "RUB",
  "РУБЛЬ": "RUB",
  "РУБЛЕЙ": "RUB",
  "РУБЛЯ": "RUB",
  USD: "USD",
  "$": "USD",
  "ДОЛЛ": "USD",
  "ДОЛЛАР": "USD",
  "ДОЛЛАРОВ": "USD",
  EUR: "EUR",
  "€": "EUR",
  "ЕВРО": "EUR",
  UAH: "UAH",
  "₴": "UAH",
  "ГРН": "UAH",
  "ГРИВНА": "UAH",
  "ГРИВЕН": "UAH",
  PLN: "PLN",
  "ZŁ": "PLN",
  "ЗЛОТЫЙ": "PLN",
  "ЗЛОТЫХ": "PLN",
  KZT: "KZT",
  "₸": "KZT",
  "ТГ": "KZT",
  "ТЕНГЕ": "KZT",
};

const LANGUAGE_CODE_MAP: Record<string, string> = {
  uk: "uk",
  ua: "uk",
  ukr: "uk",
  ukrainian: "uk",
  "українська": "uk",
  "український": "uk",
  ru: "ru",
  rus: "ru",
  russian: "ru",
  "русский": "ru",
  "російська": "ru",
  en: "en",
  eng: "en",
  english: "en",
  "английский": "en",
};

interface BudgetAmounts {
  min: number | null;
  max: number | null;
  text: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asTrimmedString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function firstTrimmedString(...values: unknown[]): string {
  for (const value of values) {
    const text = asTrimmedString(value);
    if (text) return text;
  }
  return "";
}

function inferCurrencyFromText(text: string): string | null {
  if (!text) return null;
  const pattern =
    /(₽|\$|€|₴|₸)|(?<![\p{L}])(RUB|RUR|USD|EUR|UAH|PLN|KZT)(?![\p{L}])|(?<![\p{L}])(руб(?:лей|ля|ль|я)?\.?|грн\.?|тенге|доллар(?:ов)?|евро|злот(?:ый|ых)?)/iu;
  const match = text.match(pattern);
  if (!match) return null;
  const token = (match[1] ?? match[2] ?? match[3] ?? "").toUpperCase();
  if (!token) return null;
  if (token === "₽" || token.startsWith("РУБ") || token === "RUB" || token === "RUR") return "RUB";
  if (token === "$" || token.startsWith("ДОЛЛАР") || token === "USD") return "USD";
  if (token === "€" || token.startsWith("ЕВРО") || token === "EUR") return "EUR";
  if (token === "₴" || token.startsWith("ГРН") || token === "UAH") return "UAH";
  if (token.startsWith("ЗЛОТ") || token === "PLN") return "PLN";
  if (token === "₸" || token.startsWith("ТЕНГЕ") || token === "KZT") return "KZT";
  return null;
}

function normalizeCurrencyCode(raw: unknown): string | null {
  const value = asTrimmedString(raw);
  if (!value) return null;
  const upper = value.toUpperCase();
  const direct = CURRENCY_CODE_MAP[upper] ?? CURRENCY_CODE_MAP[upper.replace(/\.$/, "").trim()];
  if (direct) return direct;
  return inferCurrencyFromText(value);
}

function parseAmountToken(token: string): number | null {
  const cleaned = token.replace(/[\s\u00a0]/g, "");
  if (!cleaned) return null;
  let normalized = cleaned;
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/,/g, "");
  } else if (normalized.includes(",")) {
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(normalized)
      ? normalized.replace(/,/g, "")
      : normalized.replace(",", ".");
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function parseAmountNumbers(value: string): number[] {
  const matches = value.match(/-?\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?|-?\d+(?:[.,]\d+)?/g) ?? [];
  return matches
    .map(parseAmountToken)
    .filter((n): n is number => n !== null);
}

function parseAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const numbers = parseAmountNumbers(value);
    return numbers[0] ?? null;
  }
  return null;
}

function parseFirstAmount(record: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    if (!(key in record)) continue;
    const amount = parseAmount(record[key]);
    if (amount !== null) return amount;
  }
  return null;
}

function formatBudgetRange(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) return min === max ? String(min) : `${min} - ${max}`;
  if (min !== null) return String(min);
  if (max !== null) return String(max);
  return null;
}

function finalizeBudget(min: number | null, max: number | null, text: string | null): BudgetAmounts {
  let lo = min;
  let hi = max;
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  return { min: lo, max: hi, text: text || formatBudgetRange(lo, hi) };
}

function budgetAmountsFromValue(value: unknown, mode: "exact" | "limit"): BudgetAmounts | null {
  const record = asRecord(value);
  if (record) {
    const explicitText =
      firstTrimmedString(record.text, record.budget_text) || null;
    const min = parseFirstAmount(record, ["min", "from", "budget_min", "amount_min", "min_amount", "low"]);
    const max = parseFirstAmount(record, ["max", "to", "budget_max", "amount_max", "max_amount", "high"]);
    if (min !== null || max !== null) return finalizeBudget(min, max, explicitText);

    const amountRaw = record.amount ?? record.value ?? record.price;
    if (Array.isArray(amountRaw)) {
      const numbers = amountRaw
        .map(parseAmount)
        .filter((n): n is number => n !== null);
      if (numbers.length >= 2) return finalizeBudget(numbers[0], numbers[1], explicitText);
      if (numbers.length === 1) {
        return mode === "limit"
          ? finalizeBudget(null, numbers[0], explicitText)
          : finalizeBudget(numbers[0], numbers[0], explicitText);
      }
      return null;
    }
    const amount = parseAmount(amountRaw);
    if (amount !== null) {
      const text =
        explicitText ||
        (typeof amountRaw === "string" && amountRaw.trim() ? amountRaw.trim() : String(amount));
      return mode === "limit"
        ? finalizeBudget(null, amount, text)
        : finalizeBudget(amount, amount, text);
    }
    return null;
  }

  if (Array.isArray(value)) {
    const numbers = value
      .map(parseAmount)
      .filter((n): n is number => n !== null);
    if (numbers.length >= 2) return finalizeBudget(numbers[0], numbers[1], null);
    if (numbers.length === 1) {
      return mode === "limit"
        ? finalizeBudget(null, numbers[0], null)
        : finalizeBudget(numbers[0], numbers[0], null);
    }
    return null;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return mode === "limit"
      ? finalizeBudget(null, value, String(value))
      : finalizeBudget(value, value, String(value));
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const extracted = extractBudget(trimmed);
    if (extracted.min !== null || extracted.max !== null) {
      return finalizeBudget(extracted.min, extracted.max, extracted.text ?? trimmed);
    }
    const numbers = parseAmountNumbers(trimmed);
    if (numbers.length >= 2) return finalizeBudget(numbers[0], numbers[1], trimmed);
    if (numbers.length === 1) {
      return mode === "limit"
        ? finalizeBudget(null, numbers[0], trimmed)
        : finalizeBudget(numbers[0], numbers[0], trimmed);
    }
    return null;
  }

  return null;
}

function normalizeLanguage(raw: unknown, text: string): string {
  const value = asTrimmedString(raw).toLowerCase();
  if (value) {
    const primary = value.split(/[-_]/)[0]?.trim() ?? "";
    const normalized = LANGUAGE_CODE_MAP[primary] ?? LANGUAGE_CODE_MAP[value];
    if (normalized) return normalized;
  }
  if (/[іїєґ]/i.test(text)) return "uk";
  return "ru";
}

function validPublishedAt(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return Number.isNaN(Date.parse(trimmed)) ? null : trimmed;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return null;
}

function collectPayloadSkills(value: unknown): string[] {
  const skills: string[] = [];
  const push = (raw: unknown) => {
    const text = asTrimmedString(raw);
    if (text) skills.push(text);
  };
  if (Array.isArray(value)) {
    for (const item of value) {
      const record = asRecord(item);
      if (record) {
        push(firstTrimmedString(record.name, record.title, record.label, record.value));
      } else {
        push(item);
      }
    }
  } else if (typeof value === "string") {
    for (const part of value.split(/[;,]/)) push(part);
  } else {
    const record = asRecord(value);
    if (record) push(firstTrimmedString(record.name, record.title, record.label, record.value));
  }
  return skills;
}

function resolveSourceKey(payload: Record<string, unknown>, explicitSource?: string): string {
  const candidates: unknown[] = [
    explicitSource,
    payload.source_key,
    payload.source,
    payload.sourceKey,
  ];
  for (const candidate of candidates) {
    const record = asRecord(candidate);
    const text = record
      ? firstTrimmedString(record.key, record.name)
      : asTrimmedString(candidate);
    if (text) return text.toLowerCase();
  }
  return "";
}

export function normalizePayloadFields(
  payload: Record<string, unknown>,
  fetchedAt: string,
  source?: string,
): NormalizedPayloadFields {
  const data = asRecord(payload) ?? {};

  const title = firstTrimmedString(data.title, data.name);
  const description = asTrimmedString(data.description);
  const text = (
    title && description
      ? `${title}\n${description}`
      : firstTrimmedString(data.text, data.raw_text, description, title)
  ).trim();

  const budgetRecord = asRecord(data.budget);
  const salaryRecord = asRecord(data.salary);
  const priceLimitRecord = asRecord(data.priceLimit) ?? asRecord(data.price_limit);
  const priceRecord = asRecord(data.price);
  const explicitBudgetText =
    firstTrimmedString(data.budget_text, budgetRecord?.text, budgetRecord?.budget_text) || null;

  let budget: BudgetAmounts | null = null;

  if (data.budget !== undefined) {
    budget = budgetAmountsFromValue(data.budget, "exact");
  }

  if (!budget) {
    const explicitMin = parseAmount(data.budget_min ?? data.budgetMin);
    const explicitMax = parseAmount(data.budget_max ?? data.budgetMax);
    if (explicitMin !== null || explicitMax !== null) {
      budget = finalizeBudget(explicitMin, explicitMax, explicitBudgetText);
    }
  }

  if (!budget && data.priceLimit !== undefined) {
    budget = budgetAmountsFromValue(data.priceLimit, "limit");
  }
  if (!budget && data.price_limit !== undefined) {
    budget = budgetAmountsFromValue(data.price_limit, "limit");
  }
  if (!budget && data.salary !== undefined) {
    budget = budgetAmountsFromValue(data.salary, "exact");
  }
  if (!budget && explicitBudgetText) {
    const extracted = extractBudget(explicitBudgetText);
    if (extracted.min !== null || extracted.max !== null) {
      budget = finalizeBudget(extracted.min, extracted.max, explicitBudgetText);
    } else {
      const numbers = parseAmountNumbers(explicitBudgetText);
      if (numbers.length >= 2) {
        budget = finalizeBudget(numbers[0], numbers[1], explicitBudgetText);
      } else if (numbers.length === 1) {
        budget = finalizeBudget(numbers[0], numbers[0], explicitBudgetText);
      }
    }
  }
  if (!budget && data.price !== undefined) {
    budget = budgetAmountsFromValue(data.price, "exact");
  }
  if (!budget) {
    const extracted = extractBudget(text);
    budget = { min: extracted.min, max: extracted.max, text: extracted.text };
  }

  const budgetText = explicitBudgetText || budget.text || null;

  const structuredBudgetString = [data.budget, data.priceLimit, data.price_limit, data.price]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .find(Boolean) ?? "";
  const currency =
    normalizeCurrencyCode(budgetRecord?.currency) ??
    normalizeCurrencyCode(data.currency) ??
    normalizeCurrencyCode(salaryRecord?.currency) ??
    normalizeCurrencyCode(priceLimitRecord?.currency) ??
    normalizeCurrencyCode(priceRecord?.currency) ??
    inferCurrencyFromText(structuredBudgetString) ??
    inferCurrencyFromText(text) ??
    inferCurrencyFromText(explicitBudgetText ?? "") ??
    null;

  const language = normalizeLanguage(data.language, text);

  const fetchedAtValue = asTrimmedString(fetchedAt);
  const published_at =
    validPublishedAt(data.published_at) ??
    (fetchedAtValue || new Date().toISOString());

  const skills: string[] = [];
  const seenSkills = new Set<string>();
  for (const skill of [
    ...collectPayloadSkills(data.skills),
    ...collectPayloadSkills(data.key_skills),
    ...extractSkills(text),
  ]) {
    const key = skill.toLowerCase();
    if (!key || seenSkills.has(key)) continue;
    seenSkills.add(key);
    skills.push(skill);
  }

  const sourceKey = resolveSourceKey(data, source);
  let source_kind = sourceKey === "telegram" ? "telegram" : "web";
  if (API_SOURCE_KEYS.has(sourceKey)) {
    source_kind = "api";
  } else if (!sourceKey) {
    const declaredKind = asTrimmedString(data.source_kind).toLowerCase();
    if (declaredKind === "api" || declaredKind === "web") source_kind = declaredKind;
  }

  return {
    text,
    currency,
    language,
    published_at,
    skills,
    budget_min: budget.min,
    budget_max: budget.max,
    budget_text: budgetText,
    source_kind,
  };
}

export interface ClassifyResult {
  isDigitalDemand: boolean;
  confidence: number;
  reason: string;
  category: CategorySlug | null;
  matchedDigital: string[];
  matchedExclude: string[];
}

export function classifyItem(input: { source: string; text: string }): ClassifyResult {
  const variants = textVariants(input.text);

  const digital = countMatches(variants, ALL_DIGITAL_KEYWORDS);
  const strongDemand = countMatches(variants, STRONG_DEMAND);
  const supplyOffer = countMatches(variants, SUPPLY_OFFER);
  const supplyGeneric = countMatches(variants, SUPPLY_GENERIC);
  const workSeeking = countMatches(variants, WORK_SEEKING);
  const courses = countMatches(variants, COURSES);
  const physical = countMatches(variants, PHYSICAL);
  const spam = countMatches(variants, SPAM);

  const digitalContextScore = digital.count * 2;
  const matchedDigital = [...strongDemand.matched, ...digital.matched];
  const matchedExclude = [
    ...supplyOffer.matched,
    ...supplyGeneric.matched,
    ...workSeeking.matched,
    ...courses.matched,
    ...physical.matched,
    ...spam.matched,
  ];

  const isBoard = isProjectBoardSource(input.source);
  const excludeScore = isBoard
    ? supplyOffer.count * 3 + workSeeking.count * 6 + courses.count * 3 + physical.count * 4 + spam.count * 5
    : (supplyOffer.count + supplyGeneric.count) * 3 +
      workSeeking.count * 6 +
      courses.count * 3 +
      physical.count * 4 +
      spam.count * 5;

  if (isBoard) {
    if (digitalContextScore > 0 && excludeScore < digitalContextScore) {
      return {
        isDigitalDemand: true,
        confidence: Math.min(0.95, 0.8 + (digitalContextScore - excludeScore) * 0.02),
        reason: `Board demand with digital context: ${matchedDigital.slice(0, 5).join(", ")}`,
        category: detectCategoryIn(variants),
        matchedDigital,
        matchedExclude,
      };
    }
    return {
      isDigitalDemand: false,
      confidence: Math.max(0.05, 0.5 - (digitalContextScore - excludeScore) * 0.05),
      reason:
        digitalContextScore > 0
          ? `Excluded (supply dominant): ${matchedExclude.slice(0, 5).join(", ")}`
          : `No digital context: ${matchedExclude.slice(0, 5).join(", ") || "no digital keywords"}`,
      category: null,
      matchedDigital,
      matchedExclude,
    };
  }

  const demandScore = strongDemand.count * 3 + digitalContextScore;
  const isStrongDemand = strongDemand.count > 0;
  const excluded = excludeScore >= demandScore;

  if (digitalContextScore > 0 && isStrongDemand && !excluded) {
    return {
      isDigitalDemand: true,
      confidence: Math.min(0.95, 0.5 + (demandScore - excludeScore) * 0.05),
      reason: `Digital demand: ${matchedDigital.slice(0, 5).join(", ")}`,
      category: detectCategoryIn(variants),
      matchedDigital,
      matchedExclude,
    };
  }

  let reason: string;
  if (digitalContextScore === 0) {
    reason = `No digital context: ${matchedExclude.slice(0, 5).join(", ") || "no digital keywords"}`;
  } else if (!isStrongDemand) {
    reason = `No demand signal: ${matchedExclude.slice(0, 5).join(", ")}`;
  } else {
    reason = `Excluded (supply dominant): ${matchedExclude.slice(0, 5).join(", ")}`;
  }

  return {
    isDigitalDemand: false,
    confidence: Math.max(0.05, 0.5 - (demandScore - excludeScore) * 0.05),
    reason,
    category: null,
    matchedDigital,
    matchedExclude,
  };
}
