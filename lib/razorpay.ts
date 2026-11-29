import Razorpay from "razorpay";
import crypto from "crypto";

/**
 * Razorpay Payment Gateway & Automated Webhook Helper
 * Supports official UPI, QR, NetBanking, Cards, and automated webhooks.
 */

export function getRazorpayKeys() {
  const keyId =
    process.env.RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";

  return {
    keyId: keyId.trim(),
    keySecret: keySecret.trim(),
    webhookSecret: webhookSecret.trim(),
    isConfigured: Boolean(keyId.trim() && keySecret.trim()),
  };
}

export function getRazorpayClient(): Razorpay | null {
  const { keyId, keySecret, isConfigured } = getRazorpayKeys();
  if (!isConfigured) return null;

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

/**
 * Creates a Razorpay Order
 * @param amountInRupees Amount in INR (e.g. 500 for ₹500)
 * @param receipt Unique receipt identifier
 * @param notes Custom metadata attached to the order (studentId, admissionNo, etc.)
 */
export async function createRazorpayOrder({
  amountInRupees,
  receipt,
  notes = {},
}: {
  amountInRupees: number;
  receipt: string;
  notes?: Record<string, string>;
}) {
  const { keyId, isConfigured } = getRazorpayKeys();
  const client = getRazorpayClient();

  const amountInPaise = Math.round(Number(amountInRupees) * 100);

  // If Razorpay keys are not yet configured in .env.local, provide demo/sandbox order
  if (!client || !isConfigured) {
    const demoOrderId = `order_demo_${Date.now()}`;
    return {
      success: true,
      isDemo: true,
      order: {
        id: demoOrderId,
        entity: "order",
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes,
      },
      keyId: keyId || "rzp_test_placeholder",
    };
  }

  const order = await client.orders.create({
    amount: amountInPaise,
    currency: "INR",
    receipt: receipt.slice(0, 40),
    notes,
  });

  return {
    success: true,
    isDemo: false,
    order,
    keyId,
  };
}

/**
 * Verifies Razorpay Payment Signature (HMAC-SHA256)
 */
export function verifyRazorpayPaymentSignature({
  orderId,
  paymentId,
  signature,
}: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getRazorpayKeys();

  // If in demo mode
  if (orderId.startsWith("order_demo_")) {
    return true;
  }

  if (!keySecret) return false;

  const generatedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return generatedSignature === signature;
}

/**
 * Verifies Razorpay Webhook Signature (HMAC-SHA256)
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  customSecret?: string
): boolean {
  const secret = customSecret || getRazorpayKeys().webhookSecret;
  if (!secret || !signature) return false;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return expectedSignature === signature;
}
