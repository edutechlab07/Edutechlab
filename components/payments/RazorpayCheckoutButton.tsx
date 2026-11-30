"use client";

import { useState } from "react";
import { CreditCard, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface RazorpayCheckoutProps {
  amountInPaise?: number; // e.g. 50000 for ₹500 (Minimum 100 paise)
  currency?: string;
  name?: string;
  description?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  buttonText?: string;
  className?: string;
  themeColor?: string;
  onSuccess?: (response: {
    payment_id: string;
    order_id: string;
    signature: string;
  }) => void;
  onError?: (errorMessage: string) => void;
}

export default function RazorpayCheckoutButton({
  amountInPaise = 50000,
  currency = "INR",
  name = "EduTechLab",
  description = "Standard Web Checkout Payment",
  prefill = {
    name: "Customer Name",
    email: "customer@example.com",
    contact: "9999999999",
  },
  notes = {},
  buttonText,
  className = "",
  themeColor = "#4f46e5",
  onSuccess,
  onError,
}: RazorpayCheckoutProps) {
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info" | null;
    text: string;
  }>({ type: null, text: "" });

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as any).Razorpay) return resolve(true);

      const existingScript = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      );
      if (existingScript) return resolve(true);

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePayment = async () => {
    try {
      setLoading(true);
      setStatusMessage({ type: null, text: "" });

      // 1. Ensure Razorpay checkout script is loaded
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded) {
        throw new Error(
          "Failed to load Razorpay SDK. Please check your internet connection."
        );
      }

      // 2. STEP 1: Call Backend to Create Order
      const orderRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountInPaise,
          currency,
          receipt: `rcpt_${Date.now()}`,
          notes,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.order_id) {
        throw new Error(orderData.error || "Failed to create payment order");
      }

      const keyId =
        orderData.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;

      // 3. STEP 2: Configure & Open Standard Checkout Modal
      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name,
        description,
        order_id: orderData.order_id,
        prefill: {
          name: prefill.name || "",
          email: prefill.email || "",
          contact: prefill.contact || "",
          method: "upi",
        },
        config: {
          display: {
            blocks: {
              upi: {
                name: "Pay using UPI / Dynamic QR",
                instruments: [
                  {
                    method: "upi",
                    flows: ["qr", "intent", "collect"],
                    apps: ["google_pay", "phonepe", "paytm", "bhim", "cred"],
                  },
                ],
              },
              other: {
                name: "Cards & NetBanking",
                instruments: [
                  { method: "card" },
                  { method: "netbanking" },
                  { method: "wallet" },
                ],
              },
            },
            sequence: ["block.upi", "block.other"],
            preferences: {
              show_default_blocks: true,
            },
          },
        },
        notes: notes || {},
        theme: {
          color: themeColor,
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            setLoading(true);
            setStatusMessage({
              type: "info",
              text: "Verifying payment signature...",
            });

            // 4. STEP 3: Verify Payment Signature with Backend
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(
                verifyData.error || "Payment signature verification failed."
              );
            }

            setStatusMessage({
              type: "success",
              text: `Payment successful! ID: ${response.razorpay_payment_id}`,
            });

            if (onSuccess) {
              onSuccess({
                payment_id: response.razorpay_payment_id,
                order_id: response.razorpay_order_id,
                signature: response.razorpay_signature,
              });
            }
          } catch (verifyError: any) {
            const msg =
              verifyError.message || "Failed to verify payment signature";
            setStatusMessage({ type: "error", text: msg });
            if (onError) onError(msg);
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
            setStatusMessage({
              type: "info",
              text: "Payment was cancelled by the user.",
            });
          },
        },
      };

      const razorpayInstance = new (window as any).Razorpay(options);

      // Handle payment.failed event
      razorpayInstance.on("payment.failed", (failedRes: any) => {
        setLoading(false);
        const errMsg =
          failedRes?.error?.description ||
          failedRes?.error?.reason ||
          "Payment transaction failed";
        setStatusMessage({ type: "error", text: errMsg });
        if (onError) onError(errMsg);
      });

      razorpayInstance.open();
    } catch (err: any) {
      setLoading(false);
      const errMsg = err?.message || "Failed to initialize payment";
      setStatusMessage({ type: "error", text: errMsg });
      if (onError) onError(errMsg);
    }
  };

  const defaultButtonClass =
    "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

  const formattedAmount = (amountInPaise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency,
  });

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handlePayment}
        disabled={loading}
        className={className || defaultButtonClass}
      >
        {loading ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <CreditCard size={14} />
            <span>
              {buttonText || `Pay ${formattedAmount} with Razorpay`}
            </span>
          </>
        )}
      </button>

      {statusMessage.type && (
        <div
          className={`flex items-center gap-1.5 text-xs font-medium ${
            statusMessage.type === "success"
              ? "text-emerald-700"
              : statusMessage.type === "error"
              ? "text-rose-700"
              : "text-slate-600"
          }`}
        >
          {statusMessage.type === "success" && <CheckCircle2 size={13} />}
          {statusMessage.type === "error" && <AlertCircle size={13} />}
          <span>{statusMessage.text}</span>
        </div>
      )}
    </div>
  );
}
