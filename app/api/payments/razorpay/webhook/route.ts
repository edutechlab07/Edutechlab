import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyRazorpayWebhookSignature, getRazorpayKeys } from "@/lib/razorpay";
import { autoApproveSubscriptionPayment } from "@/lib/subscription-approval";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";

    const { webhookSecret } = getRazorpayKeys();

    // Verify signature if webhook secret is configured
    if (webhookSecret) {
      const isValid = verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret);
      if (!isValid) {
        console.error("Razorpay webhook signature verification failed.");
        return NextResponse.json(
          { error: "Invalid webhook signature." },
          { status: 400 }
        );
      }
    } else {
      console.warn("RAZORPAY_WEBHOOK_SECRET not set. Processing in open verification mode.");
    }

    let payload: any = null;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const event = payload?.event;
    console.log(`Razorpay webhook received: ${event}`);

    // We handle payment.captured and order.paid
    if (event === "payment.captured" || event === "order.paid") {
      const paymentEntity =
        payload?.payload?.payment?.entity ||
        payload?.payload?.order?.entity?.payment ||
        null;

      if (!paymentEntity) {
        return NextResponse.json({ status: "ignored_no_payment_entity" });
      }

      const paymentId = paymentEntity.id; // e.g. pay_N23abc
      const amountInPaise = Number(paymentEntity.amount || 0);
      const amountInRupees = amountInPaise / 100;
      const notes = paymentEntity.notes || {};
      const method = paymentEntity.method || "online_upi";

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
      const admin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // =================================================================
      // CASE 1: SCHOOL SOFTWARE SUBSCRIPTION / JOINING FEE PAYMENT
      // (Bypasses human admin intervention and activates school immediately)
      // =================================================================
      const isSubscription =
        notes.isSubscription === "true" ||
        notes.type === "software_subscription" ||
        Boolean(notes.orgId && !notes.studentId);

      if (isSubscription && notes.orgId) {
        console.log(`Razorpay webhook: Auto-approving software subscription for org: ${notes.orgId}`);
        const subApproval = await autoApproveSubscriptionPayment({
          admin,
          orgId: String(notes.orgId),
          amount: amountInRupees,
          paymentId: String(paymentId),
          studentLimit: Number(notes.studentLimit || 100),
          paymentCategory: String(notes.paymentCategory || "monthly"),
          joiningFeePortion: Number(notes.joiningFeePortion || 0),
          couponCode: notes.couponCode || undefined,
          discountAmount: Number(notes.discountAmount || 0),
          walletDeduction: Number(notes.walletDeduction || 0),
          plan: String(notes.plan || "standard"),
          notes: `Webhook auto-confirmed subscription via Razorpay (${paymentId})`,
        });

        return NextResponse.json({
          status: "ok",
          type: "subscription_approved",
          subApproval,
        });
      }

      // =================================================================
      // CASE 2: STUDENT SCHOOL FEES PAYMENT
      // =================================================================
      const studentId = notes.studentId;
      const admissionNo = notes.admissionNo;
      const feeMonthId = notes.feeMonthId;

      // 1. Check idempotency: has this payment already been recorded?
      const { data: existing } = await admin
        .from("fee_payments")
        .select("id, receipt_no")
        .eq("reference", paymentId)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({
          status: "ok",
          message: "Payment already recorded.",
          paymentId: existing.id,
          receiptNo: existing.receipt_no,
        });
      }

      // 2. Resolve Student
      let student: any = null;
      if (studentId) {
        const { data: s } = await admin
          .from("students")
          .select("id, admission_no, organization_id, first_name, last_name")
          .eq("id", studentId)
          .maybeSingle();
        student = s;
      } else if (admissionNo) {
        const { data: s } = await admin
          .from("students")
          .select("id, admission_no, organization_id, first_name, last_name")
          .eq("admission_no", admissionNo)
          .maybeSingle();
        student = s;
      }

      if (!student) {
        console.warn("Webhook could not resolve student for payment:", paymentId, notes);
        return NextResponse.json({ status: "unresolved_student", paymentId });
      }

      const today = new Date().toISOString().slice(0, 10);
      const receiptNo =
        "REC-" +
        today.replace(/-/g, "").slice(0, 6) +
        "-" +
        Math.floor(1000 + Math.random() * 9000);

      // 3. Insert into fee_payments
      const { data: payRow, error: payErr } = await admin
        .from("fee_payments")
        .insert({
          organization_id: student.organization_id,
          student_id: student.id,
          amount: amountInRupees,
          paid_on: today,
          method: method === "upi" ? "online_upi" : `online_${method}`,
          reference: paymentId,
          fee_month_id: feeMonthId || null,
          receipt_no: receiptNo,
          idempotency_key: `razorpay_webhook_${paymentId}`,
          note: `Webhook auto-confirmed payment via Razorpay (${paymentId})`,
        })
        .select("id, receipt_no")
        .single();

      if (payErr) {
        console.error("Webhook fee_payments insert error:", payErr);
        return NextResponse.json(
          { error: "Database insert error: " + payErr.message },
          { status: 500 }
        );
      }

      // 4. Update student_fee_months FIFO
      try {
        const { data: unpaidMonths } = await admin
          .from("student_fee_months")
          .select("id, amount_due, amount_paid, status, fee_month")
          .eq("student_id", student.id)
          .neq("status", "paid")
          .order("fee_month", { ascending: true });

        if (unpaidMonths && unpaidMonths.length > 0) {
          let remaining = amountInRupees;
          for (const m of unpaidMonths) {
            if (remaining <= 0) break;
            const due = Number(m.amount_due || 0);
            const currentPaid = Number(m.amount_paid || 0);
            const outstanding = Math.max(0, due - currentPaid);

            if (outstanding > 0) {
              const alloc = Math.min(remaining, outstanding);
              const newPaid = currentPaid + alloc;
              const newStatus = newPaid >= due ? "paid" : "partial";

              await admin
                .from("student_fee_months")
                .update({
                  amount_paid: newPaid,
                  status: newStatus,
                  paid_on: today,
                })
                .eq("id", m.id);

              remaining -= alloc;
            }
          }
        }
      } catch (allocErr) {
        console.warn("Webhook fee allocation non-fatal error:", allocErr);
      }

      console.log(`Razorpay webhook payment successfully processed: ${paymentId} -> ${receiptNo}`);
      return NextResponse.json({
        status: "ok",
        processed: true,
        receiptNo,
        paymentId: payRow?.id,
      });
    }

    return NextResponse.json({ status: "ignored_event", event });
  } catch (err: any) {
    console.error("Razorpay webhook handler error:", err);
    return NextResponse.json(
      { error: err.message || "Webhook processing error" },
      { status: 500 }
    );
  }
}
