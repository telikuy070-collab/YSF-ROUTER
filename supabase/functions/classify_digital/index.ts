import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

// Digital demand classifier - rules-based with optional LLM hook
// Categories: websites, bots, AI/automation, CRM/integrations, design/UX, marketing/performance, SEO, content/video, analytics, no-code, DevOps/QA, support
// Excludes: "ищу работу", "оказываю услуги", courses, sales, physical/local services

const PROJECT_BOARD_SOURCES = new Set(["flru", "kwork", "habr_freelance", "weblancer", "freelancehunt"]);

const DIGITAL_DEMAND_KEYWORDS = {
  // Strong demand signals
  strong: [
    "нужен", "нужна", "нужно", "требуется", "требуются",
    "ищу", "ищем", "хочу заказать", "планирую заказать",
    "нужен специалист", "ищу разработчика", "ищу исполнителя",
    "кто может сделать", "кто сделает", "подскажите кого",
    "закажу", "заказать", "сделать заказ", "оформить заказ",
  ],
  // Digital service context
  digitalContext: [
    // Web
    "сайт", "веб-сайт", "лендинг", "landing", "веб-приложение", "web app",
    "интернет-магазин", "e-commerce", "маркетплейс", "админка", "панель управления",
    "дашборд", "dashboard", "личный кабинет", "каталог", "корзина",
    // Bots
    "бот", "telegram bot", "тг-бот", "телеграм бот", "mini app", "мини-апп",
    "web app телеграм", "telegram webapp",
    // AI/Automation
    "llm", "rag", "чат-бот с ии", "ии-агент", "ai agent", "автоматизация",
    "n8n", "make.com", "zapier", "workflow", "интеграция ии",
    // CRM
    "битрикс24", "bitrix24", "amocrm", "kommo", "crm", "настройка crm",
    "вебхук", "webhook", "api интеграция", "виджет crm",
    // Design
    "ui/ux", "дизайн", "прототип", "фигма", "figma", "дизайн-система",
    "ui kit", "юзабилити", "usability", "исследование пользователей",
    // Marketing
    "таргет", "таргетинг", "контекст", "яндекс директ", "вк реклама",
    "smm", "контент-маркетинг", "email-маркетинг", "пуш-уведомления",
    "кро", "a/b тест", "аб тест", "оптимизация конверсии",
    // SEO
    "seo", "ссылки", "линкбилдинг", "технический аудит", "кластеризация",
    "семантическое ядро", "ееат", "e-e-a-t",
    // Content/Video
    "копирайтинг", "рерайт", "статьи", "контент", "видеомонтаж",
    "моушн", "reels", "shorts", "ютуб", "youtube", "подкаст",
    // Analytics
    "ga4", "gtm", "google analytics", "метрика", "яндекс метрика",
    "дашборд", "bi", "metabase", "superset", "power bi", "looker",
    "парсинг", "скрапинг", "etl", "сбор данных",
    // No-code
    "bubble", "flutterflow", "airtable", "softr", "glide", "nocode",
    "low-code", "no-code", "без кода",
    // DevOps/QA
    "ci/cd", "github actions", "gitlab ci", "docker", "kubernetes", "k8s",
    "terraform", "ansible", "автотесты", "playwright", "cypress", "k6",
    "нагрузочное тестирование",
    // Support
    "хелпдеск", "техподдержка", "модерация", "поддержка пользователей",
    "zendesk", "intercom", "операционные задачи",
  ],
  // Supply/exclude signals
  supply: [
    "оказываю", "предлагаю", "делаю", "сделаю", "разрабатываю",
    "создаю", "строю", "настрою", "напишу", "спроектирую",
    "мои услуги", "портфолио", "опыт работы", "готов выполнить",
    "фрилансер", "исполнитель", "команда", "студия", "агентство",
    "цена", "стоимость", "бюджет от", "от 5000", "от 10000",
    "прайс", "тариф", "пакет", "под ключ",
  ],
  workSeeking: [
    "ищу работу", "ищу подработку", "ищу проект", "ищу заказчик",
    "ищу клиента", "ищу заказы", "хочу работать", "доступен для",
    "открыт для предложений", "резюме", "cv", "портфолио",
    "junior", "middle", "senior", "team lead", "тимлид",
    "вакансия", "требуется сотрудник", "набираем в команду",
  ],
  courses: [
    "курс", "обучение", "урок", "марафон", "интенсив",
    "научу", "преподаю", "ментор", "куратор", "школа",
    "академия", "сертификат", "диплом", "вебинар",
  ],
  physical: [
    "ремонт квартир", "строительство", "электрик", "сантехник",
    "переезд", "грузчики", "клининг", "уборка", "няня",
    "сиделка", "водитель", "курьер", "доставка", "перевозка",
    "мебель", "двери", "окна", "потолки", "плитка",
    "авто", "шиномонтаж", "автосервис", "сто", "гараж",
    "недвижимость", "аренда", "сдам", "сдаю", "продам",
  ],
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/[ёъь]/g, (c) => (c === "ё" ? "е" : "")).trim();
}

function scoreText(text: string): { isDigitalDemand: boolean; confidence: number; reason: string; matchedDigital: string[]; matchedExclude: string[] } {
  const normalized = normalize(text);
  const words = normalized.split(/\s+/);
  
  let demandScore = 0;
  let excludeScore = 0;
  const matchedDigital: string[] = [];
  const matchedExclude: string[] = [];

  // Check strong demand signals
  for (const kw of DIGITAL_DEMAND_KEYWORDS.strong) {
    if (normalized.includes(kw)) {
      demandScore += 3;
      matchedDigital.push(kw);
    }
  }

  // Check digital context
  for (const kw of DIGITAL_DEMAND_KEYWORDS.digitalContext) {
    if (normalized.includes(kw)) {
      demandScore += 2;
      matchedDigital.push(kw);
    }
  }

  // Check supply signals
  for (const kw of DIGITAL_DEMAND_KEYWORDS.supply) {
    if (normalized.includes(kw)) {
      excludeScore += 3;
      matchedExclude.push(kw);
    }
  }

  // Check work seeking
  for (const kw of DIGITAL_DEMAND_KEYWORDS.workSeeking) {
    if (normalized.includes(kw)) {
      excludeScore += 4;
      matchedExclude.push(kw);
    }
  }

  // Check courses
  for (const kw of DIGITAL_DEMAND_KEYWORDS.courses) {
    if (normalized.includes(kw)) {
      excludeScore += 3;
      matchedExclude.push(kw);
    }
  }

  // Check physical/local
  for (const kw of DIGITAL_DEMAND_KEYWORDS.physical) {
    if (normalized.includes(kw)) {
      excludeScore += 4;
      matchedExclude.push(kw);
    }
  }

  // Must have at least one digital context keyword
  const hasDigitalContext = matchedDigital.some(kw => DIGITAL_DEMAND_KEYWORDS.digitalContext.includes(kw));
  const hasStrongDemand = matchedDigital.some(kw => DIGITAL_DEMAND_KEYWORDS.strong.includes(kw));

  const isDigitalDemand = hasDigitalContext && hasStrongDemand && excludeScore < demandScore;
  
  const confidence = isDigitalDemand 
    ? Math.min(0.95, 0.5 + (demandScore - excludeScore) * 0.05)
    : Math.max(0.05, 0.5 - (demandScore - excludeScore) * 0.05);

  const reason = isDigitalDemand
    ? `Digital demand: ${matchedDigital.slice(0, 5).join(", ")}`
    : `Excluded: ${matchedExclude.slice(0, 5).join(", ") || "no digital demand signals"}`;

  return { isDigitalDemand, confidence, reason, matchedDigital, matchedExclude };
}

function extractBudget(text: string): { min: number | null; max: number | null; text: string | null } {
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

function extractSkills(text: string): string[] {
  const skills: string[] = [];
  const techKeywords = [
    "react", "vue", "angular", "svelte", "next.js", "nuxt",
    "node.js", "python", "django", "fastapi", "flask",
    "go", "golang", "rust", "java", "spring", "kotlin",
    "php", "laravel", "symfony", "wordpress",
    "postgresql", "mysql", "mongodb", "redis", "clickhouse",
    "docker", "kubernetes", "aws", "gcp", "yandex cloud",
    "figma", "figma", "photoshop", "illustrator",
    "n8n", "make", "zapier", "airtable", "bubble", "flutterflow",
    "llm", "openai", "anthropic", "langchain", "rag",
    "ga4", "gtm", "metabase", "superset", "power bi",
  ];
  
  const normalized = normalize(text);
  for (const kw of techKeywords) {
    if (normalized.includes(kw)) skills.push(kw);
  }
  return [...new Set(skills)];
}

function detectCategory(text: string): string | null {
  const normalized = normalize(text);
  const categoryMap: Record<string, string[]> = {
    "web-dev": ["сайт", "веб-сайт", "лендинг", "landing", "веб-приложение", "web app", "интернет-магазин", "e-commerce", "маркетплейс", "админка", "панель управления", "дашборд", "dashboard", "личный кабинет", "каталог"],
    "bots-telegram": ["бот", "telegram bot", "тг-бот", "телеграм бот", "mini app", "мини-апп", "web app телеграм", "telegram webapp"],
    "ai-automation": ["llm", "rag", "чат-бот с ии", "ии-агент", "ai agent", "автоматизация", "n8n", "make.com", "zapier", "workflow", "интеграция ии"],
    "crm-integrations": ["битрикс24", "bitrix24", "amocrm", "kommo", "crm", "настройка crm", "вебхук", "webhook", "api интеграция", "виджет crm"],
    "design-ux": ["ui/ux", "дизайн", "прототип", "фигма", "figma", "дизайн-система", "ui kit", "юзабилити", "usability", "исследование пользователей"],
    "marketing-performance": ["таргет", "таргетинг", "контекст", "яндекс директ", "вк реклама", "smm", "контент-маркетинг", "email-маркетинг", "пуш-уведомления", "кро", "a/b тест", "аб тест", "оптимизация конверсии"],
    "seo": ["seo", "ссылки", "линкбилдинг", "технический аудит", "кластеризация", "семантическое ядро", "ееат", "e-e-a-t"],
    "content-video": ["копирайтинг", "рерайт", "статьи", "контент", "видеомонтаж", "моушн", "reels", "shorts", "ютуб", "youtube", "подкаст"],
    "analytics-data": ["ga4", "gtm", "google analytics", "метрика", "яндекс метрика", "дашборд", "bi", "metabase", "superset", "power bi", "looker", "парсинг", "скрапинг", "etl", "сбор данных"],
    "nocode-lowcode": ["bubble", "flutterflow", "airtable", "softr", "glide", "nocode", "low-code", "no-code", "без кода"],
    "devops-qa": ["ci/cd", "github actions", "gitlab ci", "docker", "kubernetes", "k8s", "terraform", "ansible", "автотесты", "playwright", "cypress", "k6", "нагрузочное тестирование"],
    "support-ops": ["хелпдеск", "техподдержка", "модерация", "поддержка пользователей", "zendesk", "intercom", "операционные задачи"],
  };

  for (const [slug, keywords] of Object.entries(categoryMap)) {
    for (const kw of keywords) {
      if (normalized.includes(kw)) return slug;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const { data: rawItems, error: rawErr } = await supabase
      .from("raw_items")
      .select("id, source, source_id, url, payload, fetched_at")
      .is("processed_at", null)
      .limit(200);

    if (rawErr) return error(rawErr.message, 500);
    if (!rawItems || rawItems.length === 0) return json({ processed: 0 });

    let processed = 0;
    let qualified = 0;
    let rejected = 0;

    for (const item of rawItems) {
      const text = String(item.payload?.text || item.payload?.description || item.payload?.title || "");
      if (!text || text.length < 20) {
        await supabase.from("raw_items").update({ processed_at: new Date().toISOString() }).eq("id", item.id);
        rejected++;
        continue;
      }

      const classification = scoreText(text);
      const isProjectBoard = PROJECT_BOARD_SOURCES.has(item.source);
      const boardDemand =
        isProjectBoard &&
        text.length > 10 &&
        !/(ищу работу|ищу подработку|оказываю услуги|предлагаю услуги|продаю курс|обучение профессии)/i.test(text);
      const isDigitalDemand = isProjectBoard ? boardDemand : classification.isDigitalDemand;
      const intentConfidence = isProjectBoard
        ? Math.max(0.8, classification.confidence)
        : classification.confidence;
      const budget = extractBudget(text);
      const skills = extractSkills(text);
      const categorySlug = detectCategory(text);
      const isRemote = true; // Digital services are remote by default

      // Get digital_category_id
      let digitalCategoryId: number | null = null;
      if (categorySlug) {
        const { data: cat } = await supabase
          .from("digital_categories")
          .select("id")
          .eq("slug", categorySlug)
          .maybeSingle();
        digitalCategoryId = cat?.id ?? null;
      }

      // Determine source_kind
      let sourceKind = "web";
      if (item.source === "telegram") sourceKind = "telegram";
      else if (item.source === "hhru") sourceKind = "api";

      // Create or update lead
      const contentHash = await sha256(text + item.source);
      const status = isDigitalDemand && intentConfidence >= 0.7 ? "qualified" :
                     isDigitalDemand ? "needs_review" : "archived";

      let legacyListingId: string | null = null;
      if (isDigitalDemand && item.url) {
        const { data: legacy } = await supabase
          .from("listings")
          .upsert(
            {
              type: "demand",
              source: item.source,
              url: item.url,
              content_hash: contentHash,
              raw_text: text,
              category_id: null,
              region_id: null,
              city: null,
              district: null,
              is_nearby: false,
              is_remote: true,
              published_at: new Date().toISOString(),
              time_source: "imported",
              status: "active",
              raw: item.payload,
            },
            { onConflict: "url" }
          )
          .select("id")
          .single();
        legacyListingId = legacy?.id ?? null;
      }

      const { error: leadErr } = await supabase
        .from("leads")
        .upsert({
          legacy_listing_id: legacyListingId,
          source: item.source,
          source_id: item.source_id,
          url: item.url,
          intent: isDigitalDemand ? "demand" : "supply",
          intent_confidence: intentConfidence,
          digital_category_id: digitalCategoryId,
          country: null, // Could be enhanced with geo detection
          language: "ru",
          currency: budget.text?.includes("$") ? "USD" : "RUB",
          budget_min: budget.min,
          budget_max: budget.max,
          budget_text: budget.text,
          is_remote: isRemote,
          skills,
          source_kind: sourceKind,
          summary: text.slice(0, 300),
          ai_confidence: intentConfidence,
          ai_reason: isProjectBoard ? "Project board demand" : classification.reason,
          raw_text: text,
          status,
          score: isDigitalDemand ? Math.round(intentConfidence * 100) : 0,
          classifier_version: isProjectBoard ? "digital-board-v1" : "digital-rules-v1",
          updated_at: new Date().toISOString(),
        }, { onConflict: "source,source_id" });

      if (leadErr) {
        console.error(`lead upsert error for ${item.source_id}:`, leadErr.message);
      } else {
        if (isDigitalDemand) qualified++; else rejected++;
      }

      await supabase.from("raw_items").update({ processed_at: new Date().toISOString() }).eq("id", item.id);
      processed++;
    }

    return json({ processed, qualified, rejected });
  });
});