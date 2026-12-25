import { createHash, timingSafeEqual } from "node:crypto";
import { requiredEnv } from "@/lib/env";

export interface MidtransNotification {
  order_id?: string;
  transaction_id?: string;
  transaction_status?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  fraud_status?: string;
  settlement_time?: string;
}

interface MidtransAction {
  name?: string;
  url?: string;
}

interface MidtransChargeResponse {
  order_id?: string;
  transaction_id?: string;
  transaction_status?: string;
  gross_amount?: string;
  actions?: MidtransAction[];
}

export interface QrisPayment {
  providerReference: string;
  qrImageUrl: string;
  qrImage: Buffer;
  expiresAt: string;
}

export function isMidtransSandbox(): boolean {
  const environment = (process.env.MIDTRANS_ENVIRONMENT ?? "sandbox").trim().toLowerCase();
  if (environment === "sandbox") return true;
  if (environment === "production") return false;
  throw new Error("MIDTRANS_ENVIRONMENT must be sandbox or production");
}

function midtransBaseUrl(): string {
  return isMidtransSandbox() ? "https://api.sandbox.midtrans.com" : "https://api.midtrans.com";
}

function parseIdrAmount(value: string): bigint | undefined {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = BigInt(match[1]) * 100n + BigInt(fraction || "0");
  if (cents % 100n !== 0n) return undefined;
  return cents / 100n;
}

export async function downloadQrisImage(qrImageUrl: string): Promise<Buffer> {
  const serverKey = requiredEnv("MIDTRANS_SERVER_KEY");
  let imageUrl: URL;
  try {
    imageUrl = new URL(qrImageUrl);
  } catch {
    throw new Error("Midtrans returned an invalid QR code URL");
  }
  const allowedQrOrigins = new Set([
    "https://api.midtrans.com",
    "https://api.sandbox.midtrans.com",
    "https://merchants-app.midtrans.com",
    "https://merchants-app.sbx.midtrans.com",
  ]);
  if (!allowedQrOrigins.has(imageUrl.origin)) {
    throw new Error(`Midtrans returned an unsupported QR code origin: ${imageUrl.origin}`);
  }

  const authorization = Buffer.from(`${serverKey}:`, "utf8").toString("base64");
  const response = await fetch(imageUrl, {
    headers: { authorization: `Basic ${authorization}` },
    cache: "no-store",
  });
  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!response.ok || !contentType?.startsWith("image/")) {
    throw new Error(`Midtrans QR image request failed with HTTP ${response.status}`);
  }
  const imageBytes = Buffer.from(await response.arrayBuffer());
  if (imageBytes.length === 0 || imageBytes.length > 10 * 1024 * 1024) {
    throw new Error("Midtrans returned an unusable QR image");
  }
  return imageBytes;
}

export async function createQrisPayment(input: {
  orderNumber: string;
  amount: number;
  productName: string;
  expiryMinutes: number;
}): Promise<QrisPayment> {
  const serverKey = requiredEnv("MIDTRANS_SERVER_KEY");
  const acquirer = (process.env.MIDTRANS_QRIS_ACQUIRER ?? "gopay").trim().toLowerCase();
  if (acquirer !== "gopay" && acquirer !== "airpay_shopee") {
    throw new Error("MIDTRANS_QRIS_ACQUIRER must be gopay or airpay_shopee");
  }

  const authorization = Buffer.from(`${serverKey}:`, "utf8").toString("base64");
  const response = await fetch(`${midtransBaseUrl()}/v2/charge`, {
    method: "POST",
    headers: {
      accept: "application/json",
      authorization: `Basic ${authorization}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      payment_type: "qris",
      transaction_details: {
        order_id: input.orderNumber,
        gross_amount: input.amount,
      },
      item_details: [{
        id: input.orderNumber,
        price: input.amount,
        quantity: 1,
        name: input.productName.slice(0, 50),
      }],
      qris: { acquirer },
      custom_expiry: { expiry_duration: input.expiryMinutes, unit: "minute" },
    }),
    cache: "no-store",
  });

  const result = (await response.json().catch(() => null)) as MidtransChargeResponse | null;
  if (!response.ok || !result?.transaction_id || result.order_id !== input.orderNumber) {
    throw new Error(`Midtrans QRIS request failed with HTTP ${response.status}`);
  }
  if (result.transaction_status !== "pending") {
    throw new Error("Midtrans did not create a pending QRIS transaction");
  }
  if (parseIdrAmount(result.gross_amount ?? "") !== BigInt(input.amount)) {
    throw new Error("Midtrans returned a different QRIS amount");
  }

  const qrImageUrl = result.actions?.find((action) => action.name === "generate-qr-code-v2")?.url
    ?? result.actions?.find((action) => action.name === "generate-qr-code")?.url;
  if (!qrImageUrl || !qrImageUrl.startsWith("https://")) {
    throw new Error("Midtrans did not return a usable QR code URL");
  }

  const imageBytes = await downloadQrisImage(qrImageUrl);

  return {
    providerReference: result.transaction_id,
    qrImageUrl,
    qrImage: imageBytes,
    expiresAt: new Date(Date.now() + input.expiryMinutes * 60_000).toISOString(),
  };
}

export function verifyMidtransNotification(notification: MidtransNotification): boolean {
  const signatureSecret = process.env.MIDTRANS_SIGNATURE_SECRET?.trim();
  if (!signatureSecret || !notification.order_id || !notification.status_code
    || !notification.gross_amount || !notification.signature_key) {
    return false;
  }

  const expected = createHash("sha512")
    .update(`${notification.order_id}${notification.status_code}${notification.gross_amount}${signatureSecret}`)
    .digest();
  let received: Buffer;
  try {
    received = Buffer.from(notification.signature_key, "hex");
  } catch {
    return false;
  }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function getNotificationAmount(notification: MidtransNotification): bigint {
  const amount = parseIdrAmount(notification.gross_amount ?? "");
  if (amount === undefined) throw new Error("Invalid Midtrans amount");
  return amount;
}

export function normalizeMidtransStatus(notification: MidtransNotification): string {
  if (notification.transaction_status === "settlement" || notification.transaction_status === "capture") {
    if (notification.status_code !== "200" || notification.fraud_status === "deny") return "deny";
  }
  return notification.transaction_status ?? "pending";
}

export function parseMidtransDate(value: string | undefined): string | null {
  if (!value) return null;
  const timestamp = value.trim()
    .replace(/^(\d{4}-\d{2}-\d{2})\s+/, "$1T")
    .replace(/\s+([+-]\d{2}:?\d{2}|Z)$/i, "$1");
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp);
  const normalized = timestamp
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2")
    + (hasTimezone ? "" : "+07:00");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
