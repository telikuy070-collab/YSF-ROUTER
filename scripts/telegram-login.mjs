import fs from "node:fs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";

const ENV_FILE = ".env.telegram.local";
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const rl = readline.createInterface({ input, output });
const apiId = Number(process.env.TELEGRAM_API_ID || (await rl.question("Telegram API ID: ")));
const apiHash = process.env.TELEGRAM_API_HASH || (await rl.question("Telegram API hash: "));
if (!apiId || !apiHash) {
  console.error("TELEGRAM_API_ID and TELEGRAM_API_HASH are required");
  process.exit(1);
}

const client = new TelegramClient(new StringSession(process.env.TELEGRAM_SESSION || ""), apiId, apiHash, {
  connectionRetries: 5,
});

await client.start({
  phoneNumber: async () => rl.question("Phone (+996...): "),
  password: async () => rl.question("2FA password (if enabled): "),
  phoneCode: async () => rl.question("Code from Telegram: "),
  onError: (error) => console.error(error.message),
});

const chatsInput = process.env.TELEGRAM_CHATS || (await rl.question("Chats/usernames comma-separated (optional, can add later via UI or bot): "));
const chats = chatsInput.split(",").map((s) => s.trim()).filter(Boolean);

const lines = [
  `TELEGRAM_API_ID=${apiId}`,
  `TELEGRAM_API_HASH=${apiHash}`,
  `TELEGRAM_SESSION=${client.session.save()}`,
  `TELEGRAM_CHATS=${chats.join(",")}`,
  "TELEGRAM_HISTORY_LIMIT=50",
];
fs.writeFileSync(ENV_FILE, lines.join("\n") + "\n", "utf8");
await client.disconnect();
rl.close();
console.log(`Session saved to ${ENV_FILE}. Run: npm run telegram:watch`);
console.log("Chats can be added later via the Telegram page or /addchat command.");
