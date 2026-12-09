export type TelegramRecipient = "tim" | "wife";

const CHAT_ID_ENV: Record<TelegramRecipient, string> = {
  tim: "TELEGRAM_CHAT_ID_TIM",
  wife: "TELEGRAM_CHAT_ID_WIFE",
};

// Messages can only go to chat ids configured on the server; the caller picks
// a name, never a raw chat id.
export async function sendTelegramMessage(recipient: TelegramRecipient, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env[CHAT_ID_ENV[recipient]]?.trim();
  if (!token || !chatId) {
    throw new Error(`Telegram is not configured: set TELEGRAM_BOT_TOKEN and ${CHAT_ID_ENV[recipient]}.`);
  }

  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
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
