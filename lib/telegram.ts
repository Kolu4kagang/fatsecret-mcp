import { z } from "zod";

export type TelegramRecipient = "tim" | "wife";

const CHAT_ID_ENV: Record<TelegramRecipient, string> = {
  tim: "TELEGRAM_CHAT_ID_TIM",
  wife: "TELEGRAM_CHAT_ID_WIFE",
};

// Telegram's limit for one message, title line included.
export const TELEGRAM_TEXT_LIMIT = 4096;

export const telegramTitleLinkSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\r\n]+$/, "title must be a single line")
    .describe("First line of the message, shown as a link"),
  url: z.url({ protocol: /^https$/ }).describe("https address the title opens"),
});

export type TelegramTitleLink = z.infer<typeof telegramTitleLinkSchema>;

export const telegramButtonSchema = z.object({
  text: z.string().trim().min(1).max(64).describe("Button label"),
  url: z.url({ protocol: /^https$/ }).describe("https address the button opens"),
});

export type TelegramButton = z.infer<typeof telegramButtonSchema>;

// A link title becomes the first line of the message. It is marked up with an
// entity instead of parse_mode, so the text never needs escaping.
function buildMessage(text: string, link?: TelegramTitleLink) {
  if (!link) return { text };
  const prefix = `${link.title}\n\n`;
  const room = TELEGRAM_TEXT_LIMIT - prefix.length;
  if (text.length > room) {
    throw new Error(`Message is too long: with this link title, text can be at most ${room} characters.`);
  }
  return {
    text: prefix + text,
    entities: [{ type: "text_link", offset: 0, length: link.title.length, url: link.url }],
    link_preview_options: { is_disabled: true },
  };
}

// Messages can only go to chat ids configured on the server; the caller picks
// a name, never a raw chat id.
export async function sendTelegramMessage(recipient: TelegramRecipient, text: string, link?: TelegramTitleLink, button?: TelegramButton) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env[CHAT_ID_ENV[recipient]]?.trim();
  if (!token || !chatId) {
    throw new Error(`Telegram is not configured: set TELEGRAM_BOT_TOKEN and ${CHAT_ID_ENV[recipient]}.`);
  }

  const message = {
    ...buildMessage(text, link),
    ...(button && { reply_markup: { inline_keyboard: [[{ text: button.text, url: button.url }]] } }),
  };

  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // The underlying error can carry the URL, which contains the bot token.
    throw new Error("Telegram request failed (network error or timeout).");
  }

  const body = (await response.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!response.ok || !body?.ok) {
    throw new Error(`Telegram rejected the message: ${body?.description ?? response.status}`);
  }
  return { sent: true, recipient };
}
