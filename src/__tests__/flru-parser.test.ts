import { describe, expect, it } from "vitest";
import { parseFlruList } from "../../supabase/functions/fetch_flru/parser";

const html = `
<main>
  <div class="b-post__grid">
    <div class="b-post__title-wrap">
      <h2><a id="prj_name_123456" href="/projects/123456-razrabotka-sajta/">Разработка сайта под ключ</a></h2>
    </div>
    <div class="b-post__txt">
      <p>Нужен лендинг для стоматологии.</p>
      <p>Есть структура и тексты, нужен дизайн и верстка.</p>
    </div>
    <div class="b-post__price">50 000 ₽</div>
    <span class="b-post__date"><time datetime="2026-01-15T10:30:00.000Z">15.01.2026</time></span>
    <div class="b-post__tags">
      <a class="b-post__tag" href="/skills/react/">React</a>
      <a class="b-post__tag" href="/skills/nodejs/">Node.js</a>
    </div>
  </div>
  <div class="b-post__grid">
    <h2><a id="prj_name_234567" href="https://www.fl.ru/projects/234567-telegram-bot/">Telegram-бот для магазина</a></h2>
    <div class="b-post__txt">Сделать бота для приёма заявок с оплатой и уведомлениями в админку.</div>
    <span class="b-post__price">30 000 ₽</span>
    <span class="b-post__date">вчера</span>
    <div class="b-post__tags">
      <a class="b-post__tag" href="/skills/python/">Python</a>
      <a class="b-post__tag" href="/skills/telegram/">Telegram</a>
    </div>
  </div>
</main>
`;

describe("FL.ru list parser", () => {
  it("parses div price with time datetime and span price with relative date", () => {
    const now = new Date("2026-02-20T09:00:00.000Z");
    const items = parseFlruList(html, now);

    expect(items).toHaveLength(2);

    expect(items[0].id).toBe("123456");
    expect(items[0].title).toBe("Разработка сайта под ключ");
    expect(items[0].description).toContain("Нужен лендинг для стоматологии.");
    expect(items[0].description).toContain("нужен дизайн и верстка.");
    expect(items[0].url).toBe(
      "https://www.fl.ru/projects/123456-razrabotka-sajta/",
    );
    expect(items[0].price).toBe("50 000 ₽");
    expect(items[0].published_at).toBe("2026-01-15T10:30:00.000Z");
    expect(items[0].skills).toEqual(["React", "Node.js"]);

    expect(items[1].id).toBe("234567");
    expect(items[1].title).toBe("Telegram-бот для магазина");
    expect(items[1].description).toContain("Сделать бота для приёма заявок");
    expect(items[1].url).toBe(
      "https://www.fl.ru/projects/234567-telegram-bot/",
    );
    expect(items[1].price).toBe("30 000 ₽");
    expect(items[1].published_at).toBe(
      new Date(now.getTime() - 86400000).toISOString(),
    );
    expect(Number.isNaN(Date.parse(items[1].published_at))).toBe(false);
    expect(items[1].skills).toEqual(["Python", "Telegram"]);
  });

  it("returns an empty list for html without project cards", () => {
    expect(parseFlruList("<main><p>Нет проектов</p></main>")).toEqual([]);
    expect(parseFlruList("")).toEqual([]);
  });
});
