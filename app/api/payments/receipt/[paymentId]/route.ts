import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  try {
    const { paymentId } = await params;
    if (!paymentId) {
      return NextResponse.json({ error: "Payment ID is required" }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Fetch fee_payments record
    const { data: pay, error: pe } = await admin
      .from("fee_payments")
      .select("id, student_id, organization_id, amount, paid_on, method, reference, note, receipt_no, fee_month, one_time_fee_id, student_one_time_fees(title, fee_type), created_at")
      .eq("id", paymentId)
      .maybeSingle();

    if (pe || !pay) {
      return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
    }

    // 2. Fetch Student, Org, and Settings in parallel
    const [{ data: st }, { data: org }, { data: settings }] = await Promise.all([
      admin
        .from("students")
        .select("id, admission_no, first_name, last_name, class_id, section_id")
        .eq("id", pay.student_id)
        .maybeSingle(),
      admin
        .from("organizations")
        .select("id, name")
        .eq("id", pay.organization_id)
        .maybeSingle(),
      admin
        .from("organization_settings")
        .select("phone, email, address, logo_url, authorized_signatory, receipt_footer, currency, primary_color, secondary_color")
        .eq("organization_id", pay.organization_id)
        .maybeSingle(),
    ]);

    let logo = "";
    if (settings?.logo_url) {
      const path = settings.logo_url.replace(/^institution-assets\//, "");
      try {
        const { data: u } = await admin.storage.from("institution-assets").createSignedUrl(path, 86400);
        logo = u?.signedUrl || "";
      } catch {
        logo = admin.storage.from("institution-assets").getPublicUrl(path).data?.publicUrl || "";
      }
    }

    let className = "";
    let sectionName = "";
    if (st?.class_id) {
      const { data: c } = await admin.from("classes").select("name").eq("id", st.class_id).maybeSingle();
      className = c?.name || "";
    }
    if (st?.section_id) {
      const { data: sec } = await admin.from("sections").select("name").eq("id", st.section_id).maybeSingle();
      sectionName = sec?.name || "";
    }

    return NextResponse.json({
      success: true,
      pay,
      st,
      org,
      settings,
      logo,
      className,
      sectionName,
    });
  } catch (err: any) {
    console.error("Receipt fetch error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load receipt" },
      { status: 500 }
    );
  }
}
