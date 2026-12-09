import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage } from "telegram/events/index.js";
import { normalizeChatRef } from "../supabase/functions/_shared/chat-ref.ts";
import {
  categorySlugFor,
  classify,
  emails,
  normalizeText,
  phones,
  scoreLead,
  stripEmoji,
  telegrams,
  whatsapps,
} from "./lib/lead-rules.mjs";

const TG_ENV = process.env.TELEGRAM_ENV_FILE || ".env.telegram.local";
if (fs.existsSync(TG_ENV)) {
  process.loadEnvFile(TG_ENV);
} else {
  const externalEnv = path.join(os.homedir(), ".ysf", "telegram.env");
  if (fs.existsSync(externalEnv)) process.loadEnvFile(externalEnv);
}
if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");

const API_ID = Number(process.env.TELEGRAM_API_ID);
const API_HASH = process.env.TELEGRAM_API_HASH;
const SESSION = process.env.TELEGRAM_SESSION;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CHATS = (process.env.TELEGRAM_CHATS || "").split(",").map((s) => s.trim()).filter(Boolean);
const HISTORY_LIMIT = Math.max(0, Math.min(500, Number(process.env.TELEGRAM_HISTORY_LIMIT || 50)));
const ALL_CHATS = process.env.TELEGRAM_ALL_CHATS === "1";

if (!API_ID || !API_HASH || !SESSION) {
  console.error("Run npm run telegram:login first; API_ID, API_HASH and SESSION are required.");
  process.exit(1);
}
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}
if (!CHATS.length && !ALL_CHATS) {
  console.warn("No TELEGRAM_CHATS yet. Add chats in the Telegram page or via /addchat; userbot will sync them.");
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { db: { schema: "ysf" } });
const { data: categoryRows } = await supabase.from("categories").select("id, slug");
const categoryBySlug = new Map((categoryRows || []).map((c) => [c.slug, c.id]));
const { data: regionRows } = await supabase.from("regions").select("id, name").eq("type", "city");
const cityKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]/gi, "");
const cities = (regionRows || [])
  .map((row) => ({ id: row.id, name: row.name, key: cityKey(row.name) }))
  .sort((a, b) => b.key.length - a.key.length);

const client = new TelegramClient(new StringSession(SESSION), API_ID, API_HASH, {
  connectionRetries: 10,
  useWSS: true,
});

function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function findCity(text) {
  const key = cityKey(text);
  return cities.find((city) => city.key && key.includes(city.key)) || null;
}

function messageUrl(chat, message) {
  if (chat.username) return `https://t.me/${chat.username}/${message.id}`;
  const raw = String(chat.id).replace(/^-100/, "");
  return `https://t.me/c/${raw}/${message.id}`;
}

async function storeMessage(message, chatInfo) {
  if (!message || message.out) return;
  const rawOriginal = String(message.message || "").trim();
  if (!rawOriginal || rawOriginal.startsWith("/")) return;

  const rawText = stripEmoji(normalizeText(rawOriginal));
  if (rawText.length < 10) return;

  const classified = classify(rawText);
  if (!["demand", "ambiguous"].includes(classified.intent)) return;

  const city = findCity(rawText);
  const slug = categorySlugFor(rawText);
  const categoryId = categoryBySlug.get(slug) || null;
  const phoneList = phones(rawText);
  const hasPhone = phoneList.length > 0;
  const publishedAt = message.date ? new Date(message.date * 1000).toISOString() : new Date().toISOString();
  const sourceId = `${chatInfo.id}:${message.id}`;
  const url = messageUrl(chatInfo, message);
  const contentHash = hash(rawText);
  const scored = scoreLead({
    intent: classified.intent,
    confidence: classified.confidence,
    hasPhone,
    hasLocation: Boolean(city),
    hasCategory: Boolean(categoryId) && slug !== "prochee",
    publishedAt,
  });
  const status =
    classified.intent === "demand" && classified.confidence >= 0.8
      ? "qualified"
      : classified.intent === "ambiguous"
      ? "needs_review"
      : "new";

  const { data: raw, error: rawError } = await supabase
    .from("raw_items")
    .upsert(
      {
        source: "telegram",
        source_id: sourceId,
        url,
        fetched_at: new Date().toISOString(),
        payload: {
          chat_id: chatInfo.id,
          chat_title: chatInfo.title,
          chat_username: chatInfo.username,
          message_id: message.id,
          text: rawOriginal,
          date: publishedAt,
        },
        content_hash: contentHash,
      },
      { onConflict: "source,source_id" }
    )
    .select("id")
    .single();
  if (rawError) throw rawError;

  const { data: legacy, error: legacyError } = await supabase
    .from("listings")
    .upsert(
      {
        type: classified.intent === "demand" ? "demand" : "supply",
        source: "telegram",
        url,
        content_hash: contentHash,
        raw_text: rawText,
        category_id: categoryId,
        region_id: city?.id ?? null,
        city: city?.name ?? null,
        district: null,
        is_nearby: false,
        is_remote: false,
        published_at: publishedAt,
        time_source: "parsed",
        raw: {
          chat_id: chatInfo.id,
          chat_title: chatInfo.title,
          message_id: message.id,
          from_id: message.senderId ? String(message.senderId) : null,
          text: rawOriginal,
        },
      },
      { onConflict: "url" }
    )
    .select("id")
    .single();
  if (legacyError) throw legacyError;

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .upsert(
      {
        raw_item_id: raw.id,
        legacy_listing_id: legacy.id,
        source: "telegram",
        source_id: sourceId,
        url,
        intent: classified.intent,
        intent_confidence: classified.confidence,
        category_id: categoryId,
        category_confidence: categoryId && slug !== "prochee" ? 0.8 : 0.3,
        raw_text: rawText,
        city: city?.name ?? null,
        district: null,
        region_id: city?.id ?? null,
        geo_confidence: city ? 0.5 : 0,
        published_at: publishedAt,
        time_source: "parsed",
        status,
        score: scored.score,
        score_breakdown: scored.breakdown,
        classifier_version: classified.version,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "source,source_id" }
    )
    .select("id")
    .single();
  if (leadError) throw leadError;

  const contactRows = [
    ...phoneList.map((value) => ({ lead_id: lead.id, kind: "phone", value, normalized_value: value, confidence: 0.9 })),
    ...telegrams(rawText).map((value) => ({ lead_id: lead.id, kind: "telegram", value, normalized_value: value, confidence: 0.9 })),
    ...emails(rawText).map((value) => ({ lead_id: lead.id, kind: "email", value, normalized_value: value, confidence: 0.8 })),
    ...whatsapps(rawText).map((value) => ({ lead_id: lead.id, kind: "whatsapp", value, normalized_value: value, confidence: 0.85 })),
  ];
  if (contactRows.length) {
    await supabase.from("lead_contacts").upsert(contactRows, {
      onConflict: "lead_id,kind,value",
      ignoreDuplicates: true,
    });
    await supabase.from("contacts").upsert(
      contactRows.map((c) => ({ listing_id: legacy.id, kind: c.kind, value: c.value, verified: false })),
      { onConflict: "listing_id,kind,value", ignoreDuplicates: true }
    );
  }

  console.log(
    JSON.stringify({
      chat: chatInfo.title,
      message: message.id,
      intent: classified.intent,
      city: city?.name || null,
      score: scored.score,
    })
  );
}

await client.connect();
let chatMap = new Map();
let syncing = false;
let seeded = false;
let knownChatIds = new Set();

function normalizeRef(value) {
  return normalizeChatRef(value) || String(value || "").trim();
}

async function resolveChatEntity(ref) {
  const value = String(ref || "").trim();
  if (value.startsWith("+")) {
    const invite = await client.invoke(new Api.messages.CheckChatInvite({ hash: value.slice(1) }));
    const chat = invite?.chat;
    if (!chat) throw new Error("Not a member yet: join this private chat with the account first");
    return client.getEntity(chat.id);
  }
  return client.getEntity(value);
}

async function seedEnvChats() {
  if (seeded || !CHATS.length) return;
  seeded = true;
  await supabase.from("telegram_chats").upsert(
    CHATS.map((chat_ref) => ({
      chat_ref: normalizeRef(chat_ref),
      enabled: true,
      status: "pending",
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "chat_ref", ignoreDuplicates: true }
  );
}

async function syncChats() {
  if (syncing) return;
  syncing = true;
  try {
    await seedEnvChats();
    let { data: rows, error } = await supabase
      .from("telegram_chats")
      .select("id, chat_ref, chat_id, username, title, enabled")
      .eq("enabled", true);
    if (error) throw error;
    if (!rows?.length && CHATS.length) {
      seeded = false;
      await seedEnvChats();
      ({ data: rows } = await supabase
        .from("telegram_chats")
        .select("id, chat_ref, chat_id, username, title, enabled")
        .eq("enabled", true));
    }

    const currentChatIds = new Set();
    const next = new Map();
    for (const row of rows || []) {
      const info = {
        id: row.chat_id || row.chat_ref,
        dbId: row.id,
        title: row.title || row.chat_ref,
        username: row.username || null,
      };
      try {
        const entity = await resolveChatEntity(row.chat_id || row.chat_ref);
        info.id = entity.id;
        info.title = entity.title || entity.username || String(entity.id);
        info.username = entity.username || null;
        currentChatIds.add(String(entity.id));
        next.set(String(entity.id), info);
        await supabase
          .from("telegram_chats")
          .update({
            chat_id: String(entity.id),
            username: info.username,
            title: info.title,
            status: "active",
            last_error: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      } catch (e) {
        console.warn(`chat ${row.chat_ref}: ${e.message}`);
        await supabase
          .from("telegram_chats")
          .update({ status: "error", last_error: e.message, updated_at: new Date().toISOString() })
          .eq("id", row.id);
        continue;
      }

      if (!chatMap.has(String(info.id)) && HISTORY_LIMIT > 0) {
        try {
          const history = await client.getMessages(info.id, { limit: HISTORY_LIMIT });
          for (const message of [...history].reverse()) {
            await storeMessage(message, info);
          }
        } catch (e) {
          console.warn(`history ${info.title}: ${e.message}`);
        }
      }
    }

    for (const chatId of knownChatIds) {
      if (!currentChatIds.has(chatId)) {
        console.log(`Chat ${chatId} removed from monitoring`);
      }
    }
    knownChatIds = currentChatIds;
    chatMap = next;
    console.log(`Monitoring ${chatMap.size} Telegram chats (DB sync)`);
  } catch (e) {
    console.error(`telegram_chats sync: ${e.message}`);
  } finally {
    syncing = false;
  }
}

await syncChats();
setInterval(syncChats, 30000);

client.addEventHandler(async (event) => {
  const message = event.message;
  if (!message) return;
  const info = chatMap.get(String(event.chatId));
  if (!info) return;
  try {
    await storeMessage(message, info);
  } catch (e) {
    console.error(`store ${info.title}: ${e.message}`);
  }
}, new NewMessage({}));

console.log("Telegram userbot is running. Press Ctrl+C to stop.");
process.on("SIGINT", async () => {
  await client.disconnect();
  process.exit(0);
});