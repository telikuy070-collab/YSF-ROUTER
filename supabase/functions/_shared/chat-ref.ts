const TELEGRAM_HOSTS = new Set(["t.me", "telegram.me", "telegram.dog"]);
const USERNAME_RE = /^[a-z][a-z0-9_]{4,31}$/i;
const INVITE_RE = /^[a-z0-9_-]*[a-z][a-z0-9_-]*$/i;
const GROUP_ID_RE = /^-100\d{6,}$/;
const ANY_ID_RE = /^-?\d{5,}$/;

function trimToken(value: string): string {
  return value.replace(/^[<("'[{]+/, "").replace(/[>"')\]},.;!?]+$/, "");
}

function normalizeUsername(value: string): string | null {
  const username = value.replace(/^@/, "").trim();
  return USERNAME_RE.test(username) ? `@${username.toLowerCase()}` : null;
}

function normalizeInvite(value: string): string | null {
  const hash = value.replace(/^\+/, "").trim();
  return hash.length >= 8 && INVITE_RE.test(hash) ? `+${hash}` : null;
}

export function normalizeChatRef(raw: string): string | null {
  let value = trimToken(String(raw ?? "").trim());
  if (!value) return null;

  if (/^tg:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const domain = url.searchParams.get("domain");
      if (domain) return normalizeUsername(domain);
      const invite = url.searchParams.get("invite");
      if (invite) return normalizeInvite(invite);
    } catch {
      return null;
    }
    return null;
  }

  if (/^(t\.me|telegram\.me|telegram\.dog)\//i.test(value)) value = `https://${value}`;

  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!TELEGRAM_HOSTS.has(host)) return null;

    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;

    const [first, second] = parts;
    if (first.toLowerCase() === "c" && second && /^\d+$/.test(second)) return `-100${second}`;
    if (first.toLowerCase() === "joinchat" && second) return normalizeInvite(second);
    if (first.startsWith("+")) return normalizeInvite(first);
    return normalizeUsername(first);
  }

  if (value.startsWith("+")) return normalizeInvite(value);
  if (ANY_ID_RE.test(value)) return value;

  return normalizeUsername(value);
}

export function extractChatRefs(text: string): { refs: string[]; invalid: string[] } {
  const refs: string[] = [];
  const invalid: string[] = [];
  const tokens = String(text ?? "").split(/[\s,;]+/);

  for (const token of tokens) {
    const cleaned = trimToken(token);
    if (!cleaned) continue;

    const strong =
      /(?:^|\/)(?:t\.me|telegram\.me|telegram\.dog)\//i.test(cleaned) ||
      /^tg:\/\//i.test(cleaned) ||
      /^@[a-z0-9_]{4,32}$/i.test(cleaned) ||
      /^\+[a-z0-9_-]*[a-z][a-z0-9_-]*$/i.test(cleaned) ||
      GROUP_ID_RE.test(cleaned);
    if (!strong) continue;

    const ref = normalizeChatRef(cleaned);
    if (!ref) {
      invalid.push(cleaned);
      continue;
    }
    if (!refs.includes(ref)) refs.push(ref);
  }

  return { refs, invalid };
}
