export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  const databaseConfigured = Boolean(
    process.env.SUPABASE_URL?.trim()
    && (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  );
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim()
    && process.env.TELEGRAM_WEBHOOK_SECRET?.trim(),
  );
  const midtransConfigured = Boolean(
    process.env.MIDTRANS_SERVER_KEY?.trim()
    && process.env.MIDTRANS_SIGNATURE_SECRET?.trim(),
  );

  return Response.json({
    status: "ok",
    telegramConfigured: databaseConfigured && telegramConfigured,
    paymentsConfigured: databaseConfigured && telegramConfigured && midtransConfigured,
  });
}
