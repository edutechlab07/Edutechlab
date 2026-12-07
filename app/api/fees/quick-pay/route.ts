import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function resolveAssetUrl(admin: any, rawPath: string | null | undefined): Promise<string | null> {
  if (!rawPath) return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const clean = trimmed.replace(/^institution-assets\//, "").replace(/^\/+/, "");
  try {
    const { data } = await admin.storage.from("institution-assets").createSignedUrl(clean, 604800);
    if (data?.signedUrl) return data.signedUrl;
  } catch {}
  return admin.storage.from("institution-assets").getPublicUrl(clean).data?.publicUrl || null;
}

export async function GET(req: NextRequest) {
  try {
    const studentId = req.nextUrl.searchParams.get("s") || req.nextUrl.searchParams.get("studentId");
    if (!studentId || !/^[0-9a-f-]{36}$/i.test(studentId)) {
      return NextResponse.json({ error: "Invalid or missing student payment link ID." }, { status: 400 });
    }

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: student, error: stErr } = await admin
      .from("students")
      .select("id, organization_id, admission_no, roll_no, first_name, last_name, phone, guardian_phone, photo_url, classes(name), sections(name)")
      .eq("id", studentId)
      .maybeSingle();

    if (stErr || !student) {
      return NextResponse.json({ error: "Student record not found for this payment link." }, { status: 404 });
    }

    const [{ data: org }, { data: orgSettings }, { data: feeMonths }, { data: oneTimeFees }, { data: requests }] = await Promise.all([
      admin.from("organizations").select("id, name").eq("id", student.organization_id).single(),
      admin
        .from("organization_settings")
        .select("phone, email, address, logo_url, primary_color, secondary_color, fee_upi_id, fee_upi_name, fee_qr_url, fee_bank_details, fee_payment_instructions")
        .eq("organization_id", student.organization_id)
        .maybeSingle(),
      admin
        .from("student_fee_months")
        .select("id, fee_month, amount_due, amount_paid, status")
        .eq("student_id", student.id)
        .order("fee_month", { ascending: true }),
      admin
        .from("student_one_time_fees")
        .select("id, title, fee_type, amount_due, amount_paid, status, due_date")
        .eq("student_id", student.id)
        .order("due_date", { ascending: true }),
      admin
        .from("fee_payment_requests")
        .select("id, amount, utr_number, payment_method, paid_on, status, rejection_reason, receipt_id, created_at")
        .eq("student_id", student.id)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const [logoUrl, studentPhotoUrl, schoolFeeQrUrl] = await Promise.all([
      resolveAssetUrl(admin, orgSettings?.logo_url),
      resolveAssetUrl(admin, student.photo_url),
      resolveAssetUrl(admin, orgSettings?.fee_qr_url),
    ]);

    const months = feeMonths || [];
    const extras = oneTimeFees || [];
    const totalDue =
      months.reduce((a, m) => a + Number(m.amount_due || 0), 0) +
      extras.reduce((a, f) => a + Number(f.amount_due || 0), 0);
    const totalPaid =
      months.reduce((a, m) => a + Number(m.amount_paid || 0), 0) +
      extras.reduce((a, f) => a + Number(f.amount_paid || 0), 0);
    const balance = Math.max(0, totalDue - totalPaid);

    const unpaidMonths = [
      ...months.map((m) => ({
        id: m.id,
        fee_month: m.fee_month,
        amount_due: Number(m.amount_due || 0),
        amount_paid: Number(m.amount_paid || 0),
        balance: Math.max(0, Number(m.amount_due || 0) - Number(m.amount_paid || 0)),
        status: m.status,
      })),
      ...extras.map((f) => ({
        id: f.id,
        fee_month: f.title,
        amount_due: Number(f.amount_due || 0),
        amount_paid: Number(f.amount_paid || 0),
        balance: Math.max(0, Number(f.amount_due || 0) - Number(f.amount_paid || 0)),
        status: f.status,
      })),
    ].filter((m) => m.balance > 0);

    return NextResponse.json({
      success: true,
      student: {
        id: student.id,
        admission_no: student.admission_no,
        roll_no: student.roll_no,
        full_name: `${student.first_name} ${student.last_name || ""}`.trim(),
        class_name: (student.classes as any)?.name || "Class",
        section_name: (student.sections as any)?.name || "",
        photo_url: studentPhotoUrl,
      },
      institute: {
        id: org?.id,
        name: org?.name || "School Administration",
        phone: orgSettings?.phone || null,
        address: orgSettings?.address || null,
        logo_url: logoUrl,
        primary_color: orgSettings?.primary_color || "#171625",
        secondary_color: orgSettings?.secondary_color || "#6657e8",
        fee_upi_id: orgSettings?.fee_upi_id || null,
        fee_upi_name: orgSettings?.fee_upi_name || org?.name || "School Fees",
        fee_qr_url: schoolFeeQrUrl,
        fee_bank_details: orgSettings?.fee_bank_details || null,
        fee_payment_instructions: orgSettings?.fee_payment_instructions || null,
      },
      fees: {
        total_due: totalDue,
        total_paid: totalPaid,
        balance,
        unpaid_months: unpaidMonths,
        payment_requests: requests || [],
      },
    });
  } catch (err: any) {
    console.error("Quick Pay lookup error:", err);
    return NextResponse.json({ error: err.message || "Failed to load fee payment details." }, { status: 500 });
  }
}
