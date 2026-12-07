import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let studentId = "";
    let amount = 0;
    let utrNumber = "";
    let paymentMethod = "upi_qr";
    let paidOn = new Date().toISOString().slice(0, 10);
    let note = "";
    let screenshotFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      studentId = String(formData.get("studentId") || "").trim();
      amount = Number(formData.get("amount") || 0);
      utrNumber = String(formData.get("utrNumber") || "").trim();
      paymentMethod = String(formData.get("paymentMethod") || "upi_qr").trim();
      paidOn = String(formData.get("paidOn") || paidOn).trim() || paidOn;
      note = String(formData.get("note") || "").trim();
      const f = formData.get("screenshot");
      if (f && f instanceof File && f.size > 0) {
        screenshotFile = f;
      }
    } else {
      const body = await req.json();
      studentId = String(body.studentId || "").trim();
      amount = Number(body.amount || 0);
      utrNumber = String(body.utrNumber || "").trim();
      paymentMethod = String(body.paymentMethod || "upi_qr").trim();
      paidOn = String(body.paidOn || paidOn).trim() || paidOn;
      note = String(body.note || "").trim();
    }

    if (!studentId || !amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: "Valid student and positive fee amount are required." }, { status: 400 });
    }

    if (!utrNumber || utrNumber.length < 6) {
      return NextResponse.json(
        { error: "Please enter a valid 12-digit UPI UTR / Transaction Reference Number (at least 6 characters)." },
        { status: 400 }
      );
    }

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: student, error: stErr } = await admin
      .from("students")
      .select("id, organization_id, admission_no, first_name, last_name")
      .eq("id", studentId)
      .single();

    if (stErr || !student) {
      return NextResponse.json({ error: "Student record not found." }, { status: 404 });
    }

    // Prevent duplicate UTR submission for the same school (pending or already approved)
    const { data: dupReq } = await admin
      .from("fee_payment_requests")
      .select("id, status, amount")
      .eq("organization_id", student.organization_id)
      .ilike("utr_number", utrNumber)
      .in("status", ["pending", "approved"])
      .maybeSingle();

    if (dupReq) {
      return NextResponse.json(
        {
          error:
            dupReq.status === "approved"
              ? `UTR "${utrNumber}" has already been verified and approved.`
              : `UTR "${utrNumber}" is already submitted and awaiting school verification.`,
        },
        { status: 409 }
      );
    }

    let screenshotPath: string | null = null;
    if (screenshotFile) {
      if (screenshotFile.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Screenshot file must be under 5 MB." }, { status: 400 });
      }
      const ext = screenshotFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const safeExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(ext) ? ext : "jpg";
      const path = `${student.organization_id}/fee-proofs/${Date.now()}-${student.admission_no.replace(/[^a-zA-Z0-9_-]/g, "")}.${safeExt}`;
      const buffer = Buffer.from(await screenshotFile.arrayBuffer());
      const { error: upErr } = await admin.storage
        .from("institution-assets")
        .upload(path, buffer, {
          upsert: false,
          contentType: screenshotFile.type || "image/jpeg",
        });
      if (upErr) {
        console.warn("Fee proof upload warning:", upErr.message);
      } else {
        screenshotPath = path;
      }
    }

    const { data: inserted, error: insErr } = await admin
      .from("fee_payment_requests")
      .insert({
        organization_id: student.organization_id,
        student_id: student.id,
        amount,
        utr_number: utrNumber,
        payment_method: paymentMethod,
        screenshot_url: screenshotPath,
        note: note || `Parent online ${paymentMethod.toUpperCase()} submission`,
        paid_on: paidOn,
        status: "pending",
      })
      .select("id, amount, utr_number, payment_method, paid_on, status, created_at")
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      request: inserted,
      message: "Payment proof submitted! School accounts desk will verify UTR & issue receipt shortly.",
    });
  } catch (err: any) {
    console.error("Submit fee payment request error:", err);
    return NextResponse.json({ error: err.message || "Could not submit payment verification." }, { status: 500 });
  }
}
