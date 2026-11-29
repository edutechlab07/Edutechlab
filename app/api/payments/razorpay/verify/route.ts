import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderId,
      paymentId,
      signature,
      studentId,
      amount,
      feeMonthId,
    } = body;

    if (!orderId || !paymentId || !studentId) {
      return NextResponse.json(
        { error: "orderId, paymentId, and studentId are required for verification." },
        { status: 400 }
      );
    }

    // Verify HMAC-SHA256 signature
    const isValid = verifyRazorpayPaymentSignature({
      orderId: String(orderId),
      paymentId: String(paymentId),
      signature: String(signature || ""),
    });

    if (!isValid) {
      return NextResponse.json(
        { error: "Payment signature verification failed. Untrusted payment attempt." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Check if this payment is already recorded (Idempotency)
    const { data: existingPayment } = await admin
      .from("fee_payments")
      .select("id, receipt_no, amount, paid_on")
      .eq("reference", paymentId)
      .maybeSingle();

    if (existingPayment) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        paymentId: existingPayment.id,
        receiptNo: existingPayment.receipt_no,
        amount: existingPayment.amount,
        paidOn: existingPayment.paid_on,
        message: "Payment already verified and recorded.",
      });
    }

    // Fetch student info
    const { data: student, error: stErr } = await admin
      .from("students")
      .select("id, admission_no, first_name, last_name, organization_id")
      .eq("id", studentId)
      .single();

    if (stErr || !student) {
      return NextResponse.json(
        { error: "Student not found for payment recording." },
        { status: 404 }
      );
    }

    const numAmount = Number(amount || 0);
    const today = new Date().toISOString().slice(0, 10);
    const receiptNo =
      "REC-" +
      today.replace(/-/g, "").slice(0, 6) +
      "-" +
      Math.floor(1000 + Math.random() * 9000);

    // Insert fee_payments row
    const { data: payRow, error: payErr } = await admin
      .from("fee_payments")
      .insert({
        organization_id: student.organization_id,
        student_id: student.id,
        amount: numAmount,
        paid_on: today,
        method: "online_upi",
        reference: paymentId,
        fee_month_id: feeMonthId || null,
        receipt_no: receiptNo,
        idempotency_key: `razorpay_${paymentId}`,
        note: `Online payment via Razorpay (${paymentId}) - Order: ${orderId}`,
      })
      .select("id, receipt_no")
      .single();

    if (payErr) {
      console.error("Fee payment insert error:", payErr);
      return NextResponse.json(
        { error: "Failed to record payment in database: " + payErr.message },
        { status: 500 }
      );
    }

    // Allocate payment across unpaid student_fee_months (FIFO)
    try {
      const { data: unpaidMonths } = await admin
        .from("student_fee_months")
        .select("id, amount_due, amount_paid, status, fee_month")
        .eq("student_id", student.id)
        .neq("status", "paid")
        .order("fee_month", { ascending: true });

      if (unpaidMonths && unpaidMonths.length > 0) {
        let remaining = numAmount;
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
      console.warn("Fee month allocation non-fatal error:", allocErr);
    }

    return NextResponse.json({
      success: true,
      paymentId: payRow?.id,
      receiptNo: payRow?.receipt_no || receiptNo,
      amount: numAmount,
      paidOn: today,
      studentName: `${student.first_name} ${student.last_name || ""}`.trim(),
      message: "Payment successfully verified and receipt generated!",
    });
  } catch (err: any) {
    console.error("Razorpay verify error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to verify Razorpay payment." },
      { status: 500 }
    );
  }
}
