export function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

export function getSupabaseServerKey(): string {
  return optionalEnv("SUPABASE_SECRET_KEY")
    ?? optionalEnv("SUPABASE_SERVICE_ROLE_KEY")
    ?? requiredEnv("SUPABASE_SECRET_KEY");
}

export function getOrderExpiryMinutes(): number {
  const raw = optionalEnv("ORDER_EXPIRY_MINUTES") ?? "15";
  const value = Number(raw);
  const acquirer = (optionalEnv("MIDTRANS_QRIS_ACQUIRER") ?? "gopay").toLowerCase();
  if (acquirer !== "gopay" && acquirer !== "airpay_shopee") {
    throw new Error("MIDTRANS_QRIS_ACQUIRER must be gopay or airpay_shopee");
  }
  const maximum = acquirer === "airpay_shopee" ? 7200 : 10080;
  if (!Number.isInteger(value) || value < 15 || value > maximum) {
    throw new Error(`ORDER_EXPIRY_MINUTES must be an integer between 15 and ${maximum} for this QRIS acquirer`);
  }
  return value;
}

export function getAdminContactUrl(): string | undefined {
  const value = optionalEnv("ADMIN_CONTACT_URL");
  if (!value) return undefined;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("ADMIN_CONTACT_URL must be a valid HTTPS URL");
  }
  if (url.protocol !== "https:") {
    throw new Error("ADMIN_CONTACT_URL must use HTTPS");
  }
  return url.toString();
}
