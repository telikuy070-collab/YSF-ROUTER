export async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeKyrgyzPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("996")) return `+${digits}`;
  if (digits.length === 10 && digits.startsWith("0")) return `+996${digits.slice(1)}`;
  if (digits.length === 9) return `+996${digits}`;
  return null;
}

export function extractKyrgyzPhone(text: string): string[] {
  const candidates = text.match(/(?:\+?\d[\d\s\-()]{7,}\d)/g) || [];
  const phones = candidates
    .map(normalizeKyrgyzPhone)
    .filter((phone): phone is string => phone !== null);
  return [...new Set(phones)];
}

export function extractTelegram(text: string): string[] {
  // `[^\w@]` prevents matching the domain part of an email (user@gmail.com).
  const regex = /(?:^|[^\w@])@([a-zA-Z][a-zA-Z0-9_]{4,31})/g;
  const matches: string[] = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    matches.push("@" + m[1]);
  }
  return [...new Set(matches)];
}

export function extractEmail(text: string): string[] {
  const regex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  return [...new Set(text.match(regex) || [])];
}

export function extractWhatsApp(text: string): string[] {
  const regex = /(?:whatsapp(?:\.com)?|wa\.me|api\.whatsapp\.com)[\s/:\-]*(\+?\d[\d\s\-()]{7,}\d)/gi;
  const matches: string[] = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    const phone = normalizeKyrgyzPhone(m[1]);
    if (phone) matches.push(phone);
  }
  return [...new Set(matches)];
}