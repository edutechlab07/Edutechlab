import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile, error: profErr } = await admin
      .from("profiles")
      .select("id, organization_id, role, is_active")
      .eq("id", user.id)
      .single();

    if (profErr || !callerProfile || callerProfile.is_active === false) {
      return NextResponse.json({ error: "Staff profile inactive or missing." }, { status: 403 });
    }

    const role = String(callerProfile.role || "").toLowerCase();
    const isAdmin = ["owner", "admin", "super_admin", "platform_owner"].includes(role);
    if (!isAdmin) {
      const { data: permRows } = await admin
        .from("staff_permissions")
        .select("enabled, permissions(code)")
        .eq("organization_id", callerProfile.organization_id)
        .eq("staff_id", user.id)
        .eq("enabled", true);

      const hasFeeManage = (permRows || []).some((r: any) => r.permissions?.code === "fees.manage");
      if (!hasFeeManage) {
        return NextResponse.json({ error: "You do not have fees.manage permission." }, { status: 403 });
      }
    }

    const body = await req.json();
    const { requestId, action, rejectionReason } = body;

    if (!requestId || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "requestId and action ('approve' | 'reject') are required." }, { status: 400 });
    }

    const { data: feeReq, error: reqErr } = await admin
      .from("fee_payment_requests")
      .select("*")
      .eq("id", requestId)
      .eq("organization_id", callerProfile.organization_id)
      .single();

    if (reqErr || !feeReq) {
      return NextResponse.json({ error: "Payment request not found for your school." }, { status: 404 });
    }

    if (feeReq.status === "approved") {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        receiptId: feeReq.receipt_id,
        message: "Payment request was already approved.",
      });
    }

    const nowIso = new Date().toISOString();

    if (action === "reject") {
      const { error: rejErr } = await admin
        .from("fee_payment_requests")
        .update({
          status: "rejected",
          rejection_reason:
            String(rejectionReason || "").trim() ||
            "UTR could not be matched with school bank/UPI statement.",
          reviewed_by: user.id,
          reviewed_at: nowIso,
        })
        .eq("id", feeReq.id);

      if (rejErr) throw rejErr;
      return NextResponse.json({ success: true, status: "rejected", message: "Payment request rejected." });
    }

    // APPROVE FLOW: Allocate amount chronologically across unpaid/partial student_fee_months
    let remaining = Number(feeReq.amount || 0);
    const paidOn = feeReq.paid_on || nowIso.slice(0, 10);
    const ym = paidOn.replace(/-/g, "").slice(0, 6);

    const { data: openMonths } = await admin
      .from("student_fee_months")
      .select("id, fee_month, amount_due, amount_paid, status")
      .eq("organization_id", feeReq.organization_id)
      .eq("student_id", feeReq.student_id)
      .neq("status", "paid")
      .order("fee_month", { ascending: true });

    const { count: existingPayCount } = await admin
      .from("fee_payments")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", feeReq.organization_id);

    let seq = Number(existingPayCount || 0) + 1;
    let firstReceiptId: string | null = null;
    let firstReceiptNo = "";
    let allocatedCount = 0;

    for (const m of openMonths || []) {
      if (remaining <= 0) break;
      const balance = Math.max(0, Number(m.amount_due || 0) - Number(m.amount_paid || 0));
      if (balance <= 0) continue;

      const applyAmt = Math.min(remaining, balance);
      const receiptNo = `REC-${ym}-${String(seq++).padStart(4, "0")}`;
      const idempKey = `fpreq-${feeReq.id}-${m.id}`;

      const { data: payRow, error: payErr } = await admin
        .from("fee_payments")
        .insert({
          organization_id: feeReq.organization_id,
          student_id: feeReq.student_id,
          amount: applyAmt,
          paid_on: paidOn,
          method: feeReq.payment_method || "upi",
          reference: feeReq.utr_number,
          note: `Parent UPI verified (UTR: ${feeReq.utr_number})`,
          receipt_no: receiptNo,
          fee_month: m.fee_month,
          fee_month_id: m.id,
          idempotency_key: idempKey,
        })
        .select("id, receipt_no")
        .single();

      if (payErr) throw payErr;

      if (!firstReceiptId) {
        firstReceiptId = payRow.id;
        firstReceiptNo = payRow.receipt_no;
      }

      const newPaid = Number(m.amount_paid || 0) + applyAmt;
      const newStatus = newPaid >= Number(m.amount_due || 0) ? "paid" : "partial";
      await admin
        .from("student_fee_months")
        .update({
          amount_paid: newPaid,
          status: newStatus,
          paid_on: paidOn,
        })
        .eq("id", m.id);

      remaining -= applyAmt;
      allocatedCount++;
    }

    // Next allocate across any unpaid student_one_time_fees
    if (remaining > 0) {
      const { data: openExtras } = await admin
        .from("student_one_time_fees")
        .select("id, title, amount_due, amount_paid, status")
        .eq("organization_id", feeReq.organization_id)
        .eq("student_id", feeReq.student_id)
        .neq("status", "paid")
        .order("due_date", { ascending: true });

      for (const ex of openExtras || []) {
        if (remaining <= 0) break;
        const balance = Math.max(0, Number(ex.amount_due || 0) - Number(ex.amount_paid || 0));
        if (balance <= 0) continue;

        const applyAmt = Math.min(remaining, balance);
        const receiptNo = `REC-${ym}-${String(seq++).padStart(4, "0")}`;
        const idempKey = `fpreq-${feeReq.id}-ext-${ex.id}`;

        const { data: payRow, error: payErr } = await admin
          .from("fee_payments")
          .insert({
            organization_id: feeReq.organization_id,
            student_id: feeReq.student_id,
            amount: applyAmt,
            paid_on: paidOn,
            method: feeReq.payment_method || "upi",
            reference: feeReq.utr_number,
            note: `${ex.title} (UTR: ${feeReq.utr_number})`,
            receipt_no: receiptNo,
            one_time_fee_id: ex.id,
            idempotency_key: idempKey,
          })
          .select("id, receipt_no")
          .single();

        if (payErr) throw payErr;

        if (!firstReceiptId) {
          firstReceiptId = payRow.id;
          firstReceiptNo = payRow.receipt_no;
        }

        const newPaid = Number(ex.amount_paid || 0) + applyAmt;
        const newStatus = newPaid >= Number(ex.amount_due || 0) ? "paid" : "partial";
        await admin
          .from("student_one_time_fees")
          .update({
            amount_paid: newPaid,
            status: newStatus,
            paid_on: paidOn,
          })
          .eq("id", ex.id);

        remaining -= applyAmt;
        allocatedCount++;
      }
    }

    // If no open months left or extra credit remains, record an unlinked advance fee payment
    if (remaining > 0) {
      const receiptNo = `REC-${ym}-${String(seq++).padStart(4, "0")}`;
      const { data: advRow, error: advErr } = await admin
        .from("fee_payments")
        .insert({
          organization_id: feeReq.organization_id,
          student_id: feeReq.student_id,
          amount: remaining,
          paid_on: paidOn,
          method: feeReq.payment_method || "upi",
          reference: feeReq.utr_number,
          note: `Parent UPI verified (Advance / Direct Fee, UTR: ${feeReq.utr_number})`,
          receipt_no: receiptNo,
          idempotency_key: `fpreq-${feeReq.id}-adv`,
        })
        .select("id, receipt_no")
        .single();

      if (advErr) throw advErr;
      if (!firstReceiptId) {
        firstReceiptId = advRow.id;
        firstReceiptNo = advRow.receipt_no;
      }
    }

    const { error: updErr } = await admin
      .from("fee_payment_requests")
      .update({
        status: "approved",
        receipt_id: firstReceiptId,
        reviewed_by: user.id,
        reviewed_at: nowIso,
      })
      .eq("id", feeReq.id);

    if (updErr) throw updErr;

    return NextResponse.json({
      success: true,
      status: "approved",
      receiptId: firstReceiptId,
      receiptNo: firstReceiptNo,
      allocatedMonths: allocatedCount,
      message: `Approved ₹${Number(feeReq.amount).toLocaleString("en-IN")}! Receipt ${firstReceiptNo} generated.`,
    });
  } catch (err: any) {
    console.error("Review fee payment request error:", err);
    return NextResponse.json({ error: err.message || "Failed to review payment request." }, { status: 500 });
  }
}
