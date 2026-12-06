import { describe, expect, it } from "vitest";
import { categorySlugFor, classify, scoreLead } from "../../scripts/lib/lead-rules.mjs";

describe("lead classifier", () => {
  it("detects service demand", () => {
    expect(classify("Ищу электрика на дом, Бишкек").intent).toBe("demand");
    expect(classify("Кто может починить кран?").intent).toBe("demand");
  });

  it("detects employer demand", () => {
    expect(classify("Требуется упаковщик, вакансия").intent).toBe("demand");
  });

  it("does not treat work seeking as demand", () => {
    expect(classify("Ищу работу электриком").intent).toBe("supply");
  });

  it("detects offers and rentals as supply", () => {
    expect(classify("Сдаю квартиру посуточно").intent).toBe("supply");
    expect(classify("Услуги эвакуатора 24/7").intent).toBe("supply");
  });

  it("maps categories", () => {
    expect(categorySlugFor("Нужен электрик, проводка")).toBe("remont");
    expect(categorySlugFor("Вакансия упаковщик")).toBe("rabota");
  });

  it("scores demand above supply", () => {
    const demand = scoreLead({
      intent: "demand",
      confidence: 0.85,
      hasPhone: true,
      hasLocation: true,
      hasCategory: true,
      publishedAt: new Date().toISOString(),
    });
    const supply = scoreLead({
      intent: "supply",
      confidence: 0.9,
      hasPhone: true,
      hasLocation: true,
      hasCategory: true,
      publishedAt: new Date().toISOString(),
    });
    expect(demand.score).toBeGreaterThan(supply.score);
    expect(demand.score).toBeLessThanOrEqual(100);
  });
});
