"use client";

import { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  Copy,
  Check,
  Smartphone,
  ShieldCheck,
  Zap,
  Clock,
  Sparkles,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import RazorpayCheckoutButton from "@/components/payments/RazorpayCheckoutButton";

interface DynamicUpiQrPaymentProps {
  amountInRupees: number;
  upiId?: string;
  payeeName?: string;
  orderId?: string;
  note?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  onPaymentSuccess?: (res: any) => void;
  showRazorpayOption?: boolean;
  className?: string;
}

export default function DynamicUpiQrPayment({
  amountInRupees,
  upiId = process.env.NEXT_PUBLIC_UPI_ID || "edutechlab@upi",
  payeeName = "EduTechLab Platform",
  orderId,
  note,
  customerName = "Customer",
  customerEmail = "customer@example.com",
  customerPhone = "9999999999",
  onPaymentSuccess,
  showRazorpayOption = true,
  className = "",
}: DynamicUpiQrPaymentProps) {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [timeLeft, setTimeLeft] = useState(600); // 10 minutes dynamic session timer

  const cleanOrderId = orderId || `ETL-${Date.now().toString().slice(-6)}`;
  const cleanNote = note || `Order ${cleanOrderId}`;
  const amountNumber = Math.max(1, Number(amountInRupees) || 1);

  // Standard NPCI UPI URI Scheme
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    payeeName
  )}&am=${amountNumber}&cu=INR&tn=${encodeURIComponent(cleanNote)}`;

  // Mobile App Specific Intent URLs
  const phonePeIntentUrl = `phonepe://pay?pa=${encodeURIComponent(
    upiId
  )}&pn=${encodeURIComponent(payeeName)}&am=${amountNumber}&cu=INR&tn=${encodeURIComponent(
    cleanNote
  )}`;
  const gpayIntentUrl = `gpay://upi/pay?pa=${encodeURIComponent(
    upiId
  )}&pn=${encodeURIComponent(payeeName)}&am=${amountNumber}&cu=INR&tn=${encodeURIComponent(
    cleanNote
  )}`;
  const paytmIntentUrl = `paytmmp://pay?pa=${encodeURIComponent(
    upiId
  )}&pn=${encodeURIComponent(payeeName)}&am=${amountNumber}&cu=INR&tn=${encodeURIComponent(
    cleanNote
  )}`;

  // Generate dynamic QR Code Data URL
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const url = await QRCode.toDataURL(upiUri, {
          width: 260,
          margin: 1,
          color: {
            dark: "#0f172a",
            light: "#ffffff",
          },
          errorCorrectionLevel: "M",
        });
        if (isMounted) {
          setQrCodeDataUrl(url);
        }
      } catch (err) {
        console.error("Failed to generate dynamic QR code:", err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [upiUri]);

  // Session timer countdown
  useEffect(() => {
    if (timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTimer = `${minutes.toString().padStart(2, "0")}:${seconds
    .toString()
    .padStart(2, "0")}`;

  const copyToClipboard = (text: string, type: "upi" | "amount") => {
    if (typeof navigator !== "undefined") {
      navigator.clipboard.writeText(text);
      if (type === "upi") {
        setCopiedUpi(true);
        setTimeout(() => setCopiedUpi(false), 2000);
      } else {
        setCopiedAmount(true);
        setTimeout(() => setCopiedAmount(false), 2000);
      }
    }
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm ${className}`}
    >
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-bold text-indigo-700 font-mono">
              DYNAMIC UPI QR
            </span>
            <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1 font-mono">
              <Clock size={12} className="text-slate-400" /> Session: {formattedTimer}
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-900 mt-1">
            Scan &amp; Pay via Any UPI App
          </h3>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-[11px] text-slate-400 font-medium">Exact Payable Amount</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            ₹{amountNumber.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Main Content Grid: QR Code on Left, Direct UPI Apps on Right */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left Column: Dynamic QR Code Box */}
        <div className="md:col-span-5 flex flex-col items-center text-center">
          <div className="relative rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-md hover:border-indigo-400 transition-colors">
            {qrCodeDataUrl ? (
              <img
                src={qrCodeDataUrl}
                alt="Dynamic UPI QR Code"
                className="h-52 w-52 rounded-xl object-contain"
              />
            ) : (
              <div className="h-52 w-52 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400 animate-pulse">
                Generating QR...
              </div>
            )}

            {/* Central Badge Overlay */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white p-1 shadow-md border border-slate-200">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-600 text-white font-black text-[10px]">
                ₹
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600 font-medium">
            <Smartphone size={13} className="text-indigo-600 shrink-0" />
            <span>Scan with GPay, PhonePe, Paytm, or BHIM</span>
          </div>

          <p className="text-[10px] text-slate-400 mt-0.5">
            Amount &amp; recipient are pre-filled automatically
          </p>
        </div>

        {/* Right Column: Direct 1-Tap UPI Apps & Details */}
        <div className="md:col-span-7 space-y-4">
          {/* Quick 1-Tap Mobile Intent Buttons */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Pay Directly via Installed UPI App:
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {/* Google Pay */}
              <a
                href={gpayIntentUrl}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:border-slate-300 transition-colors shadow-xs"
              >
                <span className="font-bold text-emerald-600">G</span>
                <span>GPay</span>
              </a>

              {/* PhonePe */}
              <a
                href={phonePeIntentUrl}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:border-slate-300 transition-colors shadow-xs"
              >
                <span className="font-bold text-purple-600">Pe</span>
                <span>PhonePe</span>
              </a>

              {/* Paytm */}
              <a
                href={paytmIntentUrl}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:border-slate-300 transition-colors shadow-xs"
              >
                <span className="font-bold text-sky-600">Pay</span>
                <span>Paytm</span>
              </a>

              {/* Any UPI */}
              <a
                href={upiUri}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 p-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors shadow-xs"
              >
                <Sparkles size={12} className="text-indigo-600" />
                <span>Any App</span>
              </a>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              *Tapping any button above opens that app directly with ₹{amountNumber} prefilled.
            </p>
          </div>

          {/* UPI ID & Reference Details Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Merchant UPI ID:</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-slate-900 select-all">
                  {upiId}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(upiId, "upi")}
                  className="rounded p-1 hover:bg-slate-200 text-slate-500 transition-colors"
                  title="Copy UPI ID"
                >
                  {copiedUpi ? (
                    <Check size={13} className="text-emerald-600" />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/60 pt-2">
              <span className="text-slate-500 font-medium">Payee Name:</span>
              <span className="font-semibold text-slate-800">{payeeName}</span>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/60 pt-2">
              <span className="text-slate-500 font-medium">Transaction Ref:</span>
              <span className="font-mono text-[11px] text-slate-600 font-medium">{cleanOrderId}</span>
            </div>
          </div>

          {/* Razorpay Auto-Approval Fallback Option */}
          {showRazorpayOption && (
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Prefer Razorpay Auto-Approved Gateway?
                </span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.2">
                  Zero Admin Intervention
                </span>
              </div>
              <RazorpayCheckoutButton
                amountInPaise={amountNumber * 100}
                currency="INR"
                name={payeeName}
                description={cleanNote}
                prefill={{
                  name: customerName,
                  email: customerEmail,
                  contact: customerPhone,
                }}
                notes={{
                  order_id: cleanOrderId,
                  source: "dynamic_upi_component",
                }}
                buttonText={`⚡ Pay ₹${amountNumber.toLocaleString("en-IN")} with Razorpay Gateway`}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors"
                onSuccess={onPaymentSuccess}
              />
            </div>
          )}
        </div>
      </div>

      {/* Security Footer Note */}
      <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 font-medium border-t border-slate-100 pt-3">
        <ShieldCheck size={13} className="text-emerald-600" />
        <span>NPCI UPI Certified • Supported by all 140+ Indian Banking UPI Apps</span>
      </div>
    </div>
  );
}
