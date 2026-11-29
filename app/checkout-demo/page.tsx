"use client";

import { useState } from "react";
import Link from "next/link";
import RazorpayCheckoutButton from "@/components/payments/RazorpayCheckoutButton";
import { ArrowLeft, CheckCircle2, ShieldCheck, Zap } from "lucide-react";

export default function CheckoutDemoPage() {
  const [amountRupees, setAmountRupees] = useState(500);
  const [customerName, setCustomerName] = useState("Demo User");
  const [customerEmail, setCustomerEmail] = useState("user@example.com");
  const [customerPhone, setCustomerPhone] = useState("9876543210");
  const [lastPayment, setLastPayment] = useState<any>(null);

  const amountInPaise = Math.round(Number(amountRupees || 1) * 100);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 py-12 px-6">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to Home</span>
        </Link>

        {/* Card Container */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-900">
                Razorpay Standard Web Checkout
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-2">
                Live Checkout Testing Sandbox
              </h1>
            </div>
            <ShieldCheck size={28} className="text-emerald-600 shrink-0" />
          </div>

          <div className="mt-6 space-y-4">
            {/* Amount input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Payment Amount (INR)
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
                  className="w-full pl-8 pr-3 py-2 text-sm font-mono rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="500"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 font-mono">
                Equivalent: {amountInPaise} paise (minimum 100 paise)
              </p>
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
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
                  className="mt-1 w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Checkout Action */}
            <div className="pt-4 border-t border-slate-100">
              <RazorpayCheckoutButton
                amountInPaise={amountInPaise}
                currency="INR"
                name="EduTechLab Test"
                description={`Order payment of ₹${amountRupees}`}
                prefill={{
                  name: customerName,
                  email: customerEmail,
                  contact: customerPhone,
                }}
                notes={{
                  env: "test",
                  source: "checkout-demo",
                }}
                buttonText={`Pay ₹${amountRupees.toLocaleString("en-IN")} via Razorpay`}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
                onSuccess={(res) => {
                  setLastPayment(res);
                }}
              />
            </div>
          </div>

          {/* Payment Success Result Banner */}
          {lastPayment && (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <CheckCircle2 size={16} />
                <span>Payment Verified Successfully</span>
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
                  {lastPayment.signature.slice(0, 20)}...
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Test Cards & UPI Cheat Sheet */}
        <div className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
            <span className="h-2 w-2 rounded-full bg-indigo-600" />
            <span>Razorpay Indian Test Details (Use these in the popup):</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">💳 Domestic Visa Test Card:</span>
              <p className="font-mono text-indigo-700 font-bold mt-1 text-[13px] select-all">
                4100 2800 0000 1007
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Expiry: 12/28 • CVV: 123 • OTP: 1234</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">💳 Domestic RuPay Test Card:</span>
              <p className="font-mono text-indigo-700 font-bold mt-1 text-[13px] select-all">
                6527 6589 0000 1005
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Expiry: 12/28 • CVV: 123 • OTP: 1234</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">📱 Test UPI ID:</span>
              <p className="font-mono text-emerald-700 font-bold mt-1 text-[13px] select-all">
                success@razorpay
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Direct 1-click test approval</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="font-bold text-slate-800 block">🏦 NetBanking Test:</span>
              <p className="text-slate-700 font-medium mt-1 text-xs">
                Select <strong>SBI / HDFC</strong> in modal
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Click "Success" on simulation screen</p>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 italic">
            Note: `4000 0000 0000 1000` is an international card which Indian Razorpay accounts reject by default. Always use the Indian domestic numbers above.
          </p>
        </div>

        {/* Architecture Note */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-1.5">
          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
            <Zap size={14} className="text-indigo-600" />
            <span>Standard Checkout Workflow Implemented:</span>
          </div>
          <ol className="list-decimal pl-5 space-y-1 text-[11px] text-slate-600">
            <li>
              <strong>POST /api/create-order:</strong> Creates order with amount in paise via Razorpay REST API.
            </li>
            <li>
              <strong>Razorpay Modal:</strong> Pops up with UPI QR, Cards, NetBanking.
            </li>
            <li>
              <strong>POST /api/verify-payment:</strong> Verifies HMAC-SHA256 signature on backend before approval.
            </li>
          </ol>
        </div>
      </div>
    </main>
  );
}
