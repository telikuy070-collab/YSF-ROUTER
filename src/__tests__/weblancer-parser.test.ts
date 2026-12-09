import { describe, expect, it } from "vitest";
import { parseWeblancerHtml } from "../../scripts/lib/weblancer-parse.mjs";

const FIXTURE_HTML = `
<section class="freelance-list">
  <article class="job-card">
    <h2><a href="https://www.weblancer.net/freelance/razrabotka-sajta-102345/">Разработка сайта под ключ</a></h2>
    <p>Нужно разработать корпоративный сайт на WordPress, с адаптивной версткой и формой заявки. Срок — две недели.</p>
    <ul class="skills">
      <li><a class="tag" href="https://www.weblancer.net/freelance/?skills=php">PHP</a></li>
      <li><a class="tag" href="https://www.weblancer.net/freelance/?skills=wordpress">WordPress</a></li>
      <li><span class="skill-chip">Адаптивная верстка</span></li>
    </ul>
    <div class="job-meta">
      <span class="budget">$2500</span>
      <time datetime="2026-05-12">12.05.2026</time>
      <span class="views">1 202 просмотра</span>
      <span class="bids">7 ставок</span>
    </div>
  </article>

  <article class="job-card">
    <h2><a href="/freelance/napisanie-tekstov-98765/">Написание текстов для блога</a></h2>
    <p>Требуется написать десять статей для корпоративного блога на тему финансов. Опыт работы приветствуется.</p>
    <ul class="skills">
      <li><a class="tag">Копирайтинг</a></li>
      <li><a class="tag">SEO-тексты</a></li>
    </ul>
    <div class="job-meta">
      <span class="budget">1202 $</span>
      <span class="date">03.01.2026</span>
      <span>340 просмотров</span>
      <span>предложений: 4</span>
    </div>
  </article>
</section>
`;

describe("weblancer parser", () => {
  it("parses id, url, title, text, price and date from article cards", () => {
    const items = parseWeblancerHtml(FIXTURE_HTML);

    expect(items).toHaveLength(2);

    expect(items[0]).toMatchObject({
      source_id: "102345",
      url: "https://www.weblancer.net/freelance/razrabotka-sajta-102345/",
      title: "Разработка сайта под ключ",
      text: "Нужно разработать корпоративный сайт на WordPress, с адаптивной версткой и формой заявки. Срок — две недели.",
      price_text: "$2500",
      published_at: "2026-05-12T00:00:00.000Z",
    });
    expect(items[0].raw.skills).toEqual(["PHP", "WordPress", "Адаптивная верстка"]);
    expect(items[0].raw.bids).toBe(7);
    expect(items[0].raw.views).toBe(1202);

    expect(items[1]).toMatchObject({
      source_id: "98765",
      url: "https://www.weblancer.net/freelance/napisanie-tekstov-98765/",
      title: "Написание текстов для блога",
      text: "Требуется написать десять статей для корпоративного блога на тему финансов. Опыт работы приветствуется.",
      price_text: "1202 $",
      published_at: "2026-01-03T00:00:00.000Z",
    });
    expect(items[1].raw.skills).toEqual(["Копирайтинг", "SEO-тексты"]);
    expect(items[1].raw.bids).toBe(4);
    expect(items[1].raw.views).toBe(340);
  });

  it("returns an empty list for empty or article-free HTML", () => {
    expect(parseWeblancerHtml("")).toEqual([]);
    expect(parseWeblancerHtml("<main><p>Нет карточек</p></main>")).toEqual([]);
  });
});
