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

export function extractKyrgyzPhone(text: string): string[] {
  const regex = /(?:\+996|996|0)?\s*(?:\(?\d{3}\)?\s*)?\d{3}\s*\d{2}\s*\d{2}/g;
  const matches = text.match(regex) || [];
  return [...new Set(matches.map((m) => m.replace(/\D/g, "").replace(/^996/, "+996").replace(/^0/, "+996")))];
}

export function extractTelegram(text: string): string[] {
  const regex = /@([a-zA-Z0-9_]{5,})/g;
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
  const regex = /(?:whatsapp|wa\.me|api\.whatsapp\.com)[\s/:\-]*([\d\s\-\(\)]+)/gi;
  const matches: string[] = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    matches.push(m[0]);
  }
  return [...new Set(matches)];
}