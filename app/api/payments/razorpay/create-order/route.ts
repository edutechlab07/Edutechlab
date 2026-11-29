import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRazorpayOrder, getRazorpayKeys } from "@/lib/razorpay";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { studentId, amount, feeMonthId, purpose = "School Fee Payment" } = body;

    const numAmount = Number(amount);
    if (!studentId || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: "Valid studentId and positive payment amount are required." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Fetch student info
    const { data: student, error: stErr } = await admin
      .from("students")
      .select(`
        id,
        admission_no,
        first_name,
        last_name,
        phone,
        guardian_phone,
        organization_id,
        classes (name)
      `)
      .eq("id", studentId)
      .single();

    if (stErr || !student) {
      return NextResponse.json(
        { error: "Student record not found." },
        { status: 404 }
      );
    }

    // Fetch organization info
    const { data: org } = await admin
      .from("organizations")
      .select("id, name")
      .eq("id", student.organization_id)
      .single();

    const fullName = `${student.first_name} ${student.last_name || ""}`.trim();
    const studentPhone = student.phone || student.guardian_phone || "";
    const receiptTag = `RCP-${student.admission_no.slice(-6)}-${Date.now().toString().slice(-6)}`;

    // Create Razorpay Order
    const orderResult = await createRazorpayOrder({
      amountInRupees: numAmount,
      receipt: receiptTag,
      notes: {
        studentId: student.id,
        admissionNo: student.admission_no,
        studentName: fullName,
        organizationId: student.organization_id,
        feeMonthId: feeMonthId ? String(feeMonthId) : "",
        purpose: String(purpose),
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
      student: {
        id: student.id,
        name: fullName,
        admissionNo: student.admission_no,
        phone: studentPhone,
        className: (student.classes as any)?.name || "Standard",
      },
      organization: {
        id: student.organization_id,
        name: org?.name || "School Administration",
      },
    });
  } catch (err: any) {
    console.error("Razorpay create-order error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to create Razorpay payment order." },
      { status: 500 }
    );
  }
}
