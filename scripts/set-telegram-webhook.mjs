const baseUrl = process.env.APP_BASE_URL?.trim();
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

if (!baseUrl || !token || !secret) {
  console.error("Fill APP_BASE_URL, TELEGRAM_BOT_TOKEN, and TELEGRAM_WEBHOOK_SECRET first.");
  process.exitCode = 1;
} else if (!/^https:\/\//i.test(baseUrl)) {
  console.error("APP_BASE_URL must use HTTPS before setting a Telegram webhook.");
  process.exitCode = 1;
} else if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  console.error("TELEGRAM_WEBHOOK_SECRET must use only letters, numbers, underscores, or hyphens.");
  process.exitCode = 1;
} else {
  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: `${baseUrl.replace(/\/$/, "")}/api/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ["message", "business_connection", "business_message", "callback_query"],
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    console.error(`Telegram setWebhook failed with HTTP ${response.status}.`);
    process.exitCode = 1;
  } else {
    console.log("Telegram webhook configured.");
  }
}
