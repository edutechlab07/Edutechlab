"use client";
import { useEffect, useState } from "react";
import { Printer, ArrowLeft, ShieldCheck } from "lucide-react";

export default function FeeReceipt({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { paymentId } = await params;
        if (!paymentId) {
          setError("Invalid payment ID.");
          return;
        }

        const res = await fetch(`/api/payments/receipt/${encodeURIComponent(paymentId)}`);
        const json = await res.json();

        if (!res.ok || !json.success) {
          throw new Error(json.error || "Receipt not found.");
        }

        setData(json);
      } catch (err: any) {
        setError(err.message || "Failed to load fee receipt.");
      } finally {
        setLoading(false);
      }
    })();
  }, [params]);

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-8 text-center text-slate-500 font-medium">
        Loading verified fee receipt...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
          <p className="font-bold text-rose-600">{error || "Receipt not found."}</p>
          <button
            onClick={() => history.back()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
          >
            <ArrowLeft size={14} /> Back
          </button>
        </div>
      </main>
    );
  }

  const { pay, st, org, settings, logo, className, sectionName } = data;
  const currency = settings?.currency === "INR" ? "₹" : settings?.currency || "₹";

  return (
    <main className="min-h-screen bg-slate-100 p-4 sm:p-8">
      <div className="mx-auto mb-4 flex max-w-3xl justify-between print:hidden">
        <button
          onClick={() => history.back()}
          className="inline-flex items-center gap-2 rounded-xl border bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition"
        >
          <ArrowLeft size={16} /> Back
        </button>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2 text-sm font-bold text-white hover:bg-purple-800 shadow-md transition"
        >
          <Printer size={16} /> Print / Save PDF
        </button>
      </div>

      <article className="mx-auto max-w-3xl bg-white p-8 shadow-sm print:max-w-none print:shadow-none sm:p-10 rounded-2xl">
        <div
          className="border-b-2 pb-5"
          style={{ borderColor: settings?.primary_color || "#7c3aed" }}
        >
          <div className="flex items-start justify-between gap-5">
            <div className="flex items-center gap-4">
              {logo && (
                <img
                  src={logo}
                  alt={org?.name}
                  className="h-16 w-16 object-contain rounded-xl border border-slate-100 p-1"
                />
              )}
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  {org?.name || "Educational Institute"}
                </h1>
                <p className="mt-1 whitespace-pre-line text-xs text-slate-500 font-medium">
                  {settings?.address || ""}
                </p>
                <p className="text-xs text-slate-500 font-medium">
                  {[settings?.phone, settings?.email].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-800">
                <ShieldCheck size={11} /> Verified Receipt
              </span>
              <p className="mt-2 text-lg font-black font-mono text-slate-900">
                {pay.receipt_no || "Receipt"}
              </p>
              <p className="text-xs text-slate-500 font-medium">Date: {pay.paid_on}</p>
            </div>
          </div>
        </div>

        <div className="mt-7 grid gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-5 sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400 font-bold">Student</p>
            <p className="mt-1 font-black text-slate-900 text-base">
              {st?.first_name} {st?.last_name || ""}
            </p>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Admission No: <strong className="font-mono text-slate-700">{st?.admission_no}</strong>
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400 font-bold">Class / Section</p>
            <p className="mt-1 font-bold text-slate-800">
              {className || "Standard"} {sectionName ? `(Sec ${sectionName})` : ""}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Academic Session</p>
          </div>
        </div>

        <table className="mt-7 w-full border-collapse text-sm">
          <thead>
            <tr
              style={{
                background: settings?.secondary_color || "#7c3aed",
                color: "#fff",
              }}
            >
              <th className="p-3.5 text-left font-bold rounded-l-lg">Description</th>
              <th className="p-3.5 text-left font-bold">Month</th>
              <th className="p-3.5 text-right font-bold rounded-r-lg">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-100">
              <td className="p-4 font-semibold text-slate-900">
                {pay.student_one_time_fees?.title || "Tuition / Institutional Fee"}
                {pay.note && <span className="block text-xs font-normal text-slate-400 mt-0.5">{pay.note}</span>}
              </td>
              <td className="p-4 text-slate-600">
                {pay.fee_month
                  ? new Date(pay.fee_month + "T00:00:00").toLocaleDateString("en-IN", {
                      month: "long",
                      year: "numeric",
                    })
                  : pay.student_one_time_fees?.fee_type
                    ? String(pay.student_one_time_fees.fee_type).replace(/_/g, " ").toUpperCase()
                    : "One-Time / Extra Fee"}
              </td>
              <td className="p-4 text-right font-black font-mono text-slate-900 text-base">
                {currency}
                {Number(pay.amount).toLocaleString("en-IN")}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-6 ml-auto max-w-sm space-y-2 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Payment Method:</span>
            <b className="capitalize text-slate-900 font-bold">{pay.method?.replace(/_/g, " ")}</b>
          </div>
          {pay.reference && (
            <div className="flex justify-between gap-4 text-slate-600">
              <span>Transaction Ref:</span>
              <b className="font-mono text-xs text-slate-800">{pay.reference}</b>
            </div>
          )}
          <div className="flex justify-between text-lg font-black text-slate-900 border-t border-slate-200 pt-2">
            <span>Total Received:</span>
            <b className="font-mono text-purple-700">
              {currency}
              {Number(pay.amount).toLocaleString("en-IN")}
            </b>
          </div>
        </div>

        <div className="mt-12 flex items-end justify-between gap-8 pt-4 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            <p className="font-semibold text-slate-700">Received with thanks.</p>
            <p className="mt-1 text-[11px] text-slate-400">
              {settings?.receipt_footer || "This is a verified computer-generated receipt."}
            </p>
          </div>
          <div className="min-w-40 text-center text-xs text-slate-500">
            <div className="mb-2 border-t border-slate-300 pt-2 font-bold text-slate-700">
              {settings?.authorized_signatory || "Accounts / Authorized Signatory"}
            </div>
          </div>
        </div>
      </article>

      <style>{`@media print { body { background: #fff !important; } .print\\:hidden { display: none !important; } @page { size: A4; margin: 12mm; } }`}</style>
    </main>
  );
}
