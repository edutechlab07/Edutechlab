"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  XCircle,
  Printer,
  ShieldCheck,
  Loader2,
  AlertCircle,
  GraduationCap,
  ArrowLeft,
} from "lucide-react";
import SchoolUpiQrCheckout from "@/components/payments/SchoolUpiQrCheckout";

function QuickPayContent() {
  const searchParams = useSearchParams();
  const studentId = searchParams.get("s") || searchParams.get("studentId") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<any>(null);
  const [amountInput, setAmountInput] = useState<string>("");

  const loadDetails = async () => {
    if (!studentId) {
      setError("Invalid or incomplete payment link. Please check the link shared by your school.");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError("");
      const res = await fetch(`/api/fees/quick-pay?s=${encodeURIComponent(studentId)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not load student fee details.");
      }
      setData(json);
      if (json.fees?.balance > 0) {
        setAmountInput(String(json.fees.balance));
      }
    } catch (err: any) {
      setError(err.message || "Failed to load fee link.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [studentId]);

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 grid place-items-center p-6">
        <div className="flex flex-col items-center gap-3 text-sm font-semibold text-slate-500">
          <Loader2 size={28} className="animate-spin text-purple-600" />
          <span>Loading School Fee Checkout...</span>
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-slate-50 grid place-items-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm space-y-3">
          <AlertCircle size={32} className="mx-auto text-rose-500" />
          <h1 className="text-lg font-bold text-slate-900">Payment Link Error</h1>
          <p className="text-xs text-slate-600">{error || "Unable to load payment details."}</p>
          <Link
            href="/parent-portal"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
          >
            Go to Parent Portal
          </Link>
        </div>
      </main>
    );
  }

  const { student, institute, fees } = data;
  const activeAmt = Math.max(1, Number(amountInput) || fees.balance || 0);
  const hasSchoolDirectUpi = Boolean(
    institute.fee_upi_id || institute.fee_qr_url || institute.fee_bank_details
  );

  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/parent-portal"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft size={14} />
            <span>Open Full Parent Portal</span>
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck size={13} /> Direct School Verified Link
          </span>
        </div>

        {/* School & Student Header Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3.5">
              {institute.logo_url ? (
                <img
                  src={institute.logo_url}
                  alt={institute.name}
                  className="h-14 w-14 rounded-2xl border bg-white p-1 object-contain shrink-0"
                />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-purple-600 text-white">
                  <GraduationCap size={26} />
                </div>
              )}
              <div>
                <h1 className="text-xl font-black text-slate-900">{institute.name}</h1>
                <p className="text-xs text-slate-500">
                  {institute.address || "Official Student Tuition Fee Checkout"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
              {student.photo_url ? (
                <img
                  src={student.photo_url}
                  alt={student.full_name}
                  className="h-11 w-11 rounded-xl object-cover border"
                />
              ) : (
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-purple-100 font-bold text-purple-700">
                  {student.full_name[0]}
                </div>
              )}
              <div>
                <p className="text-sm font-extrabold text-slate-900">{student.full_name}</p>
                <p className="text-xs text-slate-500 font-medium">
                  {student.class_name}
                  {student.section_name ? ` (${student.section_name})` : ""} •{" "}
                  <span className="font-mono">{student.admission_no}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Balance Summary */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border bg-slate-50 p-3.5 text-center">
              <span className="text-[11px] font-bold uppercase text-slate-500">Total Billed</span>
              <p className="mt-0.5 text-xl font-black font-mono text-slate-900">
                ₹{Number(fees.total_due).toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-center">
              <span className="text-[11px] font-bold uppercase text-emerald-700">Total Paid</span>
              <p className="mt-0.5 text-xl font-black font-mono text-emerald-700">
                ₹{Number(fees.total_paid).toLocaleString("en-IN")}
              </p>
            </div>
            <div
              className={`rounded-2xl border p-3.5 text-center ${
                fees.balance > 0
                  ? "border-amber-300 bg-amber-50/70"
                  : "border-emerald-200 bg-emerald-50/40"
              }`}
            >
              <span className="text-[11px] font-bold uppercase text-amber-800">Pending Balance</span>
              <p className="mt-0.5 text-xl font-black font-mono text-amber-800">
                ₹{Number(fees.balance).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          {/* Pending Months Chips */}
          {fees.unpaid_months?.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <span className="block text-[11px] font-bold uppercase text-slate-500 mb-2">
                Pending Months Breakdown:
              </span>
              <div className="flex flex-wrap gap-2">
                {fees.unpaid_months.map((m: any) => (
                  <span
                    key={m.id}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900"
                  >
                    {new Date(m.fee_month + "T00:00:00").toLocaleDateString("en-IN", {
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    : ₹{m.balance.toLocaleString("en-IN")}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Main Checkout Box */}
        {fees.balance <= 0 ? (
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-2">
            <CheckCircle2 size={36} className="mx-auto text-emerald-600" />
            <h2 className="text-lg font-black text-slate-900">All School Fees Paid!</h2>
            <p className="text-xs text-slate-500">
              Is student ki koi bhi pending fee baaki nahi hai.
            </p>
          </div>
        ) : !hasSchoolDirectUpi ? (
          <div className="rounded-3xl border border-amber-200 bg-white p-6 text-center shadow-sm space-y-3">
            <AlertCircle size={28} className="mx-auto text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              School Direct UPI Not Configured Yet
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              School administration ne abhi apna UPI ID / QR Settings me add nahi kiya hai. Kripya school office se contact karein ya Parent Portal check karein.
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50/40 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Pay Fee Directly to {institute.name}
                </h2>
                <p className="text-xs text-slate-600">
                  0% extra charge — paisa seedhe school ke verified UPI / Bank me jayega.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600">Pay Amount (₹):</label>
                <input
                  type="number"
                  min={1}
                  max={fees.balance}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-black font-mono outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <SchoolUpiQrCheckout
              studentId={student.id}
              studentName={student.full_name}
              admissionNo={student.admission_no}
              amountInRupees={activeAmt}
              upiId={institute.fee_upi_id}
              payeeName={institute.fee_upi_name}
              staticQrUrl={institute.fee_qr_url}
              bankDetails={institute.fee_bank_details}
              instructions={institute.fee_payment_instructions}
              mode="parent"
              onProofSubmitted={() => loadDetails()}
            />
          </div>
        )}

        {/* Submitted Payment Verifications Status */}
        {fees.payment_requests?.length > 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-3">
            <h3 className="font-bold text-sm text-slate-900">Recent Payment Verifications</h3>
            <div className="space-y-2">
              {fees.payment_requests.map((req: any) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      ₹{Number(req.amount).toLocaleString("en-IN")} • UTR:{" "}
                      <span className="font-mono text-purple-700">{req.utr_number}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">Submitted on {req.paid_on}</p>
                    {req.status === "rejected" && req.rejection_reason && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
                        Reason: {req.rejection_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {req.status === "approved" ? (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">
                          <CheckCircle2 size={12} /> Verified &amp; Paid
                        </span>
                        {req.receipt_id && (
                          <Link
                            href={`/fees/receipt/${req.receipt_id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white"
                          >
                            <Printer size={12} /> PDF Receipt
                          </Link>
                        )}
                      </>
                    ) : req.status === "rejected" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 font-bold text-rose-800">
                        <XCircle size={12} /> Rejected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-800">
                        <Clock size={12} /> Pending School Approval
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function PayFeePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen grid place-items-center text-sm text-slate-500">
          Loading Fee Checkout...
        </div>
      }
    >
      <QuickPayContent />
    </Suspense>
  );
}
