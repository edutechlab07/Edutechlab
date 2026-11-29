import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";

export async function POST(req: NextRequest) {
  try {
    const keyId =
      process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Razorpay credentials are not configured on server" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { amount, currency = "INR", receipt, notes = {} } = body;

    // Validate amount: minimum 100 paise (₹1)
    const amountInPaise = Number(amount);
    if (isNaN(amountInPaise) || amountInPaise < 100) {
      return NextResponse.json(
        {
          error:
            "Invalid amount. Amount must be in paise and at least 100 paise (₹1).",
        },
        { status: 400 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const receiptId =
      receipt || `rcpt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const order = await razorpay.orders.create({
      amount: Math.round(amountInPaise),
      currency: currency || "INR",
      receipt: String(receiptId).slice(0, 40),
      notes: typeof notes === "object" && notes !== null ? notes : {},
    });

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      key_id: keyId,
    });
  } catch (error: any) {
    console.error("Razorpay create-order error:", error);

    // Auth failures from Razorpay
    if (
      error?.statusCode === 401 ||
      error?.error?.code === "BAD_REQUEST_ERROR" ||
      error?.statusCode === 400
    ) {
      return NextResponse.json(
        {
          error:
            error?.error?.description ||
            error?.message ||
            "Authentication failed with Razorpay API",
        },
        { status: error?.statusCode || 401 }
      );
    }

    return NextResponse.json(
      { error: error?.message || "Failed to create Razorpay order" },
      { status: 500 }
    );
  }
}
