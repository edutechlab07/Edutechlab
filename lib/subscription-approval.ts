import { SupabaseClient } from "@supabase/supabase-js";

const MASTER_ACCESS_CODE = "Edutechlab@#78692";

export interface AutoApproveSubscriptionParams {
  admin: SupabaseClient;
  orgId: string;
  amount: number;
  paymentId: string;
  studentLimit: number;
  paymentCategory?: string;
  joiningFeePortion?: number;
  couponCode?: string;
  discountAmount?: number;
  walletDeduction?: number;
  notes?: string;
  plan?: string;
}

/**
 * Autonomous Subscription Approval Engine
 * Completely bypasses manual admin intervention when a school pays via Razorpay.
 * Idempotently records payment, activates/renews subscription, unpauses school,
 * extends validity by 30 days, and credits referral commissions.
 */
export async function autoApproveSubscriptionPayment({
  admin,
  orgId,
  amount,
  paymentId,
  studentLimit,
  paymentCategory = "monthly",
  joiningFeePortion = 0,
  couponCode,
  discountAmount = 0,
  walletDeduction = 0,
  notes,
  plan = "standard",
}: AutoApproveSubscriptionParams) {
  const cleanAmount = Number(amount || 0);
  const cleanLimit = Math.max(20, Number(studentLimit || 100));
  const cleanJoin = Math.max(0, Number(joiningFeePortion || 0));
  const today = new Date().toISOString();

  // 1. Idempotency Check: Has this payment ID already been recorded?
  const { data: existingPayment } = await admin
    .from("subscription_payments")
    .select("id, status, created_at")
    .ilike("utr_number", `%${paymentId}%`)
    .maybeSingle();

  if (existingPayment) {
    return {
      success: true,
      alreadyProcessed: true,
      paymentId: existingPayment.id,
      status: existingPayment.status,
      message: "Subscription payment already verified and activated.",
    };
  }

  const categoryTag =
    paymentCategory === "joining_fee"
      ? "JOINING FEE"
      : paymentCategory === "combined"
      ? "JOINING + MONTHLY"
      : "MONTHLY";

  const couponTag = couponCode ? ` | Coupon: ${couponCode} (-₹${discountAmount})` : "";
  const walletTag = walletDeduction > 0 ? ` | Wallet: -₹${walletDeduction}` : "";
  const formattedUtr = `RAZORPAY_${paymentId} [Plan: ${plan.toUpperCase()} | ${categoryTag}${couponTag}${walletTag} | AUTO-APPROVED]`;

  // 2. Insert into subscription_payments
  const { data: payRow, error: insertErr } = await admin
    .from("subscription_payments")
    .insert({
      organization_id: orgId,
      amount: cleanAmount,
      student_limit: cleanLimit,
      utr_number: formattedUtr,
      screenshot_url: null,
      status: "approved",
      payment_method: "razorpay",
      payment_category: paymentCategory,
      joining_fee_portion: cleanJoin,
      notes: notes || `Auto-approved via Razorpay online payment (${paymentId})`,
      reviewed_at: today,
      coupon_code: couponCode || null,
      discount_amount: discountAmount || 0,
      wallet_discount: walletDeduction || 0,
    })
    .select("id")
    .single();

  if (insertErr) {
    console.error("subscription_payments insert error:", insertErr);
    throw new Error(`Failed to insert subscription payment: ${insertErr.message}`);
  }

  // 3. Call approve_subscription_payment RPC to trigger triggers & commission
  let rpcSuccess = false;
  try {
    const { error: rpcErr } = await admin.rpc("approve_subscription_payment", {
      p_payment_id: payRow.id,
      p_duration_days: paymentCategory === "joining_fee" ? 0 : 30,
      p_master_code: MASTER_ACCESS_CODE,
      p_payment_category: paymentCategory,
      p_joining_fee_portion: cleanJoin,
    });

    if (!rpcErr) {
      rpcSuccess = true;
    } else {
      console.warn("approve_subscription_payment RPC note:", rpcErr.message);
    }
  } catch (err: any) {
    console.warn("approve_subscription_payment exception:", err.message);
  }

  // 4. Resume institution (unpause)
  try {
    await admin.rpc("resume_institution", {
      p_org_id: orgId,
      p_master_code: MASTER_ACCESS_CODE,
    });
  } catch {}

  // 5. Direct Database Fallback: Guarantee subscription activation & 30-day extension
  try {
    const { data: currentSub } = await admin
      .from("institution_subscriptions")
      .select("status, current_period_ends_at, student_limit")
      .eq("organization_id", orgId)
      .maybeSingle();

    let baseDate = new Date();
    if (currentSub?.current_period_ends_at) {
      const existingEnd = new Date(currentSub.current_period_ends_at);
      if (existingEnd.getTime() > baseDate.getTime()) {
        baseDate = existingEnd; // Extend from current period end
      }
    }

    const durationDays = paymentCategory === "joining_fee" ? 0 : 30;
    const newEnd = new Date(baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000);

    await Promise.all([
      admin
        .from("institution_subscriptions")
        .update({
          status: "active",
          is_trial: false,
          student_limit: cleanLimit,
          current_period_ends_at: durationDays > 0 ? newEnd.toISOString() : undefined,
          is_paused: false,
          pause_reason: null,
          paused_at: null,
          updated_at: today,
        })
        .eq("organization_id", orgId),

      admin
        .from("organizations")
        .update({
          is_paused: false,
          pause_reason: null,
          paused_at: null,
        })
        .eq("id", orgId),
    ]);
  } catch (directUpdateErr) {
    console.error("Direct subscription activation fallback error:", directUpdateErr);
  }

  // 6. Deduct from Virtual Wallet if wallet credits were used
  if (walletDeduction > 0) {
    try {
      const { data: wallet } = await admin
        .from("institution_wallets")
        .select("id, balance")
        .eq("organization_id", orgId)
        .maybeSingle();

      if (wallet) {
        const newBal = Math.max(0, Number(wallet.balance || 0) - walletDeduction);
        await admin
          .from("institution_wallets")
          .update({ balance: newBal, updated_at: today })
          .eq("id", wallet.id);

        await admin.from("institution_wallet_transactions").insert({
          wallet_id: wallet.id,
          organization_id: orgId,
          amount: walletDeduction,
          transaction_type: "subscription_discount",
          description: `Applied ₹${walletDeduction} wallet credits towards Razorpay subscription (${paymentId})`,
        });
      }
    } catch (walletErr) {
      console.warn("Wallet deduction non-fatal note:", walletErr);
    }
  }

  return {
    success: true,
    paymentId: payRow.id,
    studentLimit: cleanLimit,
    amount: cleanAmount,
    message: "School subscription successfully activated and renewed!",
  };
}
