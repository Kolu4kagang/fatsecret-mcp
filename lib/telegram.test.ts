import { afterEach, describe, expect, it, vi } from "vitest";
import { sendTelegramMessage, telegramTitleLinkSchema } from "./telegram";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendTelegramMessage", () => {
  it("sends to the configured chat", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "t");
    vi.stubEnv("TELEGRAM_CHAT_ID_TIM", "42");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendTelegramMessage("tim", "hi")).resolves.toEqual({ sent: true, recipient: "tim" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ chat_id: "42", text: "hi" });
  });

  it("puts a link title on the first line", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "t");
    vi.stubEnv("TELEGRAM_CHAT_ID_TIM", "42");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    await sendTelegramMessage("tim", "hi", { title: "📊 Отчёт", url: "https://example.com/r" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      chat_id: "42",
      text: "📊 Отчёт\n\nhi",
      entities: [{ type: "text_link", offset: 0, length: 8, url: "https://example.com/r" }],
      link_preview_options: { is_disabled: true },
    });
  });

  it("adds a link button under the message", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "t");
    vi.stubEnv("TELEGRAM_CHAT_ID_TIM", "42");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    await sendTelegramMessage("tim", "hi", undefined, { text: "Отчёт", url: "https://example.com/r" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      chat_id: "42",
      text: "hi",
      reply_markup: { inline_keyboard: [[{ text: "Отчёт", url: "https://example.com/r" }]] },
    });
  });

  it("counts the title towards the message limit", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "t");
    vi.stubEnv("TELEGRAM_CHAT_ID_TIM", "42");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    const link = { title: "Report", url: "https://example.com/r" };
    const room = 4096 - link.title.length - 2;
    await expect(sendTelegramMessage("tim", "a".repeat(room), link)).resolves.toMatchObject({ sent: true });
    await expect(sendTelegramMessage("tim", "a".repeat(room + 1), link)).rejects.toThrow(`at most ${room} characters`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("accepts only a non-blank single-line title", () => {
    const url = "https://example.com/r";
    expect(telegramTitleLinkSchema.parse({ title: "  Report ", url }).title).toBe("Report");
    for (const title of ["   ", "a\nb", "a\rb"]) {
      expect(telegramTitleLinkSchema.safeParse({ title, url }).success).toBe(false);
    }
  });

  it("fails clearly when not configured", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    await expect(sendTelegramMessage("wife", "hi")).rejects.toThrow("not configured");
  });

  it("does not leak the token on network errors", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "secret-token");
    vi.stubEnv("TELEGRAM_CHAT_ID_TIM", "42");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("https://x/botsecret-token")));
    await expect(sendTelegramMessage("tim", "hi")).rejects.toThrow(/^Telegram request failed/);
  });
});
