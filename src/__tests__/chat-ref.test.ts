import { describe, expect, it } from "vitest";
import {
  extractChatRefs,
  normalizeChatRef,
} from "../../supabase/functions/_shared/chat-ref";

describe("telegram chat ref normalization", () => {
  it("normalizes public links and usernames", () => {
    expect(normalizeChatRef("https://t.me/MyChannel")).toBe("@mychannel");
    expect(normalizeChatRef("t.me/mychannel/")).toBe("@mychannel");
    expect(normalizeChatRef("https://t.me/mychannel/123")).toBe("@mychannel");
    expect(normalizeChatRef("https://telegram.me/my_channel")).toBe("@my_channel");
    expect(normalizeChatRef("tg://resolve?domain=my_channel")).toBe("@my_channel");
    expect(normalizeChatRef("@My_Channel,")).toBe("@my_channel");
  });

  it("normalizes private ids and invite links", () => {
    expect(normalizeChatRef("https://t.me/c/1234567890/45")).toBe("-1001234567890");
    expect(normalizeChatRef("-1001234567890")).toBe("-1001234567890");
    expect(normalizeChatRef("https://t.me/+AbCdEfGh123")).toBe("+AbCdEfGh123");
    expect(normalizeChatRef("https://t.me/joinchat/AbCdEfGh123")).toBe("+AbCdEfGh123");
    expect(normalizeChatRef("tg://join?invite=AbCdEfGh123")).toBe("+AbCdEfGh123");
  });

  it("rejects non-telegram and too-short values", () => {
    expect(normalizeChatRef("https://example.com/channel")).toBeNull();
    expect(normalizeChatRef("@abc")).toBeNull();
    expect(normalizeChatRef("https://t.me/+short")).toBeNull();
    expect(normalizeChatRef("")).toBeNull();
  });

  it("extracts refs from a normal message", () => {
    const { refs, invalid } = extractChatRefs(
      "Добавь https://t.me/first_channel и @second_chat, а также -1001234567890"
    );
    expect(refs).toEqual(["@first_channel", "@second_chat", "-1001234567890"]);
    expect(invalid).toEqual([]);
  });

  it("does not treat phone numbers or codes as chats", () => {
    expect(extractChatRefs("+996700000000").refs).toEqual([]);
    expect(extractChatRefs("12345").refs).toEqual([]);
    expect(extractChatRefs("мой номер 0555000000").refs).toEqual([]);
  });

  it("reports invalid telegram links", () => {
    const { refs, invalid } = extractChatRefs("https://t.me/+short");
    expect(refs).toEqual([]);
    expect(invalid).toEqual(["https://t.me/+short"]);
  });
});
