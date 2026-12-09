import { describe, expect, it } from "vitest";
import {
  classifyItem,
  extractBudget,
  extractSkills,
  detectCategory,
  isProjectBoardSource,
  normalizePayloadFields,
  CATEGORY_SLUGS,
} from "../../supabase/functions/classify_digital/rules";

describe("digital demand classifier rules", () => {
  it("rejects non-digital board posting: ensemble dance", () => {
    const result = classifyItem({ source: "flru", text: 'Финальный танец ансамбля "ЖЕШУВ".' });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("rejects non-digital board posting: ventilated facade designer", () => {
    const result = classifyItem({ source: "flru", text: "Проектировщик навесных вентилируемых фасадов (НВФ)" });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("rejects non-digital board posting: collector unit design", () => {
    const result = classifyItem({ source: "flru", text: "Проектирование коллекторного узла в квартире" });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("rejects non-digital telegram: electrician search", () => {
    const result = classifyItem({ source: "telegram", text: "Ищу электрика, проводка" });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("accepts telegram bot demand", () => {
    const result = classifyItem({ source: "telegram", text: "Нужен Telegram-бот для приёма заявок" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("bots-telegram");
  });

  it("accepts landing page demand", () => {
    const result = classifyItem({ source: "telegram", text: "Нужен лендинг для стоматологии" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("web-dev");
  });

  it("accepts analytics setup on board", () => {
    const result = classifyItem({ source: "flru", text: "Настроить GA4 и GTM, собрать дашборд в Metabase" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("analytics-data");
  });

  it("accepts CRM integration on board", () => {
    const result = classifyItem({ source: "flru", text: "Настроить amoCRM и интеграцию с сайтом" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("crm-integrations");
  });

  it("rejects supply offer: CRM setup services", () => {
    const result = classifyItem({ source: "flru", text: "Оказываю услуги по настройке CRM, недорого" });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("rejects work seeking: frontend developer", () => {
    const result = classifyItem({ source: "flru", text: "Ищу работу frontend разработчика" });
    expect(result.isDigitalDemand).toBe(false);
    expect(result.category).toBeNull();
  });

  it("accepts video editing on board", () => {
    const result = classifyItem({ source: "flru", text: "Смонтировать видео для YouTube" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("content-video");
  });

  it("extracts budget range", () => {
    const result = extractBudget("Бюджет: 30 000 - 50 000 руб.");
    expect(result.min).toBe(30000);
    expect(result.max).toBe(50000);
  });

  it("extracts skills without duplicates", () => {
    const skills = extractSkills("React, Figma, Node.js, Figma, Python");
    expect(skills).toContain("react");
    expect(skills).toContain("figma");
    expect(skills).toContain("node.js");
    expect(skills).toContain("python");
    expect(skills.filter(s => s === "figma").length).toBe(1);
  });

  it("detects all category slugs", () => {
    expect(CATEGORY_SLUGS.length).toBe(12);
    expect(CATEGORY_SLUGS).toContain("web-dev");
    expect(CATEGORY_SLUGS).toContain("bots-telegram");
    expect(CATEGORY_SLUGS).toContain("ai-automation");
    expect(CATEGORY_SLUGS).toContain("crm-integrations");
    expect(CATEGORY_SLUGS).toContain("design-ux");
    expect(CATEGORY_SLUGS).toContain("marketing-performance");
    expect(CATEGORY_SLUGS).toContain("seo");
    expect(CATEGORY_SLUGS).toContain("content-video");
    expect(CATEGORY_SLUGS).toContain("analytics-data");
    expect(CATEGORY_SLUGS).toContain("nocode-lowcode");
    expect(CATEGORY_SLUGS).toContain("devops-qa");
    expect(CATEGORY_SLUGS).toContain("support-ops");
  });

  it("detectCategory returns correct slugs for known keywords", () => {
    expect(detectCategory("Нужен лендинг")).toBe("web-dev");
    expect(detectCategory("Telegram бот")).toBe("bots-telegram");
    expect(detectCategory("Настроить CRM")).toBe("crm-integrations");
    expect(detectCategory("Дизайн в Figma")).toBe("design-ux");
    expect(detectCategory("Настроить таргет")).toBe("marketing-performance");
    expect(detectCategory("SEO аудит")).toBe("seo");
    expect(detectCategory("Видеомонтаж для YouTube")).toBe("content-video");
    expect(detectCategory("GA4 GTM дашборд")).toBe("analytics-data");
    expect(detectCategory("Bubble приложение")).toBe("nocode-lowcode");
    expect(detectCategory("Docker Kubernetes CI")).toBe("devops-qa");
    expect(detectCategory("Техподдержка пользователей")).toBe("support-ops");
    expect(detectCategory("AI автоматизация n8n")).toBe("ai-automation");
  });

  it("detectCategory returns null for non-digital text", () => {
    expect(detectCategory("Ремонт квартир")).toBeNull();
    expect(detectCategory("Ищу работу")).toBeNull();
  });

  it("keeps Russian inflection on board titles", () => {
    const site = classifyItem({ source: "flru", text: "Разработка сайта под ключ" });
    expect(site.isDigitalDemand).toBe(true);
    expect(site.category).toBe("web-dev");

    const bot = classifyItem({ source: "flru", text: "Создать телеграм-бота для магазина" });
    expect(bot.isDigitalDemand).toBe(true);
    expect(bot.category).toBe("bots-telegram");

    const metrics = classifyItem({ source: "flru", text: "Настроить метрику и цели" });
    expect(metrics.isDigitalDemand).toBe(true);
    expect(metrics.category).toBe("analytics-data");
  });

  it("does not confuse automation with the physical 'авто' signal", () => {
    const result = classifyItem({ source: "flru", text: "Автоматизация записи клиентов" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("ai-automation");
  });

  it("rejects interior design and courses on boards", () => {
    expect(classifyItem({ source: "flru", text: "Дизайн интерьера квартиры" }).isDigitalDemand).toBe(false);
    expect(classifyItem({ source: "flru", text: "Курсы по Python для начинающих" }).isDigitalDemand).toBe(false);
  });

  it("accepts inflected designer demand on telegram", () => {
    const result = classifyItem({ source: "telegram", text: "Ищу дизайнера интерфейса" });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("design-ux");
  });

  it("keeps digital marketing for car dealers", () => {
    const result = classifyItem({
      source: "flru",
      text: "Настройка Яндекс Директа для квиза по новым авто",
    });
    expect(result.isDigitalDemand).toBe(true);
    expect(result.category).toBe("marketing-performance");
  });

  it("accepts agency and studio seeking demand on boards", () => {
    const smm = classifyItem({ source: "flru", text: "Ищем SMM-команду / агентство для автосалона" });
    expect(smm.isDigitalDemand).toBe(true);
    expect(smm.category).toBe("marketing-performance");

    const dev = classifyItem({ source: "flru", text: "Ищем разработчиков / мини-студию (1С-Битрикс, Laravel, WP)" });
    expect(dev.isDigitalDemand).toBe(true);
    expect(dev.category).toBe("web-dev");
  });

  it("rejects physical design disguised as digital", () => {
    expect(classifyItem({ source: "flru", text: "Оформление могилы (дизайн памятника и надгробия)" }).isDigitalDemand).toBe(false);
    expect(classifyItem({ source: "flru", text: "Дизайн-проект квартиры" }).isDigitalDemand).toBe(false);
  });

  it("accepts mobile, ERP, branding and promotion demand", () => {
    expect(classifyItem({ source: "flru", text: "Разработка iOS приложения" }).isDigitalDemand).toBe(true);
    expect(classifyItem({ source: "flru", text: "Нужно доработать и внедрить ERPNext" }).category).toBe("crm-integrations");
    expect(classifyItem({ source: "flru", text: "Разработка логотипа и фирменного стиля" }).category).toBe("design-ux");
    expect(classifyItem({ source: "flru", text: "Продвижение в интернете SaaS продукта" }).category).toBe("seo");
  });

  it("rejects spam disguised with digital keywords", () => {
    expect(classifyItem({ source: "flru", text: "Перейти по ссылке на Маркет" }).isDigitalDemand).toBe(false);
    expect(classifyItem({ source: "flru", text: "Оставить отличный отзыв магазину в интернете" }).isDigitalDemand).toBe(false);
  });

  it("categorizes Cyrillic 3d modeling", () => {
    expect(classifyItem({ source: "flru", text: "3д модель оборудования с анимацией" }).category).toBe("design-ux");
  });

  it("includes freelance_ru as a project board source, but not vk or freelancer", () => {
    expect(isProjectBoardSource("freelance_ru")).toBe(true);
    expect(isProjectBoardSource("vk")).toBe(false);
    expect(isProjectBoardSource("freelancer")).toBe(false);
  });

  it("joins title and description with a newline, otherwise falls back to text fields", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const joined = normalizePayloadFields(
      { title: "Нужен лендинг", description: "Для стоматологии, есть тексты" },
      fetchedAt,
    );
    expect(joined.text).toBe("Нужен лендинг\nДля стоматологии, есть тексты");

    const fallback = normalizePayloadFields(
      { title: "Нужен лендинг", description: "", text: "Нужен лендинг для стоматологии" },
      fetchedAt,
    );
    expect(fallback.text).toBe("Нужен лендинг для стоматологии");
  });

  it("maps structured currency codes and symbols", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const base = { title: "Нужен лендинг", description: "Для стоматологии, есть тексты" };
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...base, currency: "UAH" }, "UAH"],
      [{ ...base, currency: "₴" }, "UAH"],
      [{ ...base, currency: "EUR" }, "EUR"],
      [{ ...base, currency: "€" }, "EUR"],
      [{ ...base, currency: "PLN" }, "PLN"],
      [{ ...base, currency: "USD" }, "USD"],
      [{ ...base, currency: "$" }, "USD"],
      [{ ...base, currency: "RUB" }, "RUB"],
      [{ ...base, currency: "RUR" }, "RUB"],
      [{ ...base, currency: "₽" }, "RUB"],
      [{ ...base, currency: "KZT" }, "KZT"],
      [{ ...base, budget: { amount: 1000, currency: "UAH" } }, "UAH"],
    ];
    for (const [payload, expected] of cases) {
      expect(normalizePayloadFields(payload, fetchedAt).currency).toBe(expected);
    }
  });

  it("infers currency from symbols in text and otherwise returns null", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    expect(
      normalizePayloadFields({ text: "Бюджет 5000 ₴, нужен лендинг" }, fetchedAt).currency,
    ).toBe("UAH");
    expect(
      normalizePayloadFields({ text: "Бюджет 500 €, нужен лендинг" }, fetchedAt).currency,
    ).toBe("EUR");
    expect(
      normalizePayloadFields({ text: "Budget 500 $, need a landing page" }, fetchedAt).currency,
    ).toBe("USD");
    expect(
      normalizePayloadFields({ text: "Бюджет 50000 ₽, нужен лендинг" }, fetchedAt).currency,
    ).toBe("RUB");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии" }, fetchedAt).currency,
    ).toBeNull();
  });

  it("detects Ukrainian language and normalizes explicit language values", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const ukrainian = normalizePayloadFields(
      { title: "Потрібен лендинг", description: "Для інтернет-магазину, є тексти" },
      fetchedAt,
    );
    expect(ukrainian.language).toBe("uk");

    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии", language: "uk-UA" }, fetchedAt).language,
    ).toBe("uk");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии", language: "UA" }, fetchedAt).language,
    ).toBe("uk");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии", language: "EN-us" }, fetchedAt).language,
    ).toBe("en");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии", language: "ru" }, fetchedAt).language,
    ).toBe("ru");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии" }, fetchedAt).language,
    ).toBe("ru");
  });

  it("preserves a valid payload published_at and falls back to fetchedAt otherwise", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const preserved = normalizePayloadFields(
      { text: "Нужен лендинг для стоматологии", published_at: "2026-01-15T10:30:00.000Z" },
      fetchedAt,
    );
    expect(preserved.published_at).toBe("2026-01-15T10:30:00.000Z");

    const invalid = normalizePayloadFields(
      { text: "Нужен лендинг для стоматологии", published_at: "not-a-date" },
      fetchedAt,
    );
    expect(invalid.published_at).toBe(fetchedAt);

    const missing = normalizePayloadFields(
      { text: "Нужен лендинг для стоматологии" },
      fetchedAt,
    );
    expect(missing.published_at).toBe(fetchedAt);
  });

  it("unions payload skills with extracted skills without duplicates", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const result = normalizePayloadFields(
      {
        title: "Нужен сайт на React",
        description: "Стек: React, Python, Figma",
        skills: ["TypeScript", { name: "React" }, "Figma"],
      },
      fetchedAt,
    );
    expect(result.skills).toContain("TypeScript");
    expect(result.skills).toContain("React");
    expect(result.skills).toContain("Figma");
    expect(result.skills).toContain("python");
    const lowered = result.skills.map((s) => s.toLowerCase());
    expect(new Set(lowered).size).toBe(lowered.length);
  });

  it("maps api source keys to api and all other sources to web", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    for (const source of ["freelancehunt", "vk", "freelancer", "hhru"]) {
      expect(
        normalizePayloadFields({ source, text: "Нужен лендинг для стоматологии" }, fetchedAt).source_kind,
      ).toBe("api");
      expect(
        normalizePayloadFields({ source_key: source, text: "Нужен лендинг для стоматологии" }, fetchedAt).source_kind,
      ).toBe("api");
    }
    for (const source of ["flru", "kwork", "freelance_ru", "weblancer", "habr_freelance"]) {
      expect(
        normalizePayloadFields({ source, text: "Нужен лендинг для стоматологии" }, fetchedAt).source_kind,
      ).toBe("web");
    }
    expect(
      normalizePayloadFields({ source: "telegram", text: "Нужен лендинг для стоматологии" }, fetchedAt).source_kind,
    ).toBe("telegram");
    expect(
      normalizePayloadFields({ text: "Нужен лендинг для стоматологии" }, fetchedAt).source_kind,
    ).toBe("web");
  });

  it("reads budget from priceLimit and structured budget fields", () => {
    const fetchedAt = "2026-02-01T00:00:00.000Z";
    const fromLimit = normalizePayloadFields(
      { title: "Нужен лендинг", description: "Для стоматологии", priceLimit: 75000, currency: "RUB" },
      fetchedAt,
    );
    expect(fromLimit.budget_max).toBe(75000);
    expect(fromLimit.budget_text).toContain("75000");

    const fromAmount = normalizePayloadFields(
      { title: "Нужен лендинг", description: "Для стоматологии", budget: { amount: 5000, currency: "USD" } },
      fetchedAt,
    );
    expect(fromAmount.budget_min).toBe(5000);
    expect(fromAmount.budget_max).toBe(5000);
    expect(fromAmount.currency).toBe("USD");

    const fromRange = normalizePayloadFields(
      { title: "Нужен лендинг", description: "Для стоматологии", budget_min: 30000, budget_max: 50000, currency: "RUB" },
      fetchedAt,
    );
    expect(fromRange.budget_min).toBe(30000);
    expect(fromRange.budget_max).toBe(50000);
    expect(fromRange.budget_text).toContain("30000");
    expect(fromRange.budget_text).toContain("50000");

    const fromText = normalizePayloadFields(
      { text: "Нужен лендинг, бюджет: 30 000 - 50 000 руб." },
      fetchedAt,
    );
    expect(fromText.budget_min).toBe(30000);
    expect(fromText.budget_max).toBe(50000);
  });
});
