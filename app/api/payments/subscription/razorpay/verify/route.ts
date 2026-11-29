import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import { autoApproveSubscriptionPayment } from "@/lib/subscription-approval";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderId,
      paymentId,
      signature,
      orgId,
      amount,
      studentLimit = 100,
      plan = "standard",
      paymentCategory = "monthly",
      joiningFeePortion = 0,
      couponCode,
      discountAmount = 0,
      walletDeduction = 0,
    } = body;

    if (!orderId || !paymentId || !orgId) {
      return NextResponse.json(
        { error: "orderId, paymentId, and orgId are required for subscription verification." },
        { status: 400 }
      );
    }

    // 1. Verify HMAC-SHA256 signature
    const isValid = verifyRazorpayPaymentSignature({
      orderId: String(orderId),
      paymentId: String(paymentId),
      signature: String(signature || ""),
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Subscription payment signature verification failed. Untrusted payment attempt." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 2. Autonomous Activation & Approval
    const approvalResult = await autoApproveSubscriptionPayment({
      admin,
      orgId: String(orgId),
      amount: Number(amount || 0),
      paymentId: String(paymentId),
      studentLimit: Number(studentLimit || 100),
      paymentCategory: String(paymentCategory || "monthly"),
      joiningFeePortion: Number(joiningFeePortion || 0),
      couponCode: couponCode ? String(couponCode) : undefined,
      discountAmount: Number(discountAmount || 0),
      walletDeduction: Number(walletDeduction || 0),
      plan: String(plan || "standard"),
    });

    return NextResponse.json({
      success: true,
      approvalResult,
      message: "School subscription successfully activated and renewed with zero admin intervention!",
    });
  } catch (err: any) {
    console.error("Subscription payment verify error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to verify and activate subscription." },
      { status: 500 }
    );
  }
}
