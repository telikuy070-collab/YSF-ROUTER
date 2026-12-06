import { describe, it, expect } from "vitest";
import { extractKyrgyzPhone, extractTelegram, extractEmail, extractWhatsApp, normalizeText } from "@/lib/parser-utils";

describe("parser-utils", () => {
  describe("normalizeText", () => {
    it("removes HTML tags", () => {
      expect(normalizeText("<p>Hello</p>")).toBe("Hello");
    });

    it("normalizes whitespace", () => {
      expect(normalizeText("Hello    world")).toBe("Hello world");
    });

    it("trims text", () => {
      expect(normalizeText("  Hello  ")).toBe("Hello");
    });
  });

  describe("extractKyrgyzPhone", () => {
    it("extracts +996 format with proper Kyrgyz pattern", () => {
      // Kyrgyz format: +996 XXX XX XX XX (e.g., +996 555 12 34 56)
      const phones = extractKyrgyzPhone("Call +996 555 12 34 56");
      expect(phones).toContain("+996555123456");
    });

    it("extracts 0 format", () => {
      const phones = extractKyrgyzPhone("Call 0 555 12 34 56");
      expect(phones).toContain("+996555123456");
    });

    it("extracts 996 format", () => {
      const phones = extractKyrgyzPhone("Call 996 555 12 34 56");
      expect(phones).toContain("+996555123456");
    });

    it("deduplicates", () => {
      const phones = extractKyrgyzPhone("+996 555 12 34 56 and 0 555 12 34 56");
      expect(phones).toHaveLength(1);
    });
  });

  describe("extractTelegram", () => {
    it("extracts @username with 5+ chars", () => {
      const telegrams = extractTelegram("Contact @username123");
      expect(telegrams).toContain("@username123");
    });

    it("requires minimum 5 chars after @", () => {
      const telegrams = extractTelegram("Contact @ab");
      expect(telegrams).toHaveLength(0);
    });

    it("deduplicates", () => {
      const telegrams = extractTelegram("@user123 @user123");
      expect(telegrams).toHaveLength(1);
    });

    it("does not treat email domains as Telegram usernames", () => {
      expect(extractTelegram("mail me at test@gmail.com")).toHaveLength(0);
    });
  });

  describe("extractEmail", () => {
    it("extracts email", () => {
      const emails = extractEmail("Contact test@example.com");
      expect(emails).toContain("test@example.com");
    });

    it("deduplicates", () => {
      const emails = extractEmail("test@example.com test@example.com");
      expect(emails).toHaveLength(1);
    });
  });

  describe("extractWhatsApp", () => {
    it("extracts whatsapp links", () => {
      const whatsapps = extractWhatsApp("Contact via whatsapp.com/123456789");
      expect(whatsapps.length).toBeGreaterThan(0);
    });

    it("extracts wa.me links", () => {
      const whatsapps = extractWhatsApp("Contact via wa.me/123456789");
      expect(whatsapps.length).toBeGreaterThan(0);
    });

    it("normalizes WhatsApp numbers", () => {
      expect(extractWhatsApp("wa.me/+996555123456")).toEqual(["+996555123456"]);
    });
  });
});