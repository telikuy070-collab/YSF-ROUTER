const CATEGORY_RULES = [
  ["rabota", /(вакансия|требуется|требуются|ищем|персонал|менеджер|официант|грузчик|упаковщик|продавец|водитель|работа)/i],
  ["remont", /(ремонт|электрик|сантехник|плитк|обои|штукатур|маляр|кровл|натяжн|потолок|гипсокартон|кафел|монтаж|демонтаж|окн|двер)/i],
  ["stroitelstvo", /(строител|фундамент|забор|бурен|скважин|кран|экскаватор|бетон|кирпич|крыша)/i],
  ["perevozki", /(перевозк|грузоперевоз|эвакуатор|такси|доставк|грузчик|погрузк|разгрузк|переезд)/i],
  ["auto", /(авто|машина|автомобил|двигател|коробк|шин|колес|запчаст|кузов|электрик авто)/i],
  ["nedvizhimost", /(квартир|дом|участок|аренд|сдам|сдается|жилье|комнат|офис)/i],
  ["krasota", /(красот|маникюр|педикюр|ресниц|бров|парикмахер|стрижк|макияж|косметолог)/i],
  ["obrazovanie", /(курс|урок|репетитор|обучен|школ|экзамен|язык|английск|математик)/i],
  ["meditsina", /(врач|медицин|клиник|стоматолог|массаж|анализ|лечен|сиделк|нян)/i],
  ["tekhnika", /(ноутбук|компьютер|телефон|смартфон|техник|ремонт техник|принтер|монитор|программ)/i],
  ["zhivotnye", /(кот|кошк|собак|щен|котен|кролик|птиц|животн|ветеринар)/i],
  ["pokupka-prodazha", /(продаю|продам|куплю|покупаю|товар|одежд|мебел|тренажер|бытов)/i],
  ["uslugi", /(услуг|мастер|клининг|уборк|нян|сиделк|помощь|специалист|подработк)/i],
];

export function normalizeText(text) {
  return String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function stripEmoji(text) {
  return String(text || "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0F\u200D]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("996") && /^[5-9]/.test(digits.slice(3))) {
    return `+${digits}`;
  }
  if (digits.length === 10 && digits.startsWith("0")) {
    const rest = digits.slice(1);
    if (/^[5-9]/.test(rest)) return `+996${rest}`;
  }
  if (digits.length === 9 && /^[5-9]/.test(digits)) return `+996${digits}`;
  return null;
}

export function phones(text) {
  const found = String(text || "").match(/(?:\+?\d[\d\s\-()]{7,}\d)/g) || [];
  return [...new Set(found.map(normalizePhone).filter(Boolean))];
}

export function telegrams(text) {
  const found = String(text || "").matchAll(/(?:^|[^\w@])@([a-zA-Z][a-zA-Z0-9_]{4,31})/g);
  return [...new Set([...found].map((m) => `@${m[1]}`))];
}

export function emails(text) {
  return [...new Set(String(text || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])];
}

export function whatsapps(text) {
  const found = String(text || "").matchAll(
    /(?:whatsapp(?:\.com)?|wa\.me|api\.whatsapp\.com)[\s/:\\-]*(\+?\d[\d\s\-()]{7,}\d)/gi
  );
  return [...new Set([...found].map((m) => normalizePhone(m[1])).filter(Boolean))];
}

export function classify(text) {
  const value = String(text || "");
  const workSeeking = /(ищу|ищем)\s+(работу|подработку|клиентов|покупател|заказы)/i.test(value);
  const offers = /(продаю|продам|продается|продаётся|сдаю|сдам|сдается|сдаётся|аренда|оказываю|предлагаю|выкуп|покупаем|на заказ|услуг)/i.test(
    value
  );
  const jobContext =
    /(вакансия|менеджер|официант|грузчик|упаковщик|продавец|водитель|работник|мастер|электрик|сантехник|плотник|сварщик|строител|уборщиц|нян|сиделк|курьер)/i.test(
      value
    );
  const strongDemand = /(куплю|сниму|найму|закажу|требуется|требуются|нужен|нужна|вакансия)/i.test(value);
  const askDemand = /(кто может|кто делает|кто занимается|подскажите|посоветуйте|где найти|ищу специалиста|нужен специалист|требуется специалист|есть кто|нужна помощь)/i.test(
    value
  );
  const serviceContext =
    /(мастер|специалист|электрик|сантехник|грузчик|разнорабоч|ремонт|услуг|работник|строител|водител|сварщик|уборк|нян|сиделк|курс|урок|перевозк|доставк|мебел|техник|кондиционер|окн|двер|плитк|обои|штукатур|маляр|кровл|фундамент|кран|экскаватор|погрузк|разгрузк|плотник|столяр|автоэлектрик|автослесар|шиномонтаж|клининг|отоплен|бурен|скважин|забор|натяжн|потолок|гипсокартон|кафел|монтаж|демонтаж|почин|установ|подключ|сделать)/i.test(
      value
    );
  const seek = /(^|\s)(ищу|ищем)(\s|$)/i.test(value);

  if (workSeeking || offers) return { intent: "supply", confidence: 0.9, version: "rules-v3" };
  if ((strongDemand || askDemand) && (serviceContext || jobContext || /специалист|помощь/.test(value))) {
    return { intent: "demand", confidence: 0.82, version: "rules-v3" };
  }
  if (seek && serviceContext) return { intent: "demand", confidence: 0.8, version: "rules-v3" };
  if (seek || strongDemand || /(нужно|нужна|нужен)/i.test(value)) {
    return { intent: "ambiguous", confidence: 0.45, version: "rules-v3" };
  }
  return { intent: "supply", confidence: 0.55, version: "rules-v3" };
}

export function categorySlugFor(text) {
  const value = String(text || "");
  for (const [slug, pattern] of CATEGORY_RULES) {
    if (pattern.test(value)) return slug;
  }
  return "prochee";
}

export function scoreLead({ intent, confidence, hasPhone, hasLocation, hasCategory, publishedAt }) {
  if (intent !== "demand") {
    return { score: 0, breakdown: { reason: "not_demand" } };
  }
  const breakdown = {};
  let score = 0;
  breakdown.intent = Math.round(40 + Number(confidence || 0) * 25);
  score += breakdown.intent;
  if (hasPhone) {
    breakdown.phone = 20;
    score += 20;
  }
  if (hasLocation) {
    breakdown.location = 10;
    score += 10;
  }
  if (hasCategory) {
    breakdown.category = 5;
    score += 5;
  }
  if (publishedAt) {
    const ageHours = (Date.now() - Date.parse(publishedAt)) / 3600000;
    const freshness = ageHours <= 1 ? 10 : ageHours <= 24 ? 7 : ageHours <= 168 ? 4 : 0;
    breakdown.freshness = freshness;
    score += freshness;
  }
  return { score: Math.min(100, Math.round(score)), breakdown };
}
