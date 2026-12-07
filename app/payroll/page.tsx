"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useUserAccess } from "@/lib/auth/permissions";
import AccessDenied from "@/components/auth/AccessDenied";
import FeatureGate from "@/components/FeatureGate";
import { fetchInstitutionFeatures } from "@/lib/features";
import { resolveStorageUrl } from "@/lib/storage";

type PayrollProfile = {
  id: string;
  organization_id: string;
  teacher_id: string | null;
  profile_id: string | null;
  employee_name: string;
  designation: string;
  phone: string | null;
  monthly_salary: number;
  paid_leaves_per_month: number;
  weekly_off_days: number[];
  include_second_fourth_sat: boolean;
  upi_id: string | null;
  bank_details: string | null;
  is_active: boolean;
};

type PayrollSlip = {
  id: string;
  organization_id: string;
  payroll_profile_id: string;
  salary_month: string;
  employee_name: string;
  designation: string | null;
  base_salary: number;
  total_days_in_month: number;
  weekly_off_days_count: number;
  holiday_days_count: number;
  present_days: number;
  leave_days: number;
  absent_days: number;
  paid_leaves_allowed: number;
  paid_leaves_used: number;
  unpaid_deductible_days: number;
  per_day_rate: number;
  deduction_amount: number;
  bonus_amount: number;
  advance_deduction: number;
  net_payable: number;
  status: "draft" | "paid";
  paid_on: string | null;
  payment_mode: string | null;
  payment_reference: string | null;
  expense_id: string | null;
  slip_no: string | null;
  note: string | null;
};

type TeacherAttRow = {
  teacher_id: string;
  attendance_date: string;
  status: string;
};

const WEEKDAYS = [
  { day: 0, short: "Sun", full: "Sunday" },
  { day: 1, short: "Mon", full: "Monday" },
  { day: 2, short: "Tue", full: "Tuesday" },
  { day: 3, short: "Wed", full: "Wednesday" },
  { day: 4, short: "Thu", full: "Thursday" },
  { day: 5, short: "Fri", full: "Friday" },
  { day: 6, short: "Sat", full: "Saturday" },
];

function getDaysInMonth(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

function isWeeklyOffDate(dateStr: string, weeklyOffDays: number[], includeSecondFourthSat: boolean): boolean {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  if (weeklyOffDays.includes(dow)) return true;
  if (includeSecondFourthSat && dow === 6) {
    const nthSat = Math.ceil(d / 7);
    if (nthSat === 2 || nthSat === 4) return true;
  }
  return false;
}

function countWeeklyOffsInMonth(ym: string, weeklyOffDays: number[], includeSecondFourthSat: boolean): number {
  const days = getDaysInMonth(ym);
  let count = 0;
  for (let d = 1; d <= days; d++) {
    const dateStr = `${ym}-${String(d).padStart(2, "0")}`;
    if (isWeeklyOffDate(dateStr, weeklyOffDays, includeSecondFourthSat)) {
      count++;
    }
  }
  return count;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function computeSalaryBreakdown(params: {
  baseSalary: number;
  totalDays: number;
  weeklyOffCount: number;
  holidayCount: number;
  leaveDays: number;
  absentDays: number;
  paidLeavesAllowed: number;
  bonusAmount: number;
  advanceDeduction: number;
  overridePresentDays?: number;
}) {
  const {
    baseSalary,
    totalDays,
    weeklyOffCount,
    holidayCount,
    leaveDays,
    absentDays,
    paidLeavesAllowed,
    bonusAmount,
    advanceDeduction,
    overridePresentDays,
  } = params;

  const paidLeavesUsed = Math.min(Math.max(0, leaveDays), Math.max(0, paidLeavesAllowed));
  const excessUnpaidLeaves = Math.max(0, leaveDays - Math.max(0, paidLeavesAllowed));
  // Weekly Offs and Holidays NEVER deduct pay! Only unapproved absent + excess unpaid leaves deduct.
  const unpaidDeductibleDays = Math.max(0, Number((absentDays + excessUnpaidLeaves).toFixed(1)));
  const perDayRate = totalDays > 0 ? baseSalary / totalDays : 0;
  const deductionAmount = Math.round(unpaidDeductibleDays * perDayRate);
  const netPayable = Math.max(0, Math.round(baseSalary - deductionAmount + bonusAmount - advanceDeduction));
  const workingDays = Math.max(0, totalDays - weeklyOffCount - holidayCount);
  const presentDays =
    typeof overridePresentDays === "number"
      ? overridePresentDays
      : Math.max(0, workingDays - leaveDays - absentDays);

  return {
    paidLeavesUsed,
    excessUnpaidLeaves,
    unpaidDeductibleDays,
    perDayRate: Number(perDayRate.toFixed(2)),
    deductionAmount,
    netPayable,
    presentDays,
  };
}

export default function PayrollPage() {
  const supabase = createClient();
  const { loading: authLoading, orgId: org, hasAccess, can, isAdmin } = useUserAccess([
    "teachers.manage",
    "teachers.view",
    "fees.manage",
    "settings.manage",
  ]);

  const canManage =
    isAdmin || can("teachers.manage") || can("settings.manage") || can("fees.manage");

  const [featureActive, setFeatureActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"monthly" | "employees">("monthly");
  const [salaryMonth, setSalaryMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));

  const [orgName, setOrgName] = useState("Educational Institution");
  const [settings, setSettings] = useState<any>({});
  const [logoUrl, setLogoUrl] = useState("");

  const [profiles, setProfiles] = useState<PayrollProfile[]>([]);
  const [slips, setSlips] = useState<PayrollSlip[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<any[]>([]);
  const [attRows, setAttRows] = useState<TeacherAttRow[]>([]);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState("");
  const [syncingRoster, setSyncingRoster] = useState(false);

  // Employee Salary Settings Modal
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<PayrollProfile | null>(null);
  const [profileForm, setProfileForm] = useState({
    employee_name: "",
    designation: "Teacher",
    phone: "",
    monthly_salary: "15000",
    paid_leaves_per_month: "2",
    weekly_off_days: [0] as number[],
    include_second_fourth_sat: false,
    upi_id: "",
    bank_details: "",
  });

  // Slip Editor / Pay Now Modal
  const [slipModal, setSlipModal] = useState<{
    profile: PayrollProfile;
    existingSlip: PayrollSlip | null;
  } | null>(null);
  const [slipForm, setSlipForm] = useState({
    holiday_days_count: "0",
    leave_days: "0",
    absent_days: "0",
    bonus_amount: "0",
    advance_deduction: "0",
    payment_mode: "bank_transfer",
    paid_on: new Date().toISOString().slice(0, 10),
    payment_reference: "",
    record_expense: true,
    note: "",
  });

  // Printable Salary Slip Preview
  const [printSlip, setPrintSlip] = useState<{
    slip: PayrollSlip;
    profile?: PayrollProfile;
  } | null>(null);

  const loadData = async () => {
    if (!org) return;
    const feat = await fetchInstitutionFeatures(supabase, org);
    if (feat && feat.payroll === false) {
      setFeatureActive(false);
      setLoading(false);
      return;
    }

    const totalDays = getDaysInMonth(salaryMonth);
    const monthStart = `${salaryMonth}-01`;
    const monthEnd = `${salaryMonth}-${String(totalDays).padStart(2, "0")}`;

    const [orgRes, setRes, profRes, slipRes, tRes, sRes, attRes] = await Promise.all([
      supabase.from("organizations").select("name").eq("id", org).single(),
      supabase
        .from("organization_settings")
        .select("address,phone,email,authorized_signatory,logo_url,primary_color,secondary_color")
        .eq("organization_id", org)
        .maybeSingle(),
      supabase
        .from("payroll_profiles")
        .select("*")
        .eq("organization_id", org)
        .eq("is_active", true)
        .order("employee_name"),
      supabase
        .from("payroll_slips")
        .select("*")
        .eq("organization_id", org)
        .eq("salary_month", salaryMonth)
        .order("employee_name"),
      supabase
        .from("teachers")
        .select("id,full_name,phone,email")
        .eq("organization_id", org)
        .order("full_name"),
      supabase
        .from("profiles")
        .select("id,full_name,role,login_id")
        .eq("organization_id", org)
        .eq("is_active", true),
      supabase
        .from("teacher_attendance")
        .select("teacher_id,attendance_date,status")
        .eq("organization_id", org)
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd),
    ]);

    if (orgRes.data?.name) setOrgName(orgRes.data.name);
    if (setRes.data) {
      setSettings(setRes.data);
      if (setRes.data.logo_url) {
        const signed = await resolveStorageUrl(supabase, setRes.data.logo_url);
        setLogoUrl(signed || "");
      }
    }

    setProfiles((profRes.data || []) as PayrollProfile[]);
    setSlips((slipRes.data || []) as PayrollSlip[]);
    setTeachers(tRes.data || []);
    setStaffProfiles(sRes.data || []);
    setAttRows((attRes.data || []) as TeacherAttRow[]);
    setLoading(false);
  };

  useEffect(() => {
    if (org && hasAccess) {
      loadData();
    }
  }, [org, hasAccess, salaryMonth]);

  const slipMap = useMemo(
    () => new Map(slips.map((s) => [s.payroll_profile_id, s])),
    [slips]
  );

  // Compute attendance metrics per profile for `salaryMonth`
  const getAutoAttendanceForProfile = (prof: PayrollProfile) => {
    const totalDays = getDaysInMonth(salaryMonth);
    const weeklyOffCount = countWeeklyOffsInMonth(
      salaryMonth,
      prof.weekly_off_days || [0],
      Boolean(prof.include_second_fourth_sat)
    );

    if (!prof.teacher_id) {
      return {
        totalDays,
        weeklyOffCount,
        hasAttendanceLog: false,
        presentDays: Math.max(0, totalDays - weeklyOffCount),
        leaveDays: 0,
        absentDays: 0,
      };
    }

    const myRows = attRows.filter((r) => r.teacher_id === prof.teacher_id);
    if (!myRows.length) {
      return {
        totalDays,
        weeklyOffCount,
        hasAttendanceLog: false,
        presentDays: Math.max(0, totalDays - weeklyOffCount),
        leaveDays: 0,
        absentDays: 0,
      };
    }

    let presentOrLate = 0;
    let leaveDays = 0;
    let absentDays = 0;

    for (const r of myRows) {
      // Weekly Off protection: never count absence/leave on a Weekly Off date!
      if (
        isWeeklyOffDate(
          r.attendance_date,
          prof.weekly_off_days || [0],
          Boolean(prof.include_second_fourth_sat)
        )
      ) {
        continue;
      }
      if (r.status === "present" || r.status === "late") presentOrLate++;
      else if (r.status === "leave") leaveDays++;
      else if (r.status === "absent") absentDays++;
    }

    return {
      totalDays,
      weeklyOffCount,
      hasAttendanceLog: true,
      presentDays: presentOrLate,
      leaveDays,
      absentDays,
    };
  };

  const syncTeachersAndStaff = async () => {
    if (!canManage || !org) return;
    setSyncingRoster(true);
    setError("");
    setSuccess("");

    try {
      const existingTeacherIds = new Set(profiles.map((p) => p.teacher_id).filter(Boolean));
      const existingProfileIds = new Set(profiles.map((p) => p.profile_id).filter(Boolean));

      const toInsert: any[] = [];

      for (const t of teachers) {
        if (!existingTeacherIds.has(t.id)) {
          toInsert.push({
            organization_id: org,
            teacher_id: t.id,
            employee_name: t.full_name,
            designation: "Teacher",
            phone: t.phone || null,
            monthly_salary: 18000,
            paid_leaves_per_month: 2,
            weekly_off_days: [0],
            include_second_fourth_sat: false,
            is_active: true,
          });
        }
      }

      for (const sp of staffProfiles) {
        const role = String(sp.role || "").toLowerCase();
        if (["owner", "super_admin", "platform_owner"].includes(role)) continue;
        // Skip if already matched by name to a teacher row or profile_id exists
        if (existingProfileIds.has(sp.id)) continue;
        const sameNameTeacher = teachers.some(
          (t) => t.full_name.trim().toLowerCase() === String(sp.full_name || "").trim().toLowerCase()
        );
        if (sameNameTeacher) continue;

        toInsert.push({
          organization_id: org,
          profile_id: sp.id,
          employee_name: sp.full_name || sp.login_id || "Staff Member",
          designation: sp.role ? String(sp.role).toUpperCase() : "Staff",
          monthly_salary: 14000,
          paid_leaves_per_month: 2,
          weekly_off_days: [0],
          include_second_fourth_sat: false,
          is_active: true,
        });
      }

      if (toInsert.length > 0) {
        const { error: insErr } = await supabase.from("payroll_profiles").insert(toInsert);
        if (insErr) throw insErr;
        setSuccess(`${toInsert.length} teacher/staff member(s) imported into Payroll!`);
        await loadData();
      } else {
        setSuccess("All teachers and staff members are already synced in Payroll.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to sync staff roster.");
    } finally {
      setSyncingRoster(false);
    }
  };

  const openProfileModal = (prof?: PayrollProfile) => {
    setError("");
    if (prof) {
      setEditingProfile(prof);
      setProfileForm({
        employee_name: prof.employee_name,
        designation: prof.designation || "Teacher",
        phone: prof.phone || "",
        monthly_salary: String(prof.monthly_salary || 0),
        paid_leaves_per_month: String(prof.paid_leaves_per_month ?? 2),
        weekly_off_days: prof.weekly_off_days?.length ? prof.weekly_off_days : [0],
        include_second_fourth_sat: Boolean(prof.include_second_fourth_sat),
        upi_id: prof.upi_id || "",
        bank_details: prof.bank_details || "",
      });
    } else {
      setEditingProfile(null);
      setProfileForm({
        employee_name: "",
        designation: "Support Staff",
        phone: "",
        monthly_salary: "12000",
        paid_leaves_per_month: "2",
        weekly_off_days: [0],
        include_second_fourth_sat: false,
        upi_id: "",
        bank_details: "",
      });
    }
    setProfileModalOpen(true);
  };

  const saveProfile = async () => {
    if (!canManage || !org) return;
    if (!profileForm.employee_name.trim()) {
      setError("Employee name is required.");
      return;
    }
    setBusyId("save-profile");
    setError("");
    try {
      const payload = {
        organization_id: org,
        employee_name: profileForm.employee_name.trim(),
        designation: profileForm.designation.trim() || "Staff",
        phone: profileForm.phone.trim() || null,
        monthly_salary: Math.max(0, Number(profileForm.monthly_salary || 0)),
        paid_leaves_per_month: Math.max(0, Number(profileForm.paid_leaves_per_month || 0)),
        weekly_off_days: profileForm.weekly_off_days,
        include_second_fourth_sat: profileForm.include_second_fourth_sat,
        upi_id: profileForm.upi_id.trim() || null,
        bank_details: profileForm.bank_details.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editingProfile) {
        const { error: uErr } = await supabase
          .from("payroll_profiles")
          .update(payload)
          .eq("id", editingProfile.id)
          .eq("organization_id", org);
        if (uErr) throw uErr;
        setSuccess(`Updated salary & leave rules for ${payload.employee_name}.`);
      } else {
        const { error: iErr } = await supabase.from("payroll_profiles").insert(payload);
        if (iErr) throw iErr;
        setSuccess(`Added ${payload.employee_name} to Payroll.`);
      }

      setProfileModalOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err.message || "Failed to save employee payroll profile.");
    } finally {
      setBusyId("");
    }
  };

  const openSlipCalculator = (prof: PayrollProfile) => {
    const existing = slipMap.get(prof.id) || null;
    const auto = getAutoAttendanceForProfile(prof);
    setSlipForm({
      holiday_days_count: existing ? String(existing.holiday_days_count) : "0",
      leave_days: existing ? String(existing.leave_days) : String(auto.leaveDays),
      absent_days: existing ? String(existing.absent_days) : String(auto.absentDays),
      bonus_amount: existing ? String(existing.bonus_amount) : "0",
      advance_deduction: existing ? String(existing.advance_deduction) : "0",
      payment_mode: existing?.payment_mode || "bank_transfer",
      paid_on: existing?.paid_on || new Date().toISOString().slice(0, 10),
      payment_reference: existing?.payment_reference || "",
      record_expense: existing?.expense_id ? false : true,
      note: existing?.note || "",
    });
    setSlipModal({ profile: prof, existingSlip: existing });
  };

  const submitPayrollSlip = async (markPaid: boolean) => {
    if (!slipModal || !org || !canManage) return;
    const { profile, existingSlip } = slipModal;
    setBusyId("save-slip");
    setError("");
    setSuccess("");

    try {
      const totalDays = getDaysInMonth(salaryMonth);
      const weeklyOffCount = countWeeklyOffsInMonth(
        salaryMonth,
        profile.weekly_off_days || [0],
        Boolean(profile.include_second_fourth_sat)
      );
      const holidayCount = Math.max(0, Number(slipForm.holiday_days_count || 0));
      const leaveDays = Math.max(0, Number(slipForm.leave_days || 0));
      const absentDays = Math.max(0, Number(slipForm.absent_days || 0));
      const bonusAmount = Math.max(0, Number(slipForm.bonus_amount || 0));
      const advanceDeduction = Math.max(0, Number(slipForm.advance_deduction || 0));

      const calc = computeSalaryBreakdown({
        baseSalary: Number(profile.monthly_salary || 0),
        totalDays,
        weeklyOffCount,
        holidayCount,
        leaveDays,
        absentDays,
        paidLeavesAllowed: Number(profile.paid_leaves_per_month || 0),
        bonusAmount,
        advanceDeduction,
      });

      const slipNo =
        existingSlip?.slip_no ||
        `PAY-${salaryMonth.replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

      let expenseId = existingSlip?.expense_id || null;

      if (markPaid && slipForm.record_expense && !expenseId && calc.netPayable > 0) {
        const expMode = ["cash", "upi", "bank_transfer", "cheque"].includes(slipForm.payment_mode)
          ? slipForm.payment_mode
          : "bank_transfer";

        const { data: expData, error: expErr } = await supabase
          .from("school_expenses")
          .insert({
            organization_id: org,
            title: `Salary - ${profile.employee_name} (${formatMonthLabel(salaryMonth)})`,
            category: "Staff Salary",
            amount: calc.netPayable,
            expense_date: slipForm.paid_on || new Date().toISOString().slice(0, 10),
            payment_mode: expMode,
            paid_to: profile.employee_name,
            voucher_no: slipNo,
            notes: `Auto-posted from Payroll (${calc.paidLeavesUsed} Paid Leaves, ${weeklyOffCount} Weekly Offs protected)`,
          })
          .select("id")
          .single();

        if (!expErr && expData?.id) {
          expenseId = expData.id;
        }
      }

      const payload = {
        organization_id: org,
        payroll_profile_id: profile.id,
        salary_month: salaryMonth,
        employee_name: profile.employee_name,
        designation: profile.designation,
        base_salary: Number(profile.monthly_salary || 0),
        total_days_in_month: totalDays,
        weekly_off_days_count: weeklyOffCount,
        holiday_days_count: holidayCount,
        present_days: calc.presentDays,
        leave_days: leaveDays,
        absent_days: absentDays,
        paid_leaves_allowed: Number(profile.paid_leaves_per_month || 0),
        paid_leaves_used: calc.paidLeavesUsed,
        unpaid_deductible_days: calc.unpaidDeductibleDays,
        per_day_rate: calc.perDayRate,
        deduction_amount: calc.deductionAmount,
        bonus_amount: bonusAmount,
        advance_deduction: advanceDeduction,
        net_payable: calc.netPayable,
        status: markPaid ? "paid" : existingSlip?.status || "draft",
        paid_on: markPaid ? slipForm.paid_on : existingSlip?.paid_on || null,
        payment_mode: slipForm.payment_mode,
        payment_reference: slipForm.payment_reference.trim() || null,
        expense_id: expenseId,
        slip_no: slipNo,
        note: slipForm.note.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { data: savedSlip, error: upErr } = await supabase
        .from("payroll_slips")
        .upsert(payload, { onConflict: "payroll_profile_id,salary_month" })
        .select("*")
        .single();

      if (upErr) throw upErr;

      setSuccess(
        markPaid
          ? `Paid ₹${calc.netPayable.toLocaleString("en-IN")} to ${profile.employee_name} (Slip ${slipNo})${
              expenseId ? " & logged in School Expenses!" : "!"
            }`
          : `Saved draft payroll for ${profile.employee_name}.`
      );
      setSlipModal(null);
      await loadData();
      if (markPaid && savedSlip) {
        setPrintSlip({ slip: savedSlip as PayrollSlip, profile });
      }
    } catch (err: any) {
      setError(err.message || "Could not process payroll slip.");
    } finally {
      setBusyId("");
    }
  };

  // Monthly Summary KPIs
  const summaryStats = useMemo(() => {
    let totalGross = 0;
    let totalNet = 0;
    let totalPaid = 0;
    let paidCount = 0;

    for (const prof of profiles) {
      totalGross += Number(prof.monthly_salary || 0);
      const slip = slipMap.get(prof.id);
      if (slip) {
        totalNet += Number(slip.net_payable || 0);
        if (slip.status === "paid") {
          totalPaid += Number(slip.net_payable || 0);
          paidCount++;
        }
      } else {
        const auto = getAutoAttendanceForProfile(prof);
        const calc = computeSalaryBreakdown({
          baseSalary: Number(prof.monthly_salary || 0),
          totalDays: auto.totalDays,
          weeklyOffCount: auto.weeklyOffCount,
          holidayCount: 0,
          leaveDays: auto.leaveDays,
          absentDays: auto.absentDays,
          paidLeavesAllowed: Number(prof.paid_leaves_per_month || 0),
          bonusAmount: 0,
          advanceDeduction: 0,
        });
        totalNet += calc.netPayable;
      }
    }
    return { totalGross, totalNet, totalPaid, paidCount };
  }, [profiles, slipMap, attRows, salaryMonth]);

  if (authLoading || loading) {
    return (
      <main className="mx-auto max-w-7xl p-8 text-center text-sm text-slate-500">
        Loading Staff Payroll &amp; Leave Engine...
      </main>
    );
  }

  if (!hasAccess) {
    return <AccessDenied moduleName="Teacher & Staff Payroll" />;
  }

  if (!featureActive) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <FeatureGate featureKey="payroll" />
      </div>
    );
  }

  const modalBreakdown = slipModal
    ? computeSalaryBreakdown({
        baseSalary: Number(slipModal.profile.monthly_salary || 0),
        totalDays: getDaysInMonth(salaryMonth),
        weeklyOffCount: countWeeklyOffsInMonth(
          salaryMonth,
          slipModal.profile.weekly_off_days || [0],
          Boolean(slipModal.profile.include_second_fourth_sat)
        ),
        holidayCount: Math.max(0, Number(slipForm.holiday_days_count || 0)),
        leaveDays: Math.max(0, Number(slipForm.leave_days || 0)),
        absentDays: Math.max(0, Number(slipForm.absent_days || 0)),
        paidLeavesAllowed: Number(slipModal.profile.paid_leaves_per_month || 0),
        bonusAmount: Math.max(0, Number(slipForm.bonus_amount || 0)),
        advanceDeduction: Math.max(0, Number(slipForm.advance_deduction || 0)),
      })
    : null;

  return (
    <main className="mx-auto max-w-7xl p-5 sm:p-8 print:p-0">
      <div className="print:hidden">
        <button
          onClick={() => window.history.back()}
          className="mb-5 inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
          Back
        </button>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm text-slate-500">Finance &amp; HR</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">
              Teacher &amp; Staff Payroll
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Protected <strong>Weekly Offs</strong> &amp; configurable <strong>Paid Leaves</strong> (zero salary deduction for weekly offs &amp; approved paid leaves).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={salaryMonth}
              onChange={(e) => setSalaryMonth(e.target.value)}
              className="rounded-xl border bg-white px-3.5 py-2.5 text-sm font-semibold shadow-sm"
            />
            {canManage && (
              <>
                <button
                  type="button"
                  disabled={syncingRoster}
                  onClick={syncTeachersAndStaff}
                  className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 py-2.5 text-sm font-semibold text-purple-800 hover:bg-purple-100 disabled:opacity-50"
                >
                  <Sparkles size={16} />
                  {syncingRoster ? "Syncing..." : "Sync Teachers & Staff"}
                </button>
                <button
                  type="button"
                  onClick={() => openProfileModal()}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
                >
                  <Plus size={16} />
                  Add Staff / Support Employee
                </button>
              </>
            )}
          </div>
        </div>

        {/* Highlight Banner for Paid Leave & Weekly Off Policy */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={18} className="text-emerald-700 shrink-0" />
            <span>
              <strong>Payroll Fairness Protection Active:</strong> Weekly Off days (Sunday / custom days) and allowed Monthly Paid Leaves are{" "}
              <strong className="underline">100% Paid (₹0 Deducted)</strong>. Only unapproved absents or leaves exceeding quota are deducted.
            </span>
          </div>
          <Link href="/expenses" className="font-bold text-emerald-800 hover:underline">
            View Kharcha / Expenses →
          </Link>
        </div>

        {/* KPI Cards */}
        <div className="mt-5 grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Active Payroll Staff</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{profiles.length}</p>
            <p className="mt-1 text-xs text-slate-500">{formatMonthLabel(salaryMonth)}</p>
          </div>
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Monthly Gross Base</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              ₹{summaryStats.totalGross.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-slate-500">Contracted fixed salaries</p>
          </div>
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Estimated / Final Net</p>
            <p className="mt-2 text-2xl font-bold text-purple-700">
              ₹{summaryStats.totalNet.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-slate-500">After leave &amp; bonus rules</p>
          </div>
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase text-slate-400">Disbursed ({salaryMonth})</p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              ₹{summaryStats.totalPaid.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {summaryStats.paidCount} of {profiles.length} paid
            </p>
          </div>
        </div>

        {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {success && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
            <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={() => setTab("monthly")}
            className={
              tab === "monthly"
                ? "inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                : "inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            }
          >
            <CalendarDays size={16} />
            Monthly Payroll Sheet ({formatMonthLabel(salaryMonth)})
          </button>
          <button
            onClick={() => setTab("employees")}
            className={
              tab === "employees"
                ? "inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                : "inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            }
          >
            <Users size={16} />
            Salary, Paid Leave &amp; Weekly Off Rules ({profiles.length})
          </button>
        </div>

        {/* Tab 1: Monthly Payroll Register */}
        {tab === "monthly" ? (
          <div className="mt-4 overflow-x-auto rounded-2xl border bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3 text-right">Base Salary</th>
                  <th className="px-4 py-3 text-center">Weekly Off (Paid)</th>
                  <th className="px-4 py-3 text-center">Paid Leaves Used</th>
                  <th className="px-4 py-3 text-center">Unpaid Deductible</th>
                  <th className="px-4 py-3 text-right">Deduction / Bonus</th>
                  <th className="px-4 py-3 text-right">Net Payable</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((prof) => {
                  const slip = slipMap.get(prof.id);
                  const auto = getAutoAttendanceForProfile(prof);
                  const calc = slip
                    ? {
                        paidLeavesUsed: Number(slip.paid_leaves_used),
                        unpaidDeductibleDays: Number(slip.unpaid_deductible_days),
                        deductionAmount: Number(slip.deduction_amount),
                        netPayable: Number(slip.net_payable),
                      }
                    : computeSalaryBreakdown({
                        baseSalary: Number(prof.monthly_salary || 0),
                        totalDays: auto.totalDays,
                        weeklyOffCount: auto.weeklyOffCount,
                        holidayCount: 0,
                        leaveDays: auto.leaveDays,
                        absentDays: auto.absentDays,
                        paidLeavesAllowed: Number(prof.paid_leaves_per_month || 0),
                        bonusAmount: 0,
                        advanceDeduction: 0,
                      });

                  const weeklyOffLabel = (prof.weekly_off_days || [0])
                    .map((d) => WEEKDAYS.find((w) => w.day === d)?.short)
                    .filter(Boolean)
                    .join("+");

                  return (
                    <tr key={prof.id} className="border-t hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{prof.employee_name}</div>
                        <div className="text-xs text-slate-500">
                          {prof.designation}
                          {auto.hasAttendanceLog && !slip && (
                            <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              Auto Attendance
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono">
                        ₹{Number(prof.monthly_salary || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                          {slip ? slip.weekly_off_days_count : auto.weeklyOffCount}d ({weeklyOffLabel || "Sun"})
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center text-xs">
                        <span className="font-bold text-slate-800">{calc.paidLeavesUsed}</span>
                        <span className="text-slate-400"> / {prof.paid_leaves_per_month} allowed</span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`font-semibold text-xs ${
                            calc.unpaidDeductibleDays > 0 ? "text-rose-700" : "text-slate-400"
                          }`}
                        >
                          {calc.unpaidDeductibleDays} day{calc.unpaidDeductibleDays === 1 ? "" : "s"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        {calc.deductionAmount > 0 ? (
                          <span className="text-rose-600 font-semibold">
                            -₹{calc.deductionAmount.toLocaleString("en-IN")}
                          </span>
                        ) : (
                          <span className="text-slate-400">₹0</span>
                        )}
                        {slip && Number(slip.bonus_amount) > 0 && (
                          <span className="block text-emerald-600 font-semibold">
                            +₹{Number(slip.bonus_amount).toLocaleString("en-IN")} bonus
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                        ₹{calc.netPayable.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {slip?.status === "paid" ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            PAID ({slip.paid_on})
                          </span>
                        ) : slip ? (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            DRAFT SAVED
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            PENDING
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {slip && (
                          <button
                            type="button"
                            onClick={() => setPrintSlip({ slip, profile: prof })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer size={13} /> Slip
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openSlipCalculator(prof)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                          >
                            <Banknote size={13} />
                            {slip?.status === "paid" ? "View / Edit" : "Calculate & Pay"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {profiles.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-sm text-slate-500">
                      No payroll staff profiles yet. Click{" "}
                      <strong>&quot;Sync Teachers &amp; Staff&quot;</strong> above to import your existing school team in 1 click!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Tab 2: Employee Settings */
          <div className="mt-4 overflow-x-auto rounded-2xl border bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Phone / UPI</th>
                  <th className="px-4 py-3 text-right">Monthly Salary</th>
                  <th className="px-4 py-3 text-center">Paid Leave Quota / Mo</th>
                  <th className="px-4 py-3">Protected Weekly Offs (No Deduction)</th>
                  {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {profiles.map((prof) => {
                  const offLabels = (prof.weekly_off_days || [0])
                    .map((d) => WEEKDAYS.find((w) => w.day === d)?.full)
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <tr key={prof.id} className="border-t hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{prof.employee_name}</div>
                        <div className="text-xs text-slate-500">{prof.designation}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <div>{prof.phone || "—"}</div>
                        {prof.upi_id && <div className="font-mono text-purple-700">{prof.upi_id}</div>}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900">
                        ₹{Number(prof.monthly_salary || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-800">
                          {prof.paid_leaves_per_month} Paid Leave{prof.paid_leaves_per_month === 1 ? "" : "s"} / mo
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <span className="font-semibold text-emerald-700">{offLabels || "Sunday"}</span>
                        {prof.include_second_fourth_sat && (
                          <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                            + 2nd &amp; 4th Sat
                          </span>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => openProfileModal(prof)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm(`Deactivate ${prof.employee_name} from payroll?`)) return;
                              await supabase
                                .from("payroll_profiles")
                                .update({ is_active: false })
                                .eq("id", prof.id)
                                .eq("organization_id", org);
                              await loadData();
                            }}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Edit / Add Employee Payroll Profile */}
      {profileModalOpen && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="max-h-[92vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">
                {editingProfile ? "Edit Salary & Leave Rules" : "Add Payroll Employee"}
              </h2>
              <button onClick={() => setProfileModalOpen(false)}>
                <X />
              </button>
            </div>

            <div className="mt-5 space-y-3.5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Employee Name</span>
                  <input
                    value={profileForm.employee_name}
                    onChange={(e) => setProfileForm({ ...profileForm, employee_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Designation</span>
                  <input
                    value={profileForm.designation}
                    onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
                    placeholder="Teacher, Clerk, Principal..."
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Monthly Base Salary (₹)</span>
                  <input
                    type="number"
                    min="0"
                    value={profileForm.monthly_salary}
                    onChange={(e) => setProfileForm({ ...profileForm, monthly_salary: e.target.value })}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">
                    Paid Leaves Allowed / Month
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    value={profileForm.paid_leaves_per_month}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, paid_leaves_per_month: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-mono"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <span className="block text-xs font-bold text-emerald-950">
                  Weekly Off Days (Paid Holidays — Zero Salary Deduction)
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((w) => {
                    const checked = profileForm.weekly_off_days.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        onClick={() => {
                          const exists = profileForm.weekly_off_days.includes(w.day);
                          const next = exists
                            ? profileForm.weekly_off_days.filter((x) => x !== w.day)
                            : [...profileForm.weekly_off_days, w.day];
                          setProfileForm({ ...profileForm, weekly_off_days: next });
                        }}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border transition ${
                          checked
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
                <label className="mt-2.5 flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.include_second_fourth_sat}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, include_second_fourth_sat: e.target.checked })
                    }
                  />
                  <span>Also treat 2nd &amp; 4th Saturday as Paid Weekly Off</span>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Phone</span>
                  <input
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Employee UPI ID (Optional)</span>
                  <input
                    value={profileForm.upi_id}
                    onChange={(e) => setProfileForm({ ...profileForm, upi_id: e.target.value })}
                    placeholder="name@upi"
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Bank Account Details (Optional)</span>
                <input
                  value={profileForm.bank_details}
                  onChange={(e) => setProfileForm({ ...profileForm, bank_details: e.target.value })}
                  placeholder="Account No, IFSC, Bank Name"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
            </div>

            <button
              disabled={busyId === "save-profile"}
              onClick={saveProfile}
              className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busyId === "save-profile" ? "Saving..." : "Save Salary & Leave Configuration"}
            </button>
          </div>
        </div>
      )}

      {/* Modal: Calculate & Disburse Salary Slip */}
      {slipModal && modalBreakdown && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {slipModal.profile.employee_name} — {formatMonthLabel(salaryMonth)}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Base Salary: ₹{Number(slipModal.profile.monthly_salary).toLocaleString("en-IN")} &bull;{" "}
                  Paid Leave Quota: {slipModal.profile.paid_leaves_per_month}/month &bull; Weekly Offs:{" "}
                  {countWeeklyOffsInMonth(
                    salaryMonth,
                    slipModal.profile.weekly_off_days || [0],
                    Boolean(slipModal.profile.include_second_fourth_sat)
                  )}{" "}
                  days (100% Paid)
                </p>
              </div>
              <button onClick={() => setSlipModal(null)}>
                <X />
              </button>
            </div>

            {/* Live Attendance & Deduction Preview */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-center">
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Weekly Off (Paid)</span>
                <b className="text-base text-emerald-700">
                  {countWeeklyOffsInMonth(
                    salaryMonth,
                    slipModal.profile.weekly_off_days || [0],
                    Boolean(slipModal.profile.include_second_fourth_sat)
                  )}d
                </b>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Paid Leaves Used</span>
                <b className="text-base text-purple-700">
                  {modalBreakdown.paidLeavesUsed} / {slipModal.profile.paid_leaves_per_month}d
                </b>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Unpaid Deductible</span>
                <b className="text-base text-rose-700">{modalBreakdown.unpaidDeductibleDays}d</b>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-slate-500">Net Payable</span>
                <b className="text-lg text-slate-900 font-mono">
                  ₹{modalBreakdown.netPayable.toLocaleString("en-IN")}
                </b>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3 text-sm">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Approved Leave Days Taken</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={slipForm.leave_days}
                  onChange={(e) => setSlipForm({ ...slipForm, leave_days: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
                <span className="text-[10px] text-emerald-700">
                  First {slipModal.profile.paid_leaves_per_month} leave(s) are Paid (₹0 cut)
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Unapproved Absent Days</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={slipForm.absent_days}
                  onChange={(e) => setSlipForm({ ...slipForm, absent_days: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
                <span className="text-[10px] text-slate-400">Excludes Weekly Off dates</span>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Festival Holidays (Paid)</span>
                <input
                  type="number"
                  min="0"
                  value={slipForm.holiday_days_count}
                  onChange={(e) => setSlipForm({ ...slipForm, holiday_days_count: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
                <span className="text-[10px] text-slate-400">Zero salary deduction</span>
              </label>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Bonus / Extra Class Allowance (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={slipForm.bonus_amount}
                  onChange={(e) => setSlipForm({ ...slipForm, bonus_amount: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Advance Recovery / Deduction (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={slipForm.advance_deduction}
                  onChange={(e) => setSlipForm({ ...slipForm, advance_deduction: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-mono"
                />
              </label>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Payment Mode</span>
                <select
                  value={slipForm.payment_mode}
                  onChange={(e) => setSlipForm({ ...slipForm, payment_mode: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                >
                  <option value="bank_transfer">Bank Transfer / NEFT</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Payment Date</span>
                <input
                  type="date"
                  value={slipForm.paid_on}
                  onChange={(e) => setSlipForm({ ...slipForm, paid_on: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">UTR / Ref / Cheque No</span>
                <input
                  value={slipForm.payment_reference}
                  onChange={(e) => setSlipForm({ ...slipForm, payment_reference: e.target.value })}
                  placeholder="Optional reference"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
            </div>

            {!slipModal.existingSlip?.expense_id && (
              <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={slipForm.record_expense}
                  onChange={(e) => setSlipForm({ ...slipForm, record_expense: e.target.checked })}
                />
                <span>
                  When marked Paid, automatically add voucher in <strong>School Expenses (Kharcha Tracker)</strong>
                </span>
              </label>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busyId === "save-slip"}
                onClick={() => submitPayrollSlip(false)}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={busyId === "save-slip"}
                onClick={() => submitPayrollSlip(true)}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                {busyId === "save-slip"
                  ? "Processing..."
                  : `Mark Paid (₹${modalBreakdown.netPayable.toLocaleString("en-IN")}) & Slip`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Salary Slip Modal */}
      {printSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[94vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 sm:p-8 shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
            <div className="mb-4 flex items-center justify-between print:hidden">
              <button
                onClick={() => setPrintSlip(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X size={14} /> Close
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-4 py-2 text-xs font-bold text-white hover:bg-purple-800"
              >
                <Printer size={14} /> Print / Save PDF Salary Slip
              </button>
            </div>

            <div className="border-2 border-slate-800 rounded-xl p-6">
              <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  {logoUrl && (
                    <img
                      src={logoUrl}
                      alt={orgName}
                      className="h-14 w-14 rounded-lg border object-contain p-1"
                    />
                  )}
                  <div>
                    <h2 className="text-xl font-black uppercase text-slate-900">{orgName}</h2>
                    {settings?.address && (
                      <p className="text-xs text-slate-500">{settings.address.replace(/\n/g, ", ")}</p>
                    )}
                    <p className="text-xs text-slate-500">
                      {[settings?.phone, settings?.email].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="rounded bg-slate-900 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                    Salary Slip
                  </span>
                  <p className="mt-1.5 font-mono text-xs font-bold text-slate-800">
                    {printSlip.slip.slip_no || "PAY-SLIP"}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">
                    {formatMonthLabel(printSlip.slip.salary_month)}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs border">
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Employee Name</span>
                  <b className="text-sm text-slate-900">{printSlip.slip.employee_name}</b>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Designation</span>
                  <b className="text-slate-800">{printSlip.slip.designation || "Staff"}</b>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Payment Status &amp; Mode</span>
                  <b className="text-slate-800 capitalize">
                    {printSlip.slip.status} ({(printSlip.slip.payment_mode || "bank_transfer").replace(/_/g, " ")})
                  </b>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Paid On / Reference</span>
                  <b className="font-mono text-slate-800">
                    {printSlip.slip.paid_on || "Draft"}
                    {printSlip.slip.payment_reference ? ` · ${printSlip.slip.payment_reference}` : ""}
                  </b>
                </div>
              </div>

              {/* Attendance & Weekly Off / Paid Leave Breakdown */}
              <div className="mt-4 grid grid-cols-5 gap-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-center text-xs">
                <div>
                  <span className="block text-[10px] text-slate-500">Month Days</span>
                  <b>{printSlip.slip.total_days_in_month}</b>
                </div>
                <div>
                  <span className="block text-[10px] text-emerald-700 font-semibold">Weekly Off (Paid)</span>
                  <b className="text-emerald-800">{printSlip.slip.weekly_off_days_count}</b>
                </div>
                <div>
                  <span className="block text-[10px] text-emerald-700 font-semibold">Holidays (Paid)</span>
                  <b className="text-emerald-800">{printSlip.slip.holiday_days_count}</b>
                </div>
                <div>
                  <span className="block text-[10px] text-purple-700 font-semibold">Paid Leaves Used</span>
                  <b className="text-purple-800">
                    {printSlip.slip.paid_leaves_used}/{printSlip.slip.paid_leaves_allowed}
                  </b>
                </div>
                <div>
                  <span className="block text-[10px] text-rose-700 font-semibold">Unpaid Days</span>
                  <b className="text-rose-800">{printSlip.slip.unpaid_deductible_days}</b>
                </div>
              </div>

              <table className="mt-4 w-full border-collapse text-sm border">
                <thead className="bg-slate-800 text-white text-xs uppercase">
                  <tr>
                    <th className="p-2.5 text-left">Earnings / Deductions Description</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t">
                    <td className="p-2.5 font-medium">
                      Basic Monthly Salary (Includes {printSlip.slip.weekly_off_days_count} Paid Weekly Offs &amp;{" "}
                      {printSlip.slip.paid_leaves_used} Paid Leaves)
                    </td>
                    <td className="p-2.5 text-right font-mono font-semibold text-slate-900">
                      ₹{Number(printSlip.slip.base_salary).toLocaleString("en-IN")}
                    </td>
                  </tr>
                  {Number(printSlip.slip.bonus_amount) > 0 && (
                    <tr className="border-t">
                      <td className="p-2.5 text-emerald-700 font-medium">Bonus / Allowance</td>
                      <td className="p-2.5 text-right font-mono text-emerald-700 font-semibold">
                        +₹{Number(printSlip.slip.bonus_amount).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t">
                    <td className="p-2.5 text-slate-600">
                      Unpaid Leave / Absent Deduction ({printSlip.slip.unpaid_deductible_days} days @ ₹
                      {Number(printSlip.slip.per_day_rate).toLocaleString("en-IN")}/day)
                    </td>
                    <td className="p-2.5 text-right font-mono text-rose-700 font-semibold">
                      -₹{Number(printSlip.slip.deduction_amount).toLocaleString("en-IN")}
                    </td>
                  </tr>
                  {Number(printSlip.slip.advance_deduction) > 0 && (
                    <tr className="border-t">
                      <td className="p-2.5 text-slate-600">Advance Recovery / Deduction</td>
                      <td className="p-2.5 text-right font-mono text-rose-700 font-semibold">
                        -₹{Number(printSlip.slip.advance_deduction).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  )}
                  <tr className="border-t-2 border-slate-800 bg-slate-50 text-base font-black">
                    <td className="p-3">Net Salary Payable</td>
                    <td className="p-3 text-right font-mono text-purple-800">
                      ₹{Number(printSlip.slip.net_payable).toLocaleString("en-IN")}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-8 flex items-end justify-between text-xs pt-4">
                <div className="border-t border-slate-400 px-4 pt-1 font-semibold text-slate-600">
                  Employee Signature
                </div>
                <div className="border-t border-slate-800 px-4 pt-1 font-bold text-slate-900">
                  {settings?.authorized_signatory || "Principal / Authorized Signatory"}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
