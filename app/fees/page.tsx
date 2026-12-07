"use client";

import FeatureGate from "@/components/FeatureGate";
import { fetchInstitutionFeatures } from "@/lib/features";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Search,
  Trash2,
  X,
  Receipt,
  ChevronRight,
  Lock,
  CheckCircle2,
  MessageCircle,
  Copy,
  Check,
  QrCode,
  Clock,
  XCircle,
  ExternalLink,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useUserAccess } from "@/lib/auth/permissions";
import AccessDenied from "@/components/auth/AccessDenied";
import {
  createWhatsAppUrl,
  formatFeeReceiptMessage,
  formatFeeReminderMessage,
} from "@/lib/whatsapp";
import { resolveStorageUrl, resolveStorageUrlMap } from "@/lib/storage";
import SchoolUpiQrCheckout from "@/components/payments/SchoolUpiQrCheckout";

type S = {
  id: string;
  admission_no: string;
  first_name: string;
  last_name: string | null;
  phone?: string | null;
  guardian_phone?: string | null;
  father_name?: string | null;
  class_id?: string | null;
};
type M = {
  id: string;
  student_id: string;
  fee_month: string;
  amount_due: number;
  amount_paid: number;
  status: string;
  paid_on: string | null;
};
type OneTimeFee = {
  id: string;
  student_id: string;
  title: string;
  fee_type: string;
  amount_due: number;
  amount_paid: number;
  status: string;
  due_date: string;
  paid_on: string | null;
  note: string | null;
};

// FeatureGate state flag
export default function Fees() {
  const s = createClient();
  const { loading: authLoading, orgId: org, hasAccess, can, isAdmin } = useUserAccess([
    "fees.view",
    "fees.manage",
    "fees.receipts",
  ]);

  const [featureActive, setFeatureActive] = useState(true);
  const [students, setStudents] = useState<S[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [orgName, setOrgName] = useState("Your Institution");
  const [months, setMonths] = useState<M[]>([]);
  const [oneTimeFees, setOneTimeFees] = useState<OneTimeFee[]>([]);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"dues" | "approvals" | "payments">("dues");
  const [planOpen, setPlanOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [selected, setSelected] = useState<S | null>(null);
  const [payOpen, setPayOpen] = useState<M | null>(null);
  const [payOneTimeOpen, setPayOneTimeOpen] = useState<OneTimeFee | null>(null);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [planError, setPlanError] = useState("");
  const [extraError, setExtraError] = useState("");
  const [savingBulk, setSavingBulk] = useState(false);
  const [success, setSuccess] = useState("");

  // School Direct UPI / Counter QR & Parent Proof Approval States
  const [schoolUpi, setSchoolUpi] = useState<{
    fee_upi_id: string | null;
    fee_upi_name: string | null;
    fee_qr_url: string | null;
    fee_bank_details: string | null;
  }>({
    fee_upi_id: null,
    fee_upi_name: null,
    fee_qr_url: null,
    fee_bank_details: null,
  });
  const [paymentRequests, setPaymentRequests] = useState<any[]>([]);
  const [proofUrlMap, setProofUrlMap] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string>("");
  const [lastApprovedReceipt, setLastApprovedReceipt] = useState<{
    studentName: string;
    admissionNo: string;
    phone?: string | null;
    amount: number;
    receiptNo: string;
    receiptId?: string | null;
    utrNumber?: string | null;
  } | null>(null);

  // Counter Dynamic QR Modal State (Option 2)
  const [counterQrTarget, setCounterQrTarget] = useState<{
    student: S;
    monthRow: M;
    amount: number;
  } | null>(null);
  const [counterConfirming, setCounterConfirming] = useState(false);

  // Bulk WhatsApp Defaulters Assistant State
  const [showDefaultersModal, setShowDefaultersModal] = useState(false);
  const [notifiedDefaulters, setNotifiedDefaulters] = useState<Set<string>>(new Set());
  const [copiedDefaulters, setCopiedDefaulters] = useState(false);

  const [plan, setPlan] = useState({
    mode: "class" as "class" | "student",
    class_id: "",
    student_id: "",
    monthly_amount: "",
    applied_from: new Date().toISOString().slice(0, 10),
    update_existing_unpaid: true,
    note: "",
  });
  const [extraForm, setExtraForm] = useState({
    mode: "class" as "class" | "student",
    class_id: "",
    student_id: "",
    fee_type: "exam",
    title: "Exam Fee",
    amount_due: "",
    due_date: new Date().toISOString().slice(0, 10),
    note: "",
  });
  const [payment, setPayment] = useState({
    amount: "",
    paid_on: new Date().toISOString().slice(0, 10),
    method: "cash",
    reference: "",
  });
  const [paymentKey, setPaymentKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const paymentLock = useRef(false);

  const canManage = can("fees.manage");

  const load = async () => {
    if (!org) return;
    const feat = await fetchInstitutionFeatures(s, org);
    if (feat && feat.fees === false) { setFeatureActive(false); return; }
    
    const [stRes, orgRes, clRes, setRes, reqRes] = await Promise.all([
      s
        .from("students")
        .select("id,admission_no,first_name,last_name,phone,guardian_phone,father_name,class_id")
        .eq("organization_id", org)
        .eq("status", "active")
        .order("first_name"),
      s.from("organizations").select("name").eq("id", org).single(),
      s.from("classes").select("id,name").eq("organization_id", org),
      s
        .from("organization_settings")
        .select("fee_upi_id,fee_upi_name,fee_qr_url,fee_bank_details")
        .eq("organization_id", org)
        .maybeSingle(),
      s
        .from("fee_payment_requests")
        .select("id,student_id,amount,utr_number,payment_method,screenshot_url,note,paid_on,status,rejection_reason,receipt_id,created_at")
        .eq("organization_id", org)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    setStudents(stRes.data || []);
    if (orgRes.data?.name) setOrgName(orgRes.data.name);
    setClasses(clRes.data || []);

    if (setRes.data) {
      const resolvedStaticQr = (setRes.data as any).fee_qr_url
        ? await resolveStorageUrl(s, (setRes.data as any).fee_qr_url)
        : null;
      setSchoolUpi({
        fee_upi_id: (setRes.data as any).fee_upi_id || null,
        fee_upi_name: (setRes.data as any).fee_upi_name || orgRes.data?.name || null,
        fee_qr_url: resolvedStaticQr || null,
        fee_bank_details: (setRes.data as any).fee_bank_details || null,
      });
    }

    if (!reqRes.error && reqRes.data) {
      setPaymentRequests(reqRes.data);
      const proofPaths = reqRes.data.map((r: any) => r.screenshot_url).filter(Boolean) as string[];
      if (proofPaths.length > 0) {
        const pMap = await resolveStorageUrlMap(s, proofPaths);
        setProofUrlMap(pMap);
      } else {
        setProofUrlMap({});
      }
    }

    const { data: plans } = await s
      .from("student_fee_plans")
      .select("id,student_id,monthly_amount,applied_from")
      .eq("organization_id", org)
      .eq("active", true);

    for (const x of plans || []) {
      const start = new Date(x.applied_from + "T00:00:00");
      const end = new Date();
      end.setMonth(end.getMonth() + 1, 1);
      const rows = [];
      for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d < end; d.setMonth(d.getMonth() + 1)) {
        rows.push({
          organization_id: org,
          student_id: x.student_id,
          fee_plan_id: x.id,
          fee_month: d.toISOString().slice(0, 10),
          amount_due: x.monthly_amount,
        });
      }
      if (rows.length) {
        await s.from("student_fee_months").upsert(rows, {
          onConflict: "student_id,fee_month",
          ignoreDuplicates: true,
        });
      }
    }

    const [{ data: ms }, { data: ot }] = await Promise.all([
      s
        .from("student_fee_months")
        .select("id,student_id,fee_month,amount_due,amount_paid,status,paid_on")
        .eq("organization_id", org)
        .order("fee_month", { ascending: false }),
      s
        .from("student_one_time_fees")
        .select("id,student_id,title,fee_type,amount_due,amount_paid,status,due_date,paid_on,note")
        .eq("organization_id", org)
        .order("due_date", { ascending: false }),
    ]);
    setMonths(ms || []);
    setOneTimeFees(ot || []);
  };

  useEffect(() => {
    if (org && hasAccess) {
      load();
    }
  }, [org, hasAccess]);

  const map = useMemo(() => Object.fromEntries(students.map((x) => [x.id, x])), [students]);
  const grouped = useMemo(() => {
    const out: any = {};
    const ensureEntry = (st: S) => {
      if (!out[st.id]) {
        out[st.id] = { student: st, rows: [], extraRows: [], due: 0, months: 0, extraDueCount: 0 };
      }
      return out[st.id];
    };

    months.forEach((m) => {
      const st = map[m.student_id];
      if (!st) return;
      const entry = ensureEntry(st);
      const balance = Math.max(0, Number(m.amount_due) - Number(m.amount_paid));
      entry.rows.push(m);
      if (balance > 0) {
        entry.due += balance;
        entry.months++;
      }
    });

    oneTimeFees.forEach((f) => {
      const st = map[f.student_id];
      if (!st) return;
      const entry = ensureEntry(st);
      const balance = Math.max(0, Number(f.amount_due) - Number(f.amount_paid));
      entry.extraRows.push(f);
      if (balance > 0) {
        entry.due += balance;
        entry.extraDueCount++;
      }
    });

    return Object.values(out)
      .filter((g: any) =>
        (g.student.first_name + " " + (g.student.last_name || "") + " " + g.student.admission_no)
          .toLowerCase()
          .includes(q.toLowerCase())
      )
      .sort((a: any, b: any) => b.due - a.due);
  }, [months, oneTimeFees, map, q]);

  const pendingRequestsCount = useMemo(
    () => paymentRequests.filter((r) => r.status === "pending").length,
    [paymentRequests]
  );

  const handleReviewRequest = async (reqRow: any, action: "approve" | "reject") => {
    if (!canManage) return;
    let rejectionReason = "";
    if (action === "reject") {
      const reason = prompt("Optional rejection reason (shown to parent):", "UTR could not be matched with school bank/UPI statement.");
      if (reason === null) return;
      rejectionReason = reason;
    }

    setReviewingId(reqRow.id);
    setError("");
    setSuccess("");
    setLastApprovedReceipt(null);

    try {
      const { data: { session } } = await s.auth.getSession();
      if (!session?.access_token) throw new Error("Session expired. Please login again.");

      const res = await fetch("/api/fees/payment-requests/review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ requestId: reqRow.id, action, rejectionReason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to review payment request.");
      }

      const st = map[reqRow.student_id];
      if (action === "approve") {
        setSuccess(json.message || "Approved and official receipt generated!");
        if (st) {
          setLastApprovedReceipt({
            studentName: `${st.first_name} ${st.last_name || ""}`.trim(),
            admissionNo: st.admission_no,
            phone: st.guardian_phone || st.phone,
            amount: Number(reqRow.amount),
            receiptNo: json.receiptNo || "Generated",
            receiptId: json.receiptId,
            utrNumber: reqRow.utr_number,
          });
        }
      } else {
        setSuccess("Payment verification rejected.");
      }
      await load();
    } catch (err: any) {
      setError(err.message || "Could not process verification request.");
    } finally {
      setReviewingId("");
    }
  };

  const handleCounterQrConfirm = async (utr?: string) => {
    if (!counterQrTarget || !org) return;
    setCounterConfirming(true);
    setError("");
    try {
      const { student, monthRow, amount } = counterQrTarget;
      const today = new Date().toISOString().slice(0, 10);
      const idempKey = crypto.randomUUID();
      const refText = utr || `COUNTER-QR-${Date.now().toString().slice(-6)}`;

      const { data: rpcData, error: e } = await s.rpc("record_fee_payment", {
        p_organization_id: org,
        p_student_id: student.id,
        p_fee_month_id: monthRow.id,
        p_amount: amount,
        p_paid_on: today,
        p_method: "upi",
        p_reference: refText,
        p_idempotency_key: idempKey,
      });

      let recNo = rpcData?.receipt_no || "";
      let recId = rpcData?.payment_id || null;

      if (e || (!rpcData?.success && !rpcData?.payment_id)) {
        const genReceipt =
          "REC-" + today.replace(/-/g, "").slice(0, 6) + "-" + Math.floor(1000 + Math.random() * 9000);
        const { data: payRow, error: payErr } = await s
          .from("fee_payments")
          .insert({
            organization_id: org,
            student_id: student.id,
            amount,
            paid_on: today,
            method: "upi",
            reference: refText,
            fee_month: monthRow.fee_month,
            fee_month_id: monthRow.id,
            receipt_no: genReceipt,
            idempotency_key: idempKey,
          })
          .select("id, receipt_no")
          .single();

        if (payErr) throw payErr;
        recNo = payRow.receipt_no;
        recId = payRow.id;
        const newPaid = Number(monthRow.amount_paid) + amount;
        await s
          .from("student_fee_months")
          .update({
            amount_paid: newPaid,
            status: newPaid >= Number(monthRow.amount_due) ? "paid" : "partial",
            paid_on: today,
          })
          .eq("id", monthRow.id);
      }

      setSuccess(`Counter UPI payment ₹${amount.toLocaleString("en-IN")} recorded! Receipt: ${recNo}`);
      setLastApprovedReceipt({
        studentName: `${student.first_name} ${student.last_name || ""}`.trim(),
        admissionNo: student.admission_no,
        phone: student.guardian_phone || student.phone,
        amount,
        receiptNo: recNo,
        receiptId: recId,
        utrNumber: refText,
      });
      setCounterQrTarget(null);
      await load();
    } catch (err: any) {
      setError(err.message || "Could not record counter QR payment.");
    } finally {
      setCounterConfirming(false);
    }
  };

  const totalDue: number = grouped.reduce((a: number, g: any) => a + Number(g.due), 0);

  const classMap = useMemo(() => {
    const m = new Map<string, string>();
    classes.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [classes]);

  const defaulters = useMemo(() => {
    return grouped.filter((g: any) => g.due > 0);
  }, [grouped]);

  const originUrl =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://edutechlab-9fz4.vercel.app";

  const copyDefaultersBroadcast = () => {
    if (defaulters.length === 0) return;
    const lines = defaulters.map((g: any, i: number) => {
      const parentPhone = g.student.guardian_phone || g.student.phone || "No Phone";
      const cName = g.student.class_id ? classMap.get(g.student.class_id) || "Class" : "Class";
      return `${i + 1}. ${g.student.first_name} ${g.student.last_name || ""} (${cName}, Adm: ${g.student.admission_no}) - Due: ₹${g.due} (${g.months} mos) - Parent: ${parentPhone}`;
    });
    navigator.clipboard.writeText(
      `FEE DEFAULTERS LIST\n${orgName}\nTotal Pending: ₹${totalDue.toLocaleString("en-IN")}\n\n${lines.join("\n")}`
    );
    setCopiedDefaulters(true);
    setTimeout(() => setCopiedDefaulters(false), 2500);
  };

  const savePlan = async () => {
    setPlanError("");
    setError("");
    if (!canManage) {
      setPlanError("You do not have permission to configure fee plans.");
      return;
    }
    const amt = Number(plan.monthly_amount);
    if (!amt || amt <= 0) {
      setPlanError("Monthly fee amount must be greater than zero.");
      return;
    }

    let targetStudents: S[] = [];
    if (plan.mode === "class") {
      if (!plan.class_id) {
        setPlanError("Please select a class for bulk monthly fee assignment.");
        return;
      }
      targetStudents = students.filter((st) => st.class_id === plan.class_id);
      if (!targetStudents.length) {
        setPlanError("No active students found in the selected class.");
        return;
      }
    } else {
      if (!plan.student_id) {
        setPlanError("Please select a student.");
        return;
      }
      const st = students.find((x) => x.id === plan.student_id);
      if (st) targetStudents = [st];
    }

    setSavingBulk(true);
    try {
      const targetIds = targetStudents.map((st) => st.id);
      // Deactivate previous active plans for target students so monthly ledger stays clean
      await s
        .from("student_fee_plans")
        .update({ active: false })
        .eq("organization_id", org)
        .eq("active", true)
        .in("student_id", targetIds);

      const inserts = targetIds.map((student_id) => ({
        organization_id: org,
        student_id,
        monthly_amount: amt,
        applied_from: plan.applied_from,
        note: plan.note.trim() || null,
        active: true,
      }));

      const r = await s.from("student_fee_plans").insert(inserts);
      if (r.error) throw r.error;

      // Optionally update existing completely unpaid months from applied_from onwards
      if (plan.update_existing_unpaid) {
        const startMonth = plan.applied_from.slice(0, 7) + "-01";
        await s
          .from("student_fee_months")
          .update({ amount_due: amt })
          .eq("organization_id", org)
          .in("student_id", targetIds)
          .eq("amount_paid", 0)
          .gte("fee_month", startMonth);
      }

      const cName = plan.mode === "class" ? classMap.get(plan.class_id) || "selected class" : targetStudents[0]?.first_name;
      setSuccess(
        `Monthly fee of ₹${amt.toLocaleString("en-IN")} applied to ${targetStudents.length} student(s) (${cName})!`
      );
      setPlanOpen(false);
      setPlanError("");
      setPlan({
        mode: "class",
        class_id: "",
        student_id: "",
        monthly_amount: "",
        applied_from: new Date().toISOString().slice(0, 10),
        update_existing_unpaid: true,
        note: "",
      });
      await load();
    } catch (err: any) {
      setPlanError(err.message || "Could not apply fee plan.");
    } finally {
      setSavingBulk(false);
    }
  };

  const saveExtraFee = async () => {
    setExtraError("");
    setError("");
    if (!canManage) {
      setExtraError("You do not have permission to add fees.");
      return;
    }
    const amt = Number(extraForm.amount_due);
    if (!extraForm.title.trim() || !amt || amt <= 0) {
      setExtraError("Fee title and valid amount are required.");
      return;
    }

    let targetStudents: S[] = [];
    if (extraForm.mode === "class") {
      if (!extraForm.class_id) {
        setExtraError("Please select a class.");
        return;
      }
      targetStudents = students.filter((st) => st.class_id === extraForm.class_id);
      if (!targetStudents.length) {
        setExtraError("No active students found in the selected class.");
        return;
      }
    } else {
      if (!extraForm.student_id) {
        setExtraError("Please select a student.");
        return;
      }
      const st = students.find((x) => x.id === extraForm.student_id);
      if (st) targetStudents = [st];
    }

    setSavingBulk(true);
    try {
      const inserts = targetStudents.map((st) => ({
        organization_id: org,
        student_id: st.id,
        title: extraForm.title.trim(),
        fee_type: extraForm.fee_type,
        amount_due: amt,
        amount_paid: 0,
        status: "pending",
        due_date: extraForm.due_date || new Date().toISOString().slice(0, 10),
        note: extraForm.note.trim() || null,
      }));
      const { error: insErr } = await s.from("student_one_time_fees").insert(inserts);
      if (insErr) throw insErr;

      setSuccess(
        `One-time fee "${extraForm.title.trim()}" (₹${amt.toLocaleString("en-IN")}) added for ${targetStudents.length} student(s)!`
      );
      setExtraOpen(false);
      setExtraForm({
        mode: "class",
        class_id: "",
        student_id: "",
        fee_type: "exam",
        title: "Exam Fee",
        amount_due: "",
        due_date: new Date().toISOString().slice(0, 10),
        note: "",
      });
      await load();
    } catch (err: any) {
      setExtraError(err.message || "Failed to add one-time fee.");
    } finally {
      setSavingBulk(false);
    }
  };

  const saveOneTimePayment = async () => {
    if (!payOneTimeOpen || paymentLock.current) return;
    if (!canManage) {
      setModalError("You do not have permission to record fee payments.");
      return;
    }
    setModalError("");
    setError("");
    paymentLock.current = true;
    setIsSubmitting(true);

    try {
      const amount = Number(payment.amount);
      const outstanding = Math.max(
        0,
        Number(payOneTimeOpen.amount_due) - Number(payOneTimeOpen.amount_paid)
      );
      if (!amount || amount <= 0) {
        setModalError("Payment amount must be greater than zero.");
        return;
      }
      if (amount > outstanding) {
        setModalError("Payment cannot exceed the outstanding balance.");
        return;
      }

      const key = paymentKey || crypto.randomUUID();
      if (!paymentKey) setPaymentKey(key);

      const genReceipt =
        "REC-" +
        (payment.paid_on || new Date().toISOString().slice(0, 10)).replace(/-/g, "").slice(0, 6) +
        "-" +
        Math.floor(1000 + Math.random() * 9000);

      const { data: payRow, error: payErr } = await s
        .from("fee_payments")
        .insert({
          organization_id: org,
          student_id: payOneTimeOpen.student_id,
          amount,
          paid_on: payment.paid_on,
          method: payment.method,
          reference: payment.reference || null,
          note: payOneTimeOpen.title,
          one_time_fee_id: payOneTimeOpen.id,
          receipt_no: genReceipt,
          idempotency_key: key,
        })
        .select("id, receipt_no")
        .single();

      if (payErr) throw payErr;

      const newPaid = Number(payOneTimeOpen.amount_paid) + amount;
      const newStatus = newPaid >= Number(payOneTimeOpen.amount_due) ? "paid" : "partial";
      await s
        .from("student_one_time_fees")
        .update({
          amount_paid: newPaid,
          status: newStatus,
          paid_on: payment.paid_on,
        })
        .eq("id", payOneTimeOpen.id);

      const st = map[payOneTimeOpen.student_id];
      if (st) {
        setLastApprovedReceipt({
          studentName: `${st.first_name} ${st.last_name || ""}`.trim(),
          admissionNo: st.admission_no,
          phone: st.guardian_phone || st.phone,
          amount,
          receiptNo: payRow?.receipt_no || genReceipt,
          receiptId: payRow?.id || null,
          utrNumber: payment.reference || null,
        });
      }

      setSuccess(
        `Payment of ₹${amount.toLocaleString("en-IN")} recorded for "${payOneTimeOpen.title}"! Receipt: ${payRow?.receipt_no || genReceipt}`
      );
      setPayOneTimeOpen(null);
      setPaymentKey(null);
      setPayment({ amount: "", paid_on: new Date().toISOString().slice(0, 10), method: "cash", reference: "" });
      await load();
    } catch (err: any) {
      setModalError(err.message || "Failed to record one-time fee payment.");
    } finally {
      paymentLock.current = false;
      setIsSubmitting(false);
    }
  };

  const savePayment = async () => {
    if (!payOpen || paymentLock.current) return;
    if (!canManage) {
      setModalError("You do not have permission to record fee payments.");
      return;
    }
    setModalError("");
    setError("");
    paymentLock.current = true;
    setIsSubmitting(true);

    try {
      const amount = Number(payment.amount);
      const outstanding = Math.max(0, Number(payOpen.amount_due) - Number(payOpen.amount_paid));
      if (!amount || amount <= 0) {
        setModalError("Payment amount must be greater than zero.");
        return;
      }
      if (amount > outstanding) {
        setModalError("Payment cannot exceed the outstanding balance.");
        return;
      }

      // Re-use existing key on retry, or generate once and lock
      const key = paymentKey || crypto.randomUUID();
      if (!paymentKey) setPaymentKey(key);

      let recordSuccess = false;
      let recNo = "";

      // 1. Try atomic RPC
      const { data: rpcData, error: e } = await s.rpc("record_fee_payment", {
        p_organization_id: org,
        p_student_id: payOpen.student_id,
        p_fee_month_id: payOpen.id,
        p_amount: amount,
        p_paid_on: payment.paid_on,
        p_method: payment.method,
        p_reference: payment.reference || null,
        p_idempotency_key: key,
      });

      if (!e && (rpcData?.success || rpcData?.payment_id)) {
        recordSuccess = true;
        recNo = rpcData?.receipt_no || "Generated";
      } else {
        // 2. Direct fallback
        try {
          const genReceipt =
            "REC-" +
            (payment.paid_on || new Date().toISOString().slice(0, 10)).replace(/-/g, "").slice(0, 6) +
            "-" +
            Math.floor(1000 + Math.random() * 9000);

          const { data: payRow, error: payErr } = await s
            .from("fee_payments")
            .insert({
              organization_id: org,
              student_id: payOpen.student_id,
              amount: amount,
              paid_on: payment.paid_on,
              method: payment.method,
              reference: payment.reference || null,
              fee_month: payOpen.fee_month,
              fee_month_id: payOpen.id,
              receipt_no: genReceipt,
              idempotency_key: key,
            })
            .select("id, receipt_no")
            .single();

          if (!payErr) {
            recordSuccess = true;
            recNo = payRow?.receipt_no || genReceipt;
            const newPaid = Number(payOpen.amount_paid) + amount;
            const newStatus = newPaid >= Number(payOpen.amount_due) ? "paid" : "partial";
            await s
              .from("student_fee_months")
              .update({
                amount_paid: newPaid,
                status: newStatus,
                paid_on: payment.paid_on,
              })
              .eq("id", payOpen.id);
          } else {
            setModalError(e?.message || payErr?.message || "Failed to record payment.");
            return;
          }
        } catch (fbErr: any) {
          setModalError(e?.message || fbErr?.message || "Failed to record payment.");
          return;
        }
      }

      if (recordSuccess) {
        setSuccess(`Payment of ₹${amount.toLocaleString("en-IN")} recorded successfully! Receipt: ${recNo}`);
        setPayOpen(null);
        setPaymentKey(null);
        setModalError("");
        setPayment({ amount: "", paid_on: new Date().toISOString().slice(0, 10), method: "cash", reference: "" });
        await load();
      }
    } finally {
      paymentLock.current = false;
      setIsSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <main className="mx-auto max-w-7xl p-8 text-center text-sm text-slate-500">
        Verifying permissions...
      </main>
    );
  }

  if (!hasAccess) {
    return <AccessDenied moduleName="Fees & Accounts" />;
  }

  if (!featureActive) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <FeatureGate featureKey="fees" />
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl p-5 sm:p-8">
      <button
        onClick={() => window.history.back()}
        className="mb-5 inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
      >
        <ArrowLeft size={16} />
        Back
      </button>

      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <p className="text-sm text-slate-500">Finance</p>
          <h1 className="text-3xl font-bold">Fees</h1>
          <p className="mt-2 text-sm text-slate-500">
            Students are shown as one summary. Open a student to see every month.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setExtraError("");
                setExtraOpen(true);
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 cursor-pointer"
            >
              <Plus size={16} className="mr-1 inline" />
              Add Extra / One-Time Fee
            </button>
            <button
              onClick={() => {
                setPlanError("");
                setPlanOpen(true);
              }}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 cursor-pointer"
            >
              <Plus size={17} className="mr-1 inline" />
              Set Bulk / Monthly Fee
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total outstanding</p>
          <p className="mt-2 text-2xl font-bold">₹{totalDue.toLocaleString("en-IN")}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Students with dues</p>
              {defaulters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDefaultersModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition active:scale-95"
                  title="Send WhatsApp Fee Reminders to Parents"
                >
                  <MessageCircle size={13} />
                  <span>WhatsApp Reminders</span>
                </button>
              )}
            </div>
            <p className="mt-2 text-2xl font-bold">
              {defaulters.length}
            </p>
          </div>
          <p className="text-xs text-slate-400 mt-2">
            {defaulters.length > 0 ? "1-Click Reminders Assistant Ready" : "All Accounts Cleared"}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-slate-500">Online Approvals</p>
              {pendingRequestsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("approvals")}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800 border border-amber-300 cursor-pointer"
                >
                  {pendingRequestsCount} Pending
                </button>
              )}
            </div>
            <p className="mt-2 text-2xl font-bold">{pendingRequestsCount}</p>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              {schoolUpi.fee_upi_id ? `UPI: ${schoolUpi.fee_upi_id}` : "School UPI not set"}
            </span>
            <Link href="/settings" className="font-bold text-purple-600 hover:underline">
              {schoolUpi.fee_upi_id ? "Edit UPI" : "Setup UPI →"}
            </Link>
          </div>
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {success && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span className="font-medium">{success}</span>
          </div>
          <div className="flex items-center gap-2">
            {lastApprovedReceipt?.receiptId && (
              <Link
                href={`/fees/receipt/${lastApprovedReceipt.receiptId}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                <Receipt size={13} /> Print Receipt
              </Link>
            )}
            {lastApprovedReceipt?.phone && (
              <a
                href={createWhatsAppUrl(
                  lastApprovedReceipt.phone,
                  formatFeeReceiptMessage({
                    schoolName: orgName,
                    studentName: lastApprovedReceipt.studentName,
                    admissionNo: lastApprovedReceipt.admissionNo,
                    amount: lastApprovedReceipt.amount,
                    receiptNo: lastApprovedReceipt.receiptNo,
                    utrNumber: lastApprovedReceipt.utrNumber,
                    originUrl,
                    receiptId: lastApprovedReceipt.receiptId,
                  })
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle size={13} /> WhatsApp Receipt
              </a>
            )}
            <button onClick={() => setSuccess("")} className="text-emerald-600 hover:text-emerald-800 ml-1">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          onClick={() => setTab("dues")}
          className={
            tab === "dues"
              ? "rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              : "rounded-xl border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
          }
        >
          Fee dues
        </button>
        <button
          onClick={() => setTab("approvals")}
          className={
            tab === "approvals"
              ? "inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              : "inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
          }
        >
          <span>Online Approvals</span>
          {pendingRequestsCount > 0 && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-slate-900">
              {pendingRequestsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setTab("payments")}
          className={
            tab === "payments"
              ? "rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              : "rounded-xl border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
          }
        >
          Payment history
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl border bg-white px-3 py-2 shadow-sm">
        <Search size={17} className="text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search student..."
          className="w-full text-sm outline-none"
        />
      </div>

      {tab === "dues" ? (
        <div className="mt-4 overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-500">
            <span>Student</span>
            <span>Months due</span>
            <span>Outstanding</span>
            <span>Actions</span>
          </div>
          {grouped.map((g: any) => (
            <div
              key={g.student.id}
              className="grid w-full grid-cols-[1fr_auto_auto_auto] items-center gap-4 border-t px-5 py-3.5 hover:bg-slate-50/70 transition"
            >
              <button
                type="button"
                onClick={() => setSelected(g.student)}
                className="text-left min-w-0"
              >
                <div className="font-semibold text-sm text-slate-900">
                  {g.student.first_name} {g.student.last_name || ""}
                  <span className="ml-2 text-xs font-normal text-slate-400 font-mono">
                    {g.student.admission_no}
                  </span>
                </div>
                {(g.student.guardian_phone || g.student.phone) && (
                  <span className="text-[11px] text-slate-400 font-mono block mt-0.5">
                    📞 {g.student.guardian_phone || g.student.phone}
                  </span>
                )}
              </button>

              <div className="text-right">
                <span className={g.months ? "font-semibold text-amber-700 text-xs block" : "text-slate-400 text-xs block"}>
                  {g.months} month{g.months === 1 ? "" : "s"}
                </span>
                {g.extraDueCount > 0 && (
                  <span className="inline-block mt-0.5 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                    +{g.extraDueCount} extra fee{g.extraDueCount === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              <span className="font-bold text-sm text-slate-900">
                ₹{g.due.toLocaleString("en-IN")}
              </span>

              <div className="flex items-center gap-2">
                {g.due > 0 && canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      const oldestDue = [...g.rows]
                        .filter((r: M) => Math.max(0, Number(r.amount_due) - Number(r.amount_paid)) > 0)
                        .sort((a: M, b: M) => a.fee_month.localeCompare(b.fee_month))[0];
                      if (oldestDue) {
                        const bal = Math.max(0, Number(oldestDue.amount_due) - Number(oldestDue.amount_paid));
                        setCounterQrTarget({ student: g.student, monthRow: oldestDue, amount: bal });
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-100 transition cursor-pointer"
                    title="Show School UPI Dynamic QR for Counter Payment"
                  >
                    <QrCode size={13} />
                    <span className="hidden md:inline">QR Collect</span>
                  </button>
                )}
                {g.due > 0 && (
                  <a
                    href={createWhatsAppUrl(
                      g.student.guardian_phone || g.student.phone,
                      formatFeeReminderMessage({
                        studentName: `${g.student.first_name} ${g.student.last_name || ""}`.trim(),
                        admissionNo: g.student.admission_no,
                        className: g.student.class_id ? classMap.get(g.student.class_id) || "Class" : "Class",
                        schoolName: orgName,
                        dueAmount: g.due,
                        dueMonthsCount: g.months,
                        originUrl,
                        studentId: g.student.id,
                      })
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setNotifiedDefaulters((prev) => new Set(prev).add(g.student.id))}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition shadow-sm ${
                      notifiedDefaulters.has(g.student.id)
                        ? "bg-slate-100 text-slate-600 border border-slate-200"
                        : "bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 shadow-emerald-600/20"
                    }`}
                    title={
                      g.student.guardian_phone || g.student.phone
                        ? `Send WhatsApp reminder to parent (${g.student.guardian_phone || g.student.phone})`
                        : "No phone registered"
                    }
                  >
                    <MessageCircle size={13} />
                    <span className="hidden sm:inline">
                      {notifiedDefaulters.has(g.student.id) ? "Sent ✓" : "WhatsApp"}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(g.student)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
                  title="View Student Fee Ledger"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          ))}
          {!grouped.length && (
            <div className="p-10 text-center text-sm text-slate-500">No students found.</div>
          )}
        </div>
      ) : tab === "approvals" ? (
        <div className="mt-4 overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50/70 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Parent Online UPI / Bank Verification Queue
              </h3>
              <p className="text-xs text-slate-500">
                Verify UTR against your bank/PhonePe alert and click Approve to instantly update ledger &amp; issue receipt.
              </p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              {pendingRequestsCount} Pending
            </span>
          </div>

          {paymentRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No parent UPI payment submissions yet. When parents pay via Parent Portal or WhatsApp Quick-Pay links, their UTR proofs appear here.
            </div>
          ) : (
            <div className="divide-y">
              {paymentRequests
                .filter((r) => {
                  const st = map[r.student_id];
                  if (!q.trim()) return true;
                  const txt = `${st?.first_name || ""} ${st?.last_name || ""} ${st?.admission_no || ""} ${r.utr_number}`.toLowerCase();
                  return txt.includes(q.toLowerCase());
                })
                .map((r) => {
                  const st = map[r.student_id];
                  const cleanProofPath = r.screenshot_url ? r.screenshot_url.trim().replace(/^\/+/, "") : "";
                  const proofSignedUrl = r.screenshot_url
                    ? proofUrlMap[r.screenshot_url] || proofUrlMap[cleanProofPath] || ""
                    : "";
                  const isBusy = reviewingId === r.id;

                  return (
                    <div
                      key={r.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/60"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            {st ? `${st.first_name} ${st.last_name || ""}` : "Student"}
                          </span>
                          {st && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                              {st.admission_no}
                            </span>
                          )}
                          <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-purple-700">
                            {r.payment_method}
                          </span>
                          {r.status === "pending" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Clock size={11} /> Pending Review
                            </span>
                          ) : r.status === "approved" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 size={11} /> Approved
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-800">
                              <XCircle size={11} /> Rejected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">
                          Amount:{" "}
                          <strong className="font-mono text-sm text-slate-900">
                            ₹{Number(r.amount).toLocaleString("en-IN")}
                          </strong>{" "}
                          &bull; UTR: <strong className="font-mono text-purple-700">{r.utr_number}</strong>{" "}
                          &bull; Paid on: {r.paid_on}
                        </p>
                        {r.rejection_reason && (
                          <p className="text-[11px] font-semibold text-rose-600">
                            Rejection reason: {r.rejection_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {proofSignedUrl && (
                          <a
                            href={proofSignedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink size={12} /> View Slip
                          </a>
                        )}

                        {r.status === "pending" && canManage && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewRequest(r, "approve")}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <ShieldCheck size={14} />
                              )}
                              <span>Approve &amp; Receipt</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewRequest(r, "reject")}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle size={13} />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {r.status === "approved" && r.receipt_id && (
                          <Link
                            href={`/fees/receipt/${r.receipt_id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <Receipt size={13} /> Receipt
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <PaymentHistory
          s={s}
          org={org}
          students={students}
          q={q}
          canManage={canManage}
          onRefresh={load}
        />
      )}

      {selected && (
        <StudentLedger
          student={selected}
          months={months.filter((m) => m.student_id === selected.id)}
          extraFees={oneTimeFees.filter((f) => f.student_id === selected.id)}
          canManage={canManage}
          orgName={orgName}
          originUrl={originUrl}
          className={selected.class_id ? classMap.get(selected.class_id) : undefined}
          onClose={() => setSelected(null)}
          onPay={(m) => {
            setPayOpen(m);
            setModalError("");
            setError("");
            setPaymentKey(crypto.randomUUID());
            setPayment({ ...payment, amount: String(Number(m.amount_due) - Number(m.amount_paid)) });
          }}
          onPayOneTime={(f) => {
            setPayOneTimeOpen(f);
            setModalError("");
            setError("");
            setPaymentKey(crypto.randomUUID());
            setPayment({ ...payment, amount: String(Number(f.amount_due) - Number(f.amount_paid)) });
          }}
          onDeleteOneTime={async (f) => {
            if (!canManage) return;
            if (Number(f.amount_paid) > 0) {
              setError("Cannot delete a one-time fee that already has recorded payments.");
              return;
            }
            if (!confirm(`Remove "${f.title}" from this student?`)) return;
            await s.from("student_one_time_fees").delete().eq("id", f.id).eq("organization_id", org);
            await load();
          }}
          onDeletePlan={async () => {
            if (!canManage) return;
            await s
              .from("student_fee_plans")
              .update({ active: false })
              .eq("student_id", selected.id)
              .eq("organization_id", org);
            setSelected(null);
            load();
          }}
        />
      )}

      {planOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex justify-between">
              <div>
                <h2 className="text-xl font-bold">Set Bulk / Monthly Tuition Fee</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Apply monthly tuition fee to an entire class in 1 click or a single student.
                </p>
              </div>
              <button onClick={() => setPlanOpen(false)}>
                <X />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPlan({ ...plan, mode: "class" })}
                className={
                  plan.mode === "class"
                    ? "rounded-lg bg-white py-2 text-xs font-bold text-slate-900 shadow-sm"
                    : "rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                }
              >
                Entire Class (Bulk)
              </button>
              <button
                type="button"
                onClick={() => setPlan({ ...plan, mode: "student" })}
                className={
                  plan.mode === "student"
                    ? "rounded-lg bg-white py-2 text-xs font-bold text-slate-900 shadow-sm"
                    : "rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                }
              >
                Single Student
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {plan.mode === "class" ? (
                <div>
                  <select
                    value={plan.class_id}
                    onChange={(e) => setPlan({ ...plan, class_id: e.target.value })}
                    className="w-full rounded-xl border px-3 py-2.5 text-sm"
                  >
                    <option value="">Select Class (Bulk Apply)</option>
                    {classes.map((c) => {
                      const cnt = students.filter((st) => st.class_id === c.id).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({cnt} active student{cnt === 1 ? "" : "s"})
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <select
                  value={plan.student_id}
                  onChange={(e) => setPlan({ ...plan, student_id: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                >
                  <option value="">Select student</option>
                  {students.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.admission_no} — {x.first_name} {x.last_name || ""}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="number"
                min="0"
                value={plan.monthly_amount}
                onChange={(e) => setPlan({ ...plan, monthly_amount: e.target.value })}
                placeholder="Monthly fee (₹)"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
              <label className="block text-sm">
                Apply from
                <input
                  type="date"
                  value={plan.applied_from}
                  onChange={(e) => setPlan({ ...plan, applied_from: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm"
                />
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={plan.update_existing_unpaid}
                  onChange={(e) => setPlan({ ...plan, update_existing_unpaid: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Also update existing unpaid pending months from this date</span>
              </label>
              <input
                value={plan.note}
                onChange={(e) => setPlan({ ...plan, note: e.target.value })}
                placeholder="Note (optional, e.g. Session 2026-27 Tuition)"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
            </div>
            {planError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {planError}
              </div>
            )}
            <button
              disabled={savingBulk}
              onClick={savePlan}
              className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {savingBulk
                ? "Applying..."
                : plan.mode === "class"
                  ? "Apply Monthly Fee to Class"
                  : "Apply Monthly Fee"}
            </button>
          </div>
        </div>
      )}

      {extraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex justify-between">
              <div>
                <h2 className="text-xl font-bold">Add One-Time / Extra Fee</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Charge Exam Fee, Admission Fee, Annual/Tie-Belt or Bus Fee to a class or student.
                </p>
              </div>
              <button onClick={() => setExtraOpen(false)}>
                <X />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setExtraForm({ ...extraForm, mode: "class" })}
                className={
                  extraForm.mode === "class"
                    ? "rounded-lg bg-white py-2 text-xs font-bold text-slate-900 shadow-sm"
                    : "rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                }
              >
                Entire Class (Bulk)
              </button>
              <button
                type="button"
                onClick={() => setExtraForm({ ...extraForm, mode: "student" })}
                className={
                  extraForm.mode === "student"
                    ? "rounded-lg bg-white py-2 text-xs font-bold text-slate-900 shadow-sm"
                    : "rounded-lg py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                }
              >
                Single Student
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {extraForm.mode === "class" ? (
                <select
                  value={extraForm.class_id}
                  onChange={(e) => setExtraForm({ ...extraForm, class_id: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                >
                  <option value="">Select Class (Bulk Apply)</option>
                  {classes.map((c) => {
                    const cnt = students.filter((st) => st.class_id === c.id).length;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({cnt} active student{cnt === 1 ? "" : "s"})
                      </option>
                    );
                  })}
                </select>
              ) : (
                <select
                  value={extraForm.student_id}
                  onChange={(e) => setExtraForm({ ...extraForm, student_id: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                >
                  <option value="">Select student</option>
                  {students.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.admission_no} — {x.first_name} {x.last_name || ""}
                    </option>
                  ))}
                </select>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={extraForm.fee_type}
                  onChange={(e) => {
                    const ft = e.target.value;
                    const defaultTitles: Record<string, string> = {
                      exam: "Exam Fee",
                      admission: "Admission Fee",
                      annual: "Annual / Activity Fee",
                      transport: "Transport / Bus Fee",
                      one_time: "One-Time Fee",
                      other: "Other Fee",
                    };
                    setExtraForm({
                      ...extraForm,
                      fee_type: ft,
                      title: defaultTitles[ft] || extraForm.title,
                    });
                  }}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                >
                  <option value="exam">Exam Fee</option>
                  <option value="admission">Admission Fee</option>
                  <option value="annual">Annual / Cultural / ID Fee</option>
                  <option value="transport">Transport / Bus Fee</option>
                  <option value="one_time">One-Time Fee</option>
                  <option value="other">Other Charge</option>
                </select>
                <input
                  value={extraForm.title}
                  onChange={(e) => setExtraForm({ ...extraForm, title: e.target.value })}
                  placeholder="Fee Title (e.g. Half Yearly Exam Fee)"
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  min="1"
                  value={extraForm.amount_due}
                  onChange={(e) => setExtraForm({ ...extraForm, amount_due: e.target.value })}
                  placeholder="Amount (₹)"
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                />
                <input
                  type="date"
                  value={extraForm.due_date}
                  onChange={(e) => setExtraForm({ ...extraForm, due_date: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2.5 text-sm"
                />
              </div>

              <input
                value={extraForm.note}
                onChange={(e) => setExtraForm({ ...extraForm, note: e.target.value })}
                placeholder="Note (optional)"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
            </div>

            {extraError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {extraError}
              </div>
            )}
            <button
              disabled={savingBulk}
              onClick={saveExtraFee}
              className="mt-5 w-full rounded-xl bg-purple-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-800 disabled:opacity-50"
            >
              {savingBulk
                ? "Adding..."
                : extraForm.mode === "class"
                  ? "Add Fee to Entire Class"
                  : "Add One-Time Fee"}
            </button>
          </div>
        </div>
      )}

      {payOneTimeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex justify-between">
              <h2 className="text-xl font-bold">Receive Extra Fee Payment</h2>
              <button onClick={() => setPayOneTimeOpen(null)}>
                <X />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {map[payOneTimeOpen.student_id]?.first_name} · <b>{payOneTimeOpen.title}</b> · Outstanding ₹
              {(Number(payOneTimeOpen.amount_due) - Number(payOneTimeOpen.amount_paid)).toLocaleString("en-IN")}
            </p>
            <div className="mt-5 space-y-3">
              <input
                type="number"
                min="0"
                value={payment.amount}
                onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
                placeholder="Amount"
              />
              <input
                type="date"
                value={payment.paid_on}
                onChange={(e) => setPayment({ ...payment, paid_on: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
              <select
                value={payment.method}
                onChange={(e) => setPayment({ ...payment, method: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              >
                <option value="cash">cash</option>
                <option value="upi">upi</option>
                <option value="bank">bank</option>
                <option value="card">card</option>
              </select>
              <input
                value={payment.reference}
                onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
                placeholder="Reference / transaction ID"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
            </div>
            {modalError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {modalError}
              </div>
            )}
            <button
              disabled={isSubmitting}
              onClick={saveOneTimePayment}
              className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {isSubmitting ? "Recording…" : "Save payment & Generate Receipt"}
            </button>
          </div>
        </div>
      )}

      {payOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex justify-between">
              <h2 className="text-xl font-bold">Receive payment</h2>
              <button onClick={() => setPayOpen(null)}>
                <X />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {map[payOpen.student_id]?.first_name} · {payOpen.fee_month.slice(0, 7)} · Outstanding ₹
              {(Number(payOpen.amount_due) - Number(payOpen.amount_paid)).toLocaleString("en-IN")}
            </p>
            <div className="mt-5 space-y-3">
              <input
                type="number"
                min="0"
                value={payment.amount}
                onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
                placeholder="Amount"
              />
              <input
                type="date"
                value={payment.paid_on}
                onChange={(e) => setPayment({ ...payment, paid_on: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
              <select
                value={payment.method}
                onChange={(e) => setPayment({ ...payment, method: e.target.value })}
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              >
                <option value="cash">cash</option>
                <option value="upi">upi</option>
                <option value="bank">bank</option>
                <option value="card">card</option>
              </select>
              <input
                value={payment.reference}
                onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
                placeholder="Reference / transaction ID"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
              />
            </div>
            {modalError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {modalError}
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                disabled={isSubmitting}
                onClick={savePayment}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Receipt size={16} />
                {isSubmitting ? "Processing payment..." : "Save payment & receipt"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const st = map[payOpen.student_id];
                  const amt = Number(payment.amount) || Math.max(0, Number(payOpen.amount_due) - Number(payOpen.amount_paid));
                  if (st) {
                    setCounterQrTarget({ student: st, monthRow: payOpen, amount: amt });
                    setPayOpen(null);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-purple-300 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-800 hover:bg-purple-100 transition cursor-pointer"
              >
                <QrCode size={16} />
                <span>Show School QR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: COUNTER DYNAMIC SCHOOL QR COLLECTION (OPTION 2)          */}
      {/* ============================================================== */}
      {counterQrTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="my-6 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-800">
                  Counter UPI QR Collection
                </span>
                <h2 className="mt-1.5 text-lg font-black text-slate-900">
                  {counterQrTarget.student.first_name} {counterQrTarget.student.last_name || ""} ({counterQrTarget.student.admission_no})
                </h2>
                <p className="text-xs text-slate-500">
                  Month:{" "}
                  {new Date(counterQrTarget.monthRow.fee_month + "T00:00:00").toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}{" "}
                  &bull; Collecting:{" "}
                  <strong className="text-emerald-700 font-mono">
                    ₹{counterQrTarget.amount.toLocaleString("en-IN")}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCounterQrTarget(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            {!schoolUpi.fee_upi_id && !schoolUpi.fee_qr_url ? (
              <div className="my-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
                <p className="text-sm font-bold text-amber-950">
                  School UPI ID / QR abhi Settings me configure nahi hai!
                </p>
                <p className="text-xs text-amber-800">
                  Counter par Dynamic QR dikhane ke liye pehle Settings me apna UPI ID save karein.
                </p>
                <Link
                  href="/settings"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Configure School UPI in Settings →
                </Link>
              </div>
            ) : (
              <div className="mt-4">
                <SchoolUpiQrCheckout
                  studentId={counterQrTarget.student.id}
                  studentName={`${counterQrTarget.student.first_name} ${counterQrTarget.student.last_name || ""}`.trim()}
                  admissionNo={counterQrTarget.student.admission_no}
                  amountInRupees={counterQrTarget.amount}
                  upiId={schoolUpi.fee_upi_id}
                  payeeName={schoolUpi.fee_upi_name || orgName}
                  staticQrUrl={schoolUpi.fee_qr_url}
                  bankDetails={schoolUpi.fee_bank_details}
                  mode="counter"
                  counterConfirming={counterConfirming}
                  onCounterConfirm={handleCounterQrConfirm}
                />
              </div>
            )}
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* MODAL: BULK WHATSAPP FEE DEFAULTERS ASSISTANT                   */}
      {/* ============================================================== */}
      {showDefaultersModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-emerald-50/50 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/30">
                  <MessageCircle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    Fee Dues WhatsApp Assistant
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {defaulters.length} Defaulters
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Send 1-click personalized fee reminders to parents &bull; Zero API Fees
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowDefaultersModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Quick Actions & Stats */}
            <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-600 font-medium">
                Reminded: <strong className="text-emerald-700">{notifiedDefaulters.size}</strong> of {defaulters.length} &bull; Total Pending: <strong className="text-slate-900 font-bold">₹{totalDue.toLocaleString("en-IN")}</strong>
              </div>
              <button
                type="button"
                onClick={copyDefaultersBroadcast}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm"
              >
                {copiedDefaulters ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copiedDefaulters ? "List Copied!" : "Copy Broadcast List"}</span>
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
              {defaulters.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  🎉 All student fees are completely cleared! No pending dues.
                </div>
              ) : (
                defaulters.map((g: any) => {
                  const targetPhone = g.student.guardian_phone || g.student.phone;
                  const cName = g.student.class_id ? classMap.get(g.student.class_id) || "Class" : "Class";
                  const isSent = notifiedDefaulters.has(g.student.id);
                  const msg = formatFeeReminderMessage({
                    studentName: `${g.student.first_name} ${g.student.last_name || ""}`.trim(),
                    admissionNo: g.student.admission_no,
                    className: cName,
                    schoolName: orgName,
                    dueAmount: g.due,
                    dueMonthsCount: g.months,
                    originUrl,
                    studentId: g.student.id,
                  });
                  const waUrl = createWhatsAppUrl(targetPhone, msg);

                  return (
                    <div
                      key={g.student.id}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition ${
                        isSent
                          ? "bg-emerald-50/40 border-emerald-200"
                          : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-slate-900 truncate">
                            {g.student.first_name} {g.student.last_name || ""}
                          </h4>
                          <span className="text-xs font-mono text-slate-400">
                            {g.student.admission_no}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium">
                          {cName} &bull; <strong className="text-amber-700">{g.months} mos due</strong>
                        </p>
                        <p className="text-[11px] font-mono mt-0.5">
                          {targetPhone ? (
                            <span className="text-slate-600 font-semibold">📞 {targetPhone}</span>
                          ) : (
                            <span className="text-red-500 font-semibold">⚠️ No parent phone</span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="block text-sm font-bold text-slate-900">
                            ₹{g.due.toLocaleString("en-IN")}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">
                            Pending
                          </span>
                        </div>

                        {targetPhone ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setNotifiedDefaulters((prev) => new Set(prev).add(g.student.id))}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition shadow-sm ${
                              isSent
                                ? "bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200"
                                : "bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 shadow-emerald-600/25"
                            }`}
                          >
                            <MessageCircle size={14} />
                            <span>{isSent ? "Sent ✓" : "Remind"}</span>
                          </a>
                        ) : (
                          <button
                            disabled
                            className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-400 cursor-not-allowed"
                          >
                            Missing Phone
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-slate-200 bg-slate-50/80 px-6 py-3.5 flex items-center justify-between text-xs text-slate-500">
              <span className="hidden sm:inline">
                💡 Reminders contain student name, pending months, exact due amount, and parent fee portal link.
              </span>
              <button
                type="button"
                onClick={() => setShowDefaultersModal(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700 hover:bg-slate-100 transition shadow-sm ml-auto"
              >
                Close Assistant
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function StudentLedger({
  student,
  months,
  extraFees,
  canManage,
  orgName,
  originUrl,
  className,
  onClose,
  onPay,
  onPayOneTime,
  onDeleteOneTime,
  onDeletePlan,
}: {
  student: S;
  months: M[];
  extraFees: OneTimeFee[];
  canManage: boolean;
  orgName: string;
  originUrl: string;
  className?: string;
  onClose: () => void;
  onPay: (m: M) => void;
  onPayOneTime: (f: OneTimeFee) => void;
  onDeleteOneTime: (f: OneTimeFee) => void;
  onDeletePlan: () => void;
}) {
  const [copiedQuickLink, setCopiedQuickLink] = useState(false);
  const due =
    months.reduce((a, m) => a + Math.max(0, Number(m.amount_due) - Number(m.amount_paid)), 0) +
    extraFees.reduce((a, f) => a + Math.max(0, Number(f.amount_due) - Number(f.amount_paid)), 0);
  const totalPaid =
    months.reduce((a, m) => a + Number(m.amount_paid), 0) +
    extraFees.reduce((a, f) => a + Number(f.amount_paid), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b bg-white p-5">
          <div>
            <h2 className="text-xl font-bold">
              {student.first_name} {student.last_name || ""}
            </h2>
            <p className="text-sm text-slate-500">
              {student.admission_no} · Outstanding ₹{due.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {due > 0 && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${originUrl}/pay-fee?s=${encodeURIComponent(student.id)}`);
                  setCopiedQuickLink(true);
                  setTimeout(() => setCopiedQuickLink(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-100 transition cursor-pointer"
                title="Copy 1-Click Payment Link for Parent"
              >
                {copiedQuickLink ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedQuickLink ? "Pay Link Copied!" : "Copy Pay Link"}</span>
              </button>
            )}
            {due > 0 && (student.guardian_phone || student.phone) && (
              <a
                href={createWhatsAppUrl(
                  student.guardian_phone || student.phone,
                  formatFeeReminderMessage({
                    studentName: `${student.first_name} ${student.last_name || ""}`.trim(),
                    admissionNo: student.admission_no,
                    className: className || "Class",
                    schoolName: orgName,
                    dueAmount: due,
                    dueMonthsCount: months.filter(
                      (m) => Math.max(0, Number(m.amount_due) - Number(m.amount_paid)) > 0
                    ).length,
                    originUrl,
                    studentId: student.id,
                  })
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
                title="Send WhatsApp Reminder to Parent"
              >
                <MessageCircle size={14} />
                <span>WhatsApp Reminder</span>
              </a>
            )}
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border p-3">
              <small className="text-slate-500">Months</small>
              <b className="mt-1 block">{months.length}</b>
            </div>
            <div className="rounded-xl border p-3">
              <small className="text-slate-500">Due</small>
              <b className="mt-1 block">₹{due.toLocaleString("en-IN")}</b>
            </div>
            <div className="rounded-xl border p-3">
              <small className="text-slate-500">Paid</small>
              <b className="mt-1 block">₹{totalPaid.toLocaleString("en-IN")}</b>
            </div>
          </div>

          {extraFees.length > 0 && (
            <div className="mt-5 overflow-hidden rounded-xl border border-purple-200">
              <div className="bg-purple-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-purple-800">
                One-Time &amp; Extra Fees
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="p-3 text-left">Fee Title</th>
                    <th className="p-3">Due</th>
                    <th className="p-3">Paid</th>
                    <th className="p-3">Balance</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {extraFees.map((f) => {
                    const bal = Math.max(0, Number(f.amount_due) - Number(f.amount_paid));
                    return (
                      <tr key={f.id} className="border-t">
                        <td className="p-3 font-medium">
                          <div>{f.title}</div>
                          <span className="text-[11px] uppercase text-slate-400">
                            {f.fee_type.replace(/_/g, " ")} · Due {f.due_date}
                          </span>
                        </td>
                        <td className="p-3 text-center">₹{Number(f.amount_due).toLocaleString("en-IN")}</td>
                        <td className="p-3 text-center">₹{Number(f.amount_paid).toLocaleString("en-IN")}</td>
                        <td className="p-3 text-center font-semibold">₹{bal.toLocaleString("en-IN")}</td>
                        <td className="p-3 text-right space-x-2">
                          {f.status !== "paid" && canManage && (
                            <button
                              onClick={() => onPayOneTime(f)}
                              className="rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800"
                            >
                              Receive
                            </button>
                          )}
                          {Number(f.amount_paid) === 0 && canManage && (
                            <button
                              onClick={() => onDeleteOneTime(f)}
                              className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                              title="Remove extra fee"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 overflow-hidden rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3 text-left">Month</th>
                  <th className="p-3">Due</th>
                  <th className="p-3">Paid</th>
                  <th className="p-3">Balance</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="p-3 font-medium">
                      {new Date(m.fee_month + "T00:00:00").toLocaleDateString("en-IN", {
                        month: "long",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-3 text-center">₹{Number(m.amount_due).toLocaleString("en-IN")}</td>
                    <td className="p-3 text-center">₹{Number(m.amount_paid).toLocaleString("en-IN")}</td>
                    <td className="p-3 text-center font-semibold">
                      ₹{Math.max(0, Number(m.amount_due) - Number(m.amount_paid)).toLocaleString("en-IN")}
                    </td>
                    <td className="p-3 text-right">
                      {m.status !== "paid" && canManage && (
                        <button
                          onClick={() => onPay(m)}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white hover:bg-slate-800"
                        >
                          Receive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManage && (
            <button
              onClick={onDeletePlan}
              className="mt-4 rounded-lg border px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 size={14} className="mr-1 inline" />
              Deactivate fee plan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PaymentHistory({
  s,
  org,
  students,
  q,
  canManage,
  onRefresh,
}: {
  s: any;
  org: string;
  students: S[];
  q: string;
  canManage: boolean;
  onRefresh: () => void;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState<string>("");

  useEffect(() => {
    (async () => {
      const { data } = await s
        .from("fee_payments")
        .select("id,student_id,amount,paid_on,method,reference,receipt_no,fee_month,fee_month_id,one_time_fee_id,note")
        .eq("organization_id", org)
        .order("paid_on", { ascending: false });
      setRows(data || []);
    })();
  }, [org]);

  const map = Object.fromEntries(students.map((x) => [x.id, x]));

  const del = async (r: any) => {
    if (!canManage) return;
    if (!confirm("Delete this payment? The due balance will be restored.")) return;
    setBusy(r.id);

    try {
      // 1. Reverse one-time fee if linked
      if (r.one_time_fee_id) {
        const { data: ot } = await s
          .from("student_one_time_fees")
          .select("amount_paid, amount_due")
          .eq("id", r.one_time_fee_id)
          .single();
        if (ot) {
          const paid = Math.max(0, Number(ot.amount_paid) - Number(r.amount));
          await s
            .from("student_one_time_fees")
            .update({
              amount_paid: paid,
              status: paid === 0 ? "pending" : paid >= Number(ot.amount_due) ? "paid" : "partial",
              paid_on: paid === 0 ? null : r.paid_on,
            })
            .eq("id", r.one_time_fee_id);
        }
        await s.from("fee_payments").delete().eq("id", r.id);
      } else {
        // 2. Try atomic reverse_fee_payment RPC
        const { error: rpcErr } = await s.rpc("reverse_fee_payment", { p_payment_id: r.id });
        if (rpcErr) {
          // Fallback for transitional DB state
          const { data: m } = await s
            .from("student_fee_months")
            .select("amount_paid, amount_due")
            .eq("id", r.fee_month_id)
            .single();

          if (m) {
            const paid = Math.max(0, Number(m.amount_paid) - Number(r.amount));
            await s
              .from("student_fee_months")
              .update({
                amount_paid: paid,
                status: paid === 0 ? "due" : paid >= Number(m.amount_due) ? "paid" : "partial",
                paid_on: paid === 0 ? null : r.paid_on,
              })
              .eq("id", r.fee_month_id);
          }
          await s.from("fee_payments").delete().eq("id", r.id);
        }
      }
      setRows((v) => v.filter((x) => x.id !== r.id));
      onRefresh();
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="mt-4 overflow-x-auto rounded-2xl border bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="p-4 text-left">Student</th>
            <th className="p-4 text-left">Month</th>
            <th className="p-4 text-left">Amount</th>
            <th className="p-4 text-left">Date</th>
            <th className="p-4 text-left">Method</th>
            <th className="p-4 text-right">Receipt</th>
            {canManage && <th className="p-4"></th>}
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) =>
              (map[r.student_id]?.first_name + " " + (map[r.student_id]?.last_name || ""))
                .toLowerCase()
                .includes(q.toLowerCase())
            )
            .map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-4 font-medium">
                  {map[r.student_id]?.first_name} {map[r.student_id]?.last_name || ""}
                </td>
                <td className="p-4 text-slate-600">
                  {r.fee_month || (r.one_time_fee_id ? r.note || "Extra Fee" : "—")}
                </td>
                <td className="p-4 font-semibold">₹{Number(r.amount).toLocaleString("en-IN")}</td>
                <td className="p-4 text-slate-600">{r.paid_on}</td>
                <td className="p-4 capitalize text-slate-600">{r.method}</td>
                <td className="p-4 text-right font-medium">
                  {r.receipt_no ? (
                    <a
                      href={`/fees/receipt/${r.id}`}
                      target="_blank"
                      className="text-indigo-700 hover:underline"
                    >
                      {r.receipt_no}
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                {canManage && (
                  <td className="p-4 text-right">
                    <button
                      disabled={busy === r.id}
                      onClick={() => del(r)}
                      className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      title="Reverse and delete payment"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
