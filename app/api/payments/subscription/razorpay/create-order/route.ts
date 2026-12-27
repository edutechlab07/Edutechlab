import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRazorpayOrder } from "@/lib/razorpay";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orgId,
      plan = "standard",
      studentLimit = 100,
      amount,
      paymentCategory = "monthly",
      joiningFeePortion = 0,
      couponCode,
      discountAmount = 0,
      walletDeduction = 0,
    } = body;

    const numAmount = Number(amount);
    if (!orgId || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: "Valid organization ID and positive payment amount are required." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Enforce Admin Payment Gateway Switch: block Razorpay checkout when paused in Super Admin
    const { data: platformCfg } = await admin
      .from("platform_settings")
      .select("razorpay_enabled")
      .eq("id", "global")
      .maybeSingle();

    if (platformCfg && platformCfg.razorpay_enabled === false) {
      return NextResponse.json(
        {
          error:
            "Razorpay online gateway is currently paused by Platform Admin. Please use Business UPI QR Code for payment.",
        },
        { status: 403 }
      );
    }

    // Fetch Organization info
    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .select("id, name")
      .eq("id", orgId)
      .single();

    if (orgErr || !org) {
      return NextResponse.json(
        { error: "Institution organization record not found." },
        { status: 404 }
      );
    }

    const receiptTag = `SUB-${org.id.slice(0, 6)}-${Date.now().toString().slice(-6)}`;
    const categoryTitle =
      paymentCategory === "joining_fee"
        ? "One-Time Software Joining Fee"
        : paymentCategory === "combined"
        ? `Joining Fee + ${plan.toUpperCase()} Plan Renewal`
        : `Monthly Software Subscription (${plan.toUpperCase()} - ${studentLimit} Students)`;

    // Create Razorpay Order
    const orderResult = await createRazorpayOrder({
      amountInRupees: numAmount,
      receipt: receiptTag,
      notes: {
        isSubscription: "true",
        type: "software_subscription",
        orgId: org.id,
        orgName: org.name,
        plan: String(plan),
        studentLimit: String(studentLimit),
        paymentCategory: String(paymentCategory),
        joiningFeePortion: String(joiningFeePortion || 0),
        couponCode: couponCode ? String(couponCode) : "",
        discountAmount: String(discountAmount || 0),
        walletDeduction: String(walletDeduction || 0),
        purpose: categoryTitle,
      },
    });

    return NextResponse.json({
      success: true,
      orderId: orderResult.order.id,
      amount: orderResult.order.amount,
      currency: "INR",
      keyId: orderResult.keyId,
      isDemo: orderResult.isDemo,
      notes: orderResult.order.notes,
      organization: {
        id: org.id,
        name: org.name,
      },
      categoryTitle,
    });
  } catch (err: any) {
    console.error("Subscription create-order error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to initialize Razorpay subscription payment." },
      { status: 500 }
    );
  }
}
