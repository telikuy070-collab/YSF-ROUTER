import { describe, expect, it } from "vitest";
import { parseFreelanceRuListHtml } from "../../scripts/lib/freelance-ru-parse.mjs";

const listHtml = `
<main>
  <article class="task-card">
    <h3><a href="/task/view/1048576">Нужен лендинг для кофейни</a></h3>
    <div class="task-card__description"><p>Сделать лендинг с меню, формой бронирования и картой проезда.</p></div>
    <div class="task-card__price">5&nbsp;000&nbsp;₽</div>
    <time title="09.12.2026 12:30">09.12.2026, 12:30</time>
  </article>
  <article class="task-card task-card--premium">
    <span class="task-card__badge">Только для Премиум</span>
    <h3><a href="https://freelance.ru/task/view/1048577">Редизайн интернет-магазина</a></h3>
    <p class="task-card__description">Обновить каталог, корзину и оформление заказа без смены платформы.</p>
    <div class="task-card__price">от 10 000 ₽</div>
    <time datetime="2026-12-09T18:45:00+03:00">сегодня в 18:45</time>
  </article>
</main>
`;

describe("freelance.ru list parser", () => {
  it("parses a free card with budget and MSK title date", () => {
    const items = parseFreelanceRuListHtml(listHtml);
    const item = items[0];

    expect(items).toHaveLength(2);
    expect(item?.id).toBe("1048576");
    expect(item?.url).toBe("https://freelance.ru/task/view/1048576");
    expect(item?.title).toBe("Нужен лендинг для кофейни");
    expect(item?.text).toBe("Сделать лендинг с меню, формой бронирования и картой проезда.");
    expect(item?.budget).toBe("5 000 ₽");
    expect(item?.published_at).toBe("2026-12-09T09:30:00.000Z");
    expect(item?.premium).toBe(false);
  });

  it("parses a premium card with datetime fallback", () => {
    const items = parseFreelanceRuListHtml(listHtml);
    const item = items[1];

    expect(item?.id).toBe("1048577");
    expect(item?.url).toBe("https://freelance.ru/task/view/1048577");
    expect(item?.title).toBe("Редизайн интернет-магазина");
    expect(item?.text).toBe("Обновить каталог, корзину и оформление заказа без смены платформы.");
    expect(item?.budget).toBe("от 10 000 ₽");
    expect(item?.published_at).toBe("2026-12-09T15:45:00.000Z");
    expect(item?.premium).toBe(true);
  });

  it("returns an empty list when there are no task cards", () => {
    expect(parseFreelanceRuListHtml("<main><p>Заданий пока нет</p></main>")).toEqual([]);
  });
});
