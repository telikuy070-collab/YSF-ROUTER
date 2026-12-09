import { describe, expect, it } from "vitest";
import {
  classifyItem,
  extractBudget,
  extractSkills,
  detectCategory,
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
});