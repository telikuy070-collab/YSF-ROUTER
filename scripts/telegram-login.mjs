import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";

const ENV_FILE = process.env.TELEGRAM_ENV_FILE || ".env.telegram.local";
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const interactive = Boolean(process.stdin.isTTY);
const rl = readline.createInterface({ input, output });
const codeFile = process.env.TELEGRAM_CODE_FILE || "";

async function prompt(question, envValue) {
  if (envValue) return envValue;
  if (!interactive) throw new Error(`${question.trim()} is not set`);
  return rl.question(question);
}

const apiId = Number(await prompt("Telegram API ID: ", process.env.TELEGRAM_API_ID));
const apiHash = await prompt("Telegram API hash: ", process.env.TELEGRAM_API_HASH);
if (!apiId || !apiHash) {
  console.error("TELEGRAM_API_ID and TELEGRAM_API_HASH are required");
  process.exit(1);
}

async function readCodeFromFile() {
  console.log(`CODE_NEEDED waiting for code in ${codeFile}`);
  for (let i = 0; i < 600; i++) {
    if (fs.existsSync(codeFile)) {
      const code = fs.readFileSync(codeFile, "utf8").trim();
      fs.unlinkSync(codeFile);
      if (code) {
        console.log("CODE_RECEIVED");
        return code;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Timed out waiting for the Telegram code file");
}

const client = new TelegramClient(new StringSession(process.env.TELEGRAM_SESSION || ""), apiId, apiHash, {
  connectionRetries: 5,
});

await client.start({
  phoneNumber: async () => prompt("Phone (+996...): ", process.env.TELEGRAM_PHONE),
  password: async () =>
    process.env.TELEGRAM_2FA_PASSWORD || (interactive ? rl.question("2FA password (if enabled): ") : ""),
  phoneCode: async () => (codeFile ? readCodeFromFile() : rl.question("Code from Telegram: ")),
  onError: (error) => console.error(error.message),
});

const chatsInput =
  process.env.TELEGRAM_CHATS ?? (interactive ? await rl.question("Chats/usernames comma-separated (optional, can add later via UI or bot): ") : "");
const chats = chatsInput.split(",").map((s) => s.trim()).filter(Boolean);

const lines = [
  `TELEGRAM_API_ID=${apiId}`,
  `TELEGRAM_API_HASH=${apiHash}`,
  `TELEGRAM_SESSION=${client.session.save()}`,
  `TELEGRAM_CHATS=${chats.join(",")}`,
  `TELEGRAM_HISTORY_LIMIT=${process.env.TELEGRAM_HISTORY_LIMIT || 50}`,
];
if (process.env.TELEGRAM_ALL_CHATS) lines.push(`TELEGRAM_ALL_CHATS=${process.env.TELEGRAM_ALL_CHATS}`);
fs.mkdirSync(path.dirname(path.resolve(ENV_FILE)), { recursive: true });
fs.writeFileSync(ENV_FILE, lines.join("\n") + "\n", "utf8");
await client.disconnect();
rl.close();
console.log(`Session saved to ${ENV_FILE}. Run: npm run telegram:watch`);
console.log("Chats can be added later via the Telegram page or /addchat command.");
