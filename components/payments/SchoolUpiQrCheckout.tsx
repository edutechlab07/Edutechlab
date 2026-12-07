"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  AlertCircle,
  Landmark,
} from "lucide-react";

interface SchoolUpiQrCheckoutProps {
  studentId: string;
  studentName: string;
  admissionNo: string;
  amountInRupees: number;
  upiId?: string | null;
  payeeName?: string | null;
  staticQrUrl?: string | null;
  bankDetails?: string | null;
  instructions?: string | null;
  mode?: "parent" | "counter";
  onProofSubmitted?: (request: any) => void;
  onCounterConfirm?: (utrNumber?: string) => Promise<void> | void;
  counterConfirming?: boolean;
}

export default function SchoolUpiQrCheckout({
  studentId,
  studentName,
  admissionNo,
  amountInRupees,
  upiId,
  payeeName,
  staticQrUrl,
  bankDetails,
  instructions,
  mode = "parent",
  onProofSubmitted,
  onCounterConfirm,
  counterConfirming = false,
}: SchoolUpiQrCheckoutProps) {
  const cleanUpi = (upiId || "").trim();
  const cleanPayee = (payeeName || "School Fees").trim();
  const cleanAmt = Math.max(1, Math.round(Number(amountInRupees) || 1));
  const note = `Fee ${admissionNo} ${studentName}`.slice(0, 45);

  const [qrMode, setQrMode] = useState<"dynamic" | "static">(
    cleanUpi ? "dynamic" : "static"
  );
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Proof submission state (parent mode) or optional UTR (counter mode)
  const [utrNumber, setUtrNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("upi_qr");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  useEffect(() => {
    if (!cleanUpi && staticQrUrl) {
      setQrMode("static");
    } else if (cleanUpi) {
      setQrMode("dynamic");
    }
  }, [cleanUpi, staticQrUrl]);

  const upiUri = cleanUpi
    ? `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
        cleanPayee
      )}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`
    : "";

  const gpayUri = cleanUpi
    ? `gpay://upi/pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
        cleanPayee
      )}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`
    : "";

  const phonepeUri = cleanUpi
    ? `phonepe://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
        cleanPayee
      )}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`
    : "";

  const paytmUri = cleanUpi
    ? `paytmmp://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
        cleanPayee
      )}&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(note)}`
    : "";

  useEffect(() => {
    if (!upiUri) {
      setDynamicQrDataUrl("");
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 260,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setDynamicQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [upiUri]);

  const handleCopyUpi = () => {
    if (!cleanUpi || typeof navigator === "undefined") return;
    navigator.clipboard.writeText(cleanUpi);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleParentSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr("");
    setSubmitSuccess("");

    if (!utrNumber.trim() || utrNumber.trim().length < 6) {
      setSubmitErr("Kripya valid 12-digit UPI UTR / Transaction Reference Number darj karein.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("studentId", studentId);
      fd.append("amount", String(cleanAmt));
      fd.append("utrNumber", utrNumber.trim());
      fd.append("paymentMethod", paymentMethod);
      fd.append("paidOn", new Date().toISOString().slice(0, 10));
      fd.append("note", `Direct School UPI payment for ${admissionNo}`);
      if (screenshot) {
        fd.append("screenshot", screenshot);
      }

      const res = await fetch("/api/fees/payment-requests/submit", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Payment proof submit karne me problem aayi.");
      }

      setSubmitSuccess(
        json.message ||
          "Payment proof submitted! School accounts verification ke baad receipt generate ho jayegi."
      );
      setUtrNumber("");
      setScreenshot(null);
      if (onProofSubmitted) {
        onProofSubmitted(json.request);
      }
    } catch (err: any) {
      setSubmitErr(err.message || "Could not submit payment proof.");
    } finally {
      setSubmitting(false);
    }
  };

  const shownQrSrc =
    qrMode === "static" && staticQrUrl ? staticQrUrl : dynamicQrDataUrl || staticQrUrl || "";

  return (
    <div className="grid gap-5 lg:grid-cols-12 items-start">
      {/* LEFT: Dynamic / Static QR + 1-Tap UPI Apps */}
      <div className="lg:col-span-6 rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs flex flex-col items-center">
        {cleanUpi && staticQrUrl && (
          <div className="mb-3 flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setQrMode("dynamic")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                qrMode === "dynamic"
                  ? "bg-white text-emerald-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Dynamic QR (Auto ₹{cleanAmt.toLocaleString("en-IN")})
            </button>
            <button
              type="button"
              onClick={() => setQrMode("static")}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                qrMode === "static"
                  ? "bg-white text-emerald-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              School Static QR
            </button>
          </div>
        )}

        {shownQrSrc ? (
          <div className="rounded-2xl border-2 border-emerald-200 bg-white p-3 shadow-sm text-center">
            <img
              src={shownQrSrc}
              alt="School Fee Payment QR"
              className="h-52 w-52 object-contain mx-auto"
            />
            {qrMode === "dynamic" && cleanUpi && (
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-0.5 text-[11px] font-extrabold text-emerald-700 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Exact ₹{cleanAmt.toLocaleString("en-IN")} Pre-Filled
              </span>
            )}
          </div>
        ) : (
          <div className="h-48 w-48 rounded-2xl border border-dashed border-slate-300 bg-slate-50 grid place-items-center text-center p-4 text-xs text-slate-500">
            <QrCode size={28} className="text-slate-400 mx-auto mb-1" />
            <span>Bank transfer / UPI details below</span>
          </div>
        )}

        <p className="mt-3 text-xs font-bold text-slate-800 text-center">
          Scan with PhonePe, Google Pay, Paytm, or BHIM
        </p>
        <p className="text-[11px] text-slate-500 text-center">
          Payee: <strong className="text-slate-800">{cleanPayee}</strong>
        </p>

        {/* Direct 1-Tap Mobile UPI Apps (only in parent mode on phone) */}
        {cleanUpi && mode === "parent" && (
          <div className="mt-4 w-full pt-3 border-t border-slate-100">
            <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-600 mb-2">
              <Smartphone size={13} className="text-emerald-600" />
              Phone me 1-Tap se Pay Karein:
            </span>
            <div className="grid grid-cols-3 gap-2">
              <a
                href={gpayUri}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                <span className="text-emerald-600 font-black">G</span>Pay
              </a>
              <a
                href={phonepeUri}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                <span className="text-purple-600 font-black">Pe</span>PhonePe
              </a>
              <a
                href={paytmUri}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                <span className="text-sky-600 font-black">Pay</span>Paytm
              </a>
            </div>
            <a
              href={upiUri}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
            >
              <CreditCard size={14} />
              <span>Open Any UPI App (₹{cleanAmt.toLocaleString("en-IN")})</span>
            </a>
          </div>
        )}

        {/* Copy UPI ID */}
        {cleanUpi && (
          <div className="mt-3 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="font-mono font-semibold text-slate-700 truncate">{cleanUpi}</span>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="ml-2 inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
            >
              {copiedUpi ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedUpi ? "Copied" : "Copy"}</span>
            </button>
          </div>
        )}

        {/* Bank Details if set */}
        {bankDetails && (
          <div className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] text-slate-700">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
              <Landmark size={13} className="text-indigo-600" />
              <span>School Bank / NEFT Details</span>
            </div>
            <p className="whitespace-pre-line font-mono text-[11px] text-slate-600">{bankDetails}</p>
          </div>
        )}
      </div>

      {/* RIGHT: Step 2 Confirmation (Parent Proof Form OR Counter Confirm) */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        {mode === "parent" ? (
          <>
            <div className="flex items-start gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700 font-black text-xs">
                2
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-slate-900">
                  Pay Karne Ke Baad UTR Submit Karein
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {instructions ||
                    "UPI ya Bank se payment karne ke baad apna 12-digit UTR / Transaction No. yahan dalein."}
                </p>
              </div>
            </div>

            {submitErr && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
                <AlertCircle size={15} className="shrink-0" />
                <span>{submitErr}</span>
              </div>
            )}

            {submitSuccess && (
              <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                <CheckCircle2 size={16} className="shrink-0 text-emerald-600 mt-0.5" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <form onSubmit={handleParentSubmitProof} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  12-Digit UPI UTR / Transaction Ref No. *
                </label>
                <input
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. 431298765432"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment App / Mode
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-emerald-600"
                >
                  <option value="upi_qr">UPI QR Scan</option>
                  <option value="phonepe">PhonePe</option>
                  <option value="gpay">Google Pay</option>
                  <option value="paytm">Paytm</option>
                  <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Payment Screenshot (Optional)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition">
                  <Upload size={14} />
                  <span className="truncate">
                    {screenshot ? screenshot.name : "Upload Payment Screenshot"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Submitting Verification...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} className="text-emerald-400" />
                    <span>Submit ₹{cleanAmt.toLocaleString("en-IN")} Payment Proof</span>
                  </>
                )}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="flex items-start gap-2.5 border-b border-slate-100 pb-3">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700 font-black text-xs">
                ✓
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-slate-900">
                  Counter Collection Confirmation
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Parent ko left side wala QR scan karwayein. Aapke PhonePe / Bank me ₹
                  {cleanAmt.toLocaleString("en-IN")} aane par niche confirm dabayein.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                UPI UTR / Reference No. (Optional)
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. 431298765432"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="button"
              disabled={counterConfirming}
              onClick={() => onCounterConfirm && onCounterConfirm(utrNumber.trim() || undefined)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
            >
              {counterConfirming ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Recording UPI Payment...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} />
                  <span>Confirm ₹{cleanAmt.toLocaleString("en-IN")} Received &amp; Issue Receipt</span>
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
