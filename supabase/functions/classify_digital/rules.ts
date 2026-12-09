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
  "авто",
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
