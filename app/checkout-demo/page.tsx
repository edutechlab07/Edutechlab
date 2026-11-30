"use client";

import { useState } from "react";
import Link from "next/link";
import DynamicUpiQrPayment from "@/components/payments/DynamicUpiQrPayment";
import { ArrowLeft, CheckCircle2, ShieldCheck, Zap, QrCode } from "lucide-react";

export default function CheckoutDemoPage() {
  const [amountRupees, setAmountRupees] = useState(500);
  const [customerName, setCustomerName] = useState("Demo Customer");
  const [customerEmail, setCustomerEmail] = useState("user@example.com");
  const [customerPhone, setCustomerPhone] = useState("9876543210");
  const [lastPayment, setLastPayment] = useState<any>(null);

  const amountNumber = Math.max(1, Number(amountRupees || 1));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-12 px-5 sm:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to Home</span>
        </Link>

        {/* Top Control Header Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-900 font-mono">
                LIVE UPI &amp; DYNAMIC QR CHECKOUT
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
                Instant UPI &amp; Dynamic QR Payment Demo
              </h1>
            </div>
            <ShieldCheck size={28} className="text-emerald-600 shrink-0" />
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Amount input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Amount (INR)
              </label>
              <div className="mt-1 relative rounded-lg border border-slate-200 shadow-xs">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 font-mono text-sm">
                  ₹
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(Number(e.target.value))}
                  className="w-full pl-8 pr-3 py-2 text-sm font-mono font-bold text-slate-900 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="500"
                />
              </div>
            </div>

            {/* Customer Details */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Customer Name
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Dynamic UPI & QR Code Component */}
        <DynamicUpiQrPayment
          amountInRupees={amountNumber}
          upiId="edutechlab@upi"
          payeeName="EduTechLab Software"
          note={`Order for ${customerName} (₹${amountNumber})`}
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          onPaymentSuccess={(res) => {
            setLastPayment(res);
          }}
        />

        {/* Payment Success Result Banner */}
        {lastPayment && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 animate-in fade-in">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
              <CheckCircle2 size={16} />
              <span>Payment Verified &amp; Confirmed Successfully!</span>
            </div>
            <div className="text-[11px] font-mono text-emerald-900 space-y-1">
              <div>
                <span className="text-emerald-700">Payment ID:</span>{" "}
                {lastPayment.payment_id}
              </div>
              <div>
                <span className="text-emerald-700">Order ID:</span>{" "}
                {lastPayment.order_id}
              </div>
              <div>
                <span className="text-emerald-700">Signature:</span>{" "}
                {lastPayment.signature ? `${lastPayment.signature.slice(0, 24)}...` : "Verified"}
              </div>
            </div>
          </div>
        )}

        {/* Test Cards & UPI Cheat Sheet */}
        <div className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
            <span className="h-2 w-2 rounded-full bg-indigo-600" />
            <span>Razorpay Test Credentials Guide (For Razorpay Gateway Testing):</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">📱 Test UPI ID:</span>
              <p className="font-mono text-emerald-700 font-bold mt-1 text-[13px] select-all">
                success@razorpay
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Instant test approval in modal</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">💳 Domestic Indian Visa Card:</span>
              <p className="font-mono text-indigo-700 font-bold mt-1 text-[13px] select-all">
                4100 2800 0000 1007
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Expiry: 12/28 • CVV: 123 • OTP: 1234</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">💳 Domestic Indian RuPay Card:</span>
              <p className="font-mono text-indigo-700 font-bold mt-1 text-[13px] select-all">
                6527 6589 0000 1005
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Expiry: 12/28 • CVV: 123 • OTP: 1234</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">🏦 NetBanking Test:</span>
              <p className="text-slate-700 font-medium mt-1 text-xs">
                Select <strong>SBI / HDFC</strong> in modal
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Click "Success" on simulation screen</p>
            </div>
          </div>
        </div>

        {/* Architecture Note */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-1.5">
          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
            <Zap size={14} className="text-indigo-600" />
            <span>How Clients Pay:</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-600">
            <li>
              <strong>Scan Dynamic QR Code:</strong> Client scans with GPay/PhonePe/Paytm on desktop; exact amount &amp; merchant name are pre-filled automatically.
            </li>
            <li>
              <strong>Tap 1-Click UPI App:</strong> On mobile devices, tapping GPay, PhonePe, or Paytm launches the app directly.
            </li>
            <li>
              <strong>Razorpay Auto-Approval:</strong> Tapping "Pay with Razorpay Gateway" opens the auto-verifying gateway popup with UPI &amp; QR prioritized.
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
