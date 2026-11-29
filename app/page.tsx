"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Download,
  GraduationCap,
  HelpCircle,
  Layers,
  Lock,
  MessageCircle,
  Phone,
  Printer,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Star,
  TrendingUp,
  Users,
  WalletCards,
  Zap,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import InstallButton from "@/components/pwa/InstallButton";

export default function Home() {
  // Interactive Calculator State
  const [studentCount, setStudentCount] = useState(250);
  const [selectedPlanType, setSelectedPlanType] = useState<"standard" | "pro">("pro");

  // Dynamic Platform Settings (WhatsApp, Email, Phone, Announcement, Brand)
  const [platformSettings, setPlatformSettings] = useState({
    whatsapp_number: "917903178550",
    contact_phone: "+91 79031 78550",
    contact_email: "edutechlab@gmail.com",
    brand_name: "EduTechLab",
    brand_tagline: "School Management System for Bharat",
    company_address: "India",
    announcement_text: "Version 2.0 release: Zero-delay mobile attendance and instant UPI fee receipts.",
    announcement_active: true,
    standard_rate: 5,
    pro_rate: 7,
  });

  // Interactive Live Feature Mockup Tab
  const [activeTab, setActiveTab] = useState<"attendance" | "fees" | "exams" | "parents" | "app">("attendance");

  // Institute Type Switcher
  const [activeType, setActiveType] = useState<"schools" | "coaching" | "madrasas" | "colleges">("schools");

  // FAQ Accordion State
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Auto-Redirect for Logged-In Users, Standalone PWA & Load Dynamic Platform Settings
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref") || params.get("agent") || params.get("code");
      if (ref && ref.trim()) {
        localStorage.setItem("edutechlab_referral_code", ref.trim().toUpperCase());
      }
    } catch {}
    (async () => {
      try {
        const supabase = createClient();

        // 1. Fetch live platform settings (WhatsApp, Email, Announcement, Rates)
        const { data: pSettings } = await supabase
          .from("platform_settings")
          .select("*")
          .eq("id", "global")
          .maybeSingle();

        if (pSettings) {
          setPlatformSettings((prev) => ({
            ...prev,
            whatsapp_number: pSettings.whatsapp_number || prev.whatsapp_number,
            contact_phone: pSettings.contact_phone || prev.contact_phone,
            contact_email: pSettings.contact_email || prev.contact_email,
            brand_name: pSettings.brand_name || prev.brand_name,
            brand_tagline: pSettings.brand_tagline || prev.brand_tagline,
            company_address: pSettings.company_address || prev.company_address,
            announcement_text: pSettings.announcement_text || prev.announcement_text,
            announcement_active: pSettings.announcement_active !== false,
            standard_rate: Number(pSettings.standard_rate || 5),
            pro_rate: Number(pSettings.pro_rate || 7),
          }));
        }

        // 2. Check Auth User
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const isKnownSuperEmail =
            !!user.email &&
            ([
              "edutechlab@gmail.com",
              "edutechlabb@gmail.com",
              "rehanedutechlab@gmail.com",
              "admin@edutechlab.com",
            ].includes(user.email.toLowerCase()) ||
              user.email.toLowerCase().includes("edutechlab"));

          const [{ data: isSuper }, { data: adminRecord }] = await Promise.all([
            supabase.rpc("is_platform_admin"),
            supabase
              .from("platform_admins")
              .select("role")
              .eq("user_id", user.id)
              .maybeSingle(),
          ]);

          if (isSuper === true || !!adminRecord || isKnownSuperEmail) {
            localStorage.setItem("edutechlab_master_gate_unlocked", "true");
            sessionStorage.setItem("edutechlab_master_gate_unlocked", "true");
            document.cookie =
              "edutechlab_master_gate_unlocked=true; path=/; max-age=31536000; SameSite=Lax";
            window.location.replace("/super-admin");
            return;
          }

          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .maybeSingle();

          const role = String(profile?.role || "").trim().toLowerCase();
          window.location.replace(
            role === "owner" || role === "admin"
              ? "/dashboard"
              : "/staff-dashboard"
          );
          return;
        }

        // Standalone PWA mobile app auto-redirect to login
        const isStandalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as any).standalone === true ||
          document.referrer.includes("android-app://");

        if (isStandalone) {
          window.location.replace("/login");
        }
      } catch {
        // Fallback: stay on landing
      }
    })();
  }, []);

  // Pricing Calculation based on Transparent Model: Standard vs Pro
  const ratePerStudent =
    selectedPlanType === "standard"
      ? platformSettings.standard_rate
      : platformSettings.pro_rate;
  const maxCapMonthly = selectedPlanType === "standard" ? 1699 : 2199;
  const uncappedCost = studentCount * ratePerStudent;
  const isCapApplied = uncappedCost > maxCapMonthly;
  const calculatedCost = Math.min(uncappedCost, maxCapMonthly);
  const monthlySavingsFromCap = Math.max(0, uncappedCost - calculatedCost);

  const legacySoftwareCost = Math.max(3500, Math.round(studentCount * 35));
  const estimatedSavings = Math.max(
    65,
    Math.round(((legacySoftwareCost - calculatedCost) / legacySoftwareCost) * 100)
  );

  return (
    <main className="min-h-screen bg-white text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
      {/* 1. TOP ANNOUNCEMENT BAR */}
      {platformSettings.announcement_active && (
        <div className="relative z-30 border-b border-slate-200 bg-slate-50 px-4 py-2 text-center">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-xs text-slate-700 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 tracking-wide">
              UPDATE
            </span>
            <span>{platformSettings.announcement_text}</span>
            <Link
              href="/register"
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              <span>15-day free trial</span>
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}

      {/* 2. QUIET, CLEAN NAVBAR */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5 sm:px-8">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1 flex items-center justify-center">
              <img
                src="/icons/icon-192.png"
                alt="EduTechLab Logo"
                className="h-full w-full object-contain rounded-lg"
              />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">
                {platformSettings.brand_name}
              </span>
              <span className="hidden sm:inline-block rounded border border-slate-200 bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600">
                v2.0
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden items-center gap-7 text-xs font-medium text-slate-600 md:flex">
            <a href="#demo" className="hover:text-slate-900 transition-colors">
              Platform preview
            </a>
            <a href="#calculator" className="hover:text-slate-900 transition-colors">
              Pricing calculator
            </a>
            <a href="#institutes" className="hover:text-slate-900 transition-colors">
              Institutes
            </a>
            <a href="#faq" className="hover:text-slate-900 transition-colors">
              FAQ
            </a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-2.5">
            <InstallButton className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs" />
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              <span>Get started</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </header>

      {/* 3. HERO SECTION */}
      <section className="relative px-6 pt-16 pb-16 sm:px-8 sm:pt-20 lg:pt-24 border-b border-slate-100">
        <div className="mx-auto max-w-4xl text-center">
          {/* Trust Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs text-slate-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            <span>Serving 150+ schools, coaching centers & madrasas</span>
            <span className="text-slate-300">•</span>
            <span className="text-slate-600">Mobile ready</span>
          </div>

          {/* Headline */}
          <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl leading-[1.12]">
            School management software designed for speed and clarity
          </h1>

          {/* Subtitle */}
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base sm:leading-7">
            Admissions, 1-click mobile attendance, direct UPI fee receipts, and parent portal.
            Clean, reliable, and runs smoothly on any basic smartphone.
          </p>

          {/* Primary Action Row */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              <span>Start 15-day free trial</span>
              <ArrowRight size={15} />
            </Link>

            <a
              href="#calculator"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
            >
              <Sliders size={15} className="text-slate-500" />
              <span>Calculate monthly fee</span>
            </a>
          </div>

          {/* 4 Grounded Metric Cards */}
          <div className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 max-w-3xl mx-auto text-left">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">150+</div>
              <div className="text-xs font-semibold text-slate-800 mt-0.5">Institutes</div>
              <div className="text-[11px] text-slate-500">Schools & madrasas</div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">2 min</div>
              <div className="text-xs font-semibold text-slate-800 mt-0.5">Setup time</div>
              <div className="text-[11px] text-slate-500">Zero training required</div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">₹5 - ₹7</div>
              <div className="text-xs font-semibold text-slate-800 mt-0.5">Per student / month</div>
              <div className="text-[11px] text-slate-500">Standard & pro tiers</div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">100%</div>
              <div className="text-xs font-semibold text-slate-800 mt-0.5">Cloud safe</div>
              <div className="text-[11px] text-slate-500">Daily auto backup</div>
            </div>
          </div>
        </div>

        {/* 4. INTERACTIVE LIVE PLATFORM DEMO (THE CRAFT MOMENT) */}
        <div id="demo" className="mx-auto mt-14 max-w-4xl">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {/* Window Chrome Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 overflow-x-auto gap-3">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="ml-2 text-xs font-medium text-slate-500 hidden sm:inline">
                  Interactive simulation
                </span>
              </div>

              {/* Simulation Feature Tabs */}
              <div className="flex items-center gap-1 shrink-0">
                {[
                  { id: "attendance", label: "Mobile Haziri", icon: ClipboardCheck },
                  { id: "fees", label: "Fee Receipts", icon: WalletCards },
                  { id: "exams", label: "Marksheets", icon: Award },
                  { id: "parents", label: "Parent Portal", icon: MessageCircle },
                  { id: "app", label: "Mobile App", icon: Smartphone },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                      }`}
                    >
                      <Icon size={13} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Simulation Canvas */}
            <div className="p-5 sm:p-6 min-h-[340px] bg-slate-50/30">
              {/* TAB 1: ATTENDANCE */}
              {activeTab === "attendance" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Daily attendance sheet</div>
                      <h3 className="text-base font-bold text-slate-900">
                        Class 10-A: 44 Present, 2 Absent
                      </h3>
                    </div>
                    <div className="flex gap-2 text-xs font-mono">
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 font-semibold">
                        95.6% attendance
                      </span>
                      <span className="rounded border border-slate-200 bg-white px-2.5 py-1 text-slate-600">
                        08:35 AM
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {[
                      { name: "Aarav Sharma", roll: "Roll 01", status: "Present", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
                      { name: "Zoya Siddiqui", roll: "Roll 02", status: "Present", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
                      { name: "Rahul Verma", roll: "Roll 03", status: "Absent", badge: "bg-rose-50 text-rose-800 border-rose-200" },
                    ].map((st, i) => (
                      <div key={i} className="rounded-xl border border-slate-200/90 bg-white p-3.5 flex items-center justify-between shadow-xs">
                        <div>
                          <p className="font-semibold text-xs text-slate-900">{st.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{st.roll}</p>
                        </div>
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${st.badge}`}>
                          {st.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between text-xs text-slate-700 shadow-xs">
                    <span className="flex items-center gap-2">
                      <Send size={14} className="text-indigo-600 shrink-0" />
                      <span><strong>Automated parent alert:</strong> WhatsApp notification dispatched for absent students immediately.</span>
                    </span>
                    <span className="text-[11px] font-mono text-emerald-700 font-semibold shrink-0 hidden sm:inline">Delivered</span>
                  </div>
                </div>
              )}

              {/* TAB 2: FEES */}
              {activeTab === "fees" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Digital fee counter</div>
                      <h3 className="text-base font-bold text-slate-900">
                        Instant UPI payment & PDF receipt generation
                      </h3>
                    </div>
                    <span className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-mono font-semibold text-indigo-900">
                      ₹3,42,000 collected
                    </span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">Received this month</p>
                      <p className="text-xl font-bold text-slate-900 font-mono mt-0.5">₹3,42,000</p>
                      <p className="text-[11px] text-emerald-700 font-medium mt-1">18% faster than registers</p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">Pending dues</p>
                      <p className="text-xl font-bold text-rose-700 font-mono mt-0.5">₹38,000</p>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">14 students remaining</p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">Direct UPI account</p>
                      <p className="text-sm font-semibold text-slate-900 font-mono mt-1">school@upi</p>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">Transferred directly to school</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between text-xs text-slate-700 shadow-xs">
                    <span className="flex items-center gap-2">
                      <Printer size={14} className="text-indigo-600 shrink-0" />
                      <span><strong>Thermal & A4 slips:</strong> Parents receive digital PDF receipts on WhatsApp upon fee confirmation.</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-600 shrink-0">Official receipt</span>
                  </div>
                </div>
              )}

              {/* TAB 3: EXAMS */}
              {activeTab === "exams" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Examination engine</div>
                      <h3 className="text-base font-bold text-slate-900">
                        Automatic marksheet, rank & grade tabulation
                      </h3>
                    </div>
                    <span className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono text-slate-700">
                      CBSE / State format
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-900 border-b border-slate-100 pb-1.5">
                        <span>Zaid Khan (Roll 01)</span>
                        <span className="text-emerald-700 font-mono">94.2% • Grade A+ (Rank 1)</span>
                      </div>
                      <div className="text-xs text-slate-600 space-y-1 font-mono text-[11px]">
                        <div className="flex justify-between"><span>Mathematics</span><span className="text-slate-900 font-semibold">98 / 100</span></div>
                        <div className="flex justify-between"><span>Science</span><span className="text-slate-900 font-semibold">95 / 100</span></div>
                        <div className="flex justify-between"><span>English</span><span className="text-slate-900 font-semibold">89 / 100</span></div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs space-y-2">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-900 border-b border-slate-100 pb-1.5">
                        <span>Ananya Gupta (Roll 02)</span>
                        <span className="text-emerald-700 font-mono">91.0% • Grade A (Rank 2)</span>
                      </div>
                      <div className="text-xs text-slate-600 space-y-1 font-mono text-[11px]">
                        <div className="flex justify-between"><span>Mathematics</span><span className="text-slate-900 font-semibold">92 / 100</span></div>
                        <div className="flex justify-between"><span>Science</span><span className="text-slate-900 font-semibold">91 / 100</span></div>
                        <div className="flex justify-between"><span>English</span><span className="text-slate-900 font-semibold">90 / 100</span></div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700 shadow-xs">
                    Teachers enter numbers; the engine handles percentages, division, ranks, and QR-verified print templates.
                  </div>
                </div>
              )}

              {/* TAB 4: PARENTS */}
              {activeTab === "parents" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Guardian access</div>
                      <h3 className="text-base font-bold text-slate-900">
                        Zero-password student records portal
                      </h3>
                    </div>
                    <Link
                      href="/parent-portal"
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
                    >
                      Open portal →
                    </Link>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">Attendance</p>
                      <p className="text-base font-bold text-slate-900 font-mono mt-0.5">96% overall</p>
                      <p className="text-[11px] text-emerald-700 font-medium mt-1">Consistent attendance</p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">Fee status</p>
                      <p className="text-base font-bold text-emerald-700 font-mono mt-0.5">Paid up to date</p>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">Receipt available to print</p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <p className="text-[11px] text-slate-500 font-medium">School notice</p>
                      <p className="text-xs font-semibold text-slate-900 mt-1">Winter vacation notice</p>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">From 24th December</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700 shadow-xs">
                    Parents enter their child's admission number to check attendance, fee slips, and report cards without complex logins.
                  </div>
                </div>
              )}

              {/* TAB 5: MOBILE PWA */}
              {activeTab === "app" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Progressive Web Application</div>
                      <h3 className="text-base font-bold text-slate-900">
                        1-click home screen installation on Android and iOS
                      </h3>
                    </div>
                    <InstallButton className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs" />
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <Smartphone size={16} className="text-indigo-600 mb-2" />
                      <h4 className="font-semibold text-xs text-slate-900">Zero App Store friction</h4>
                      <p className="text-[11px] text-slate-600 mt-1 leading-normal">
                        Teachers and staff do not need to download heavy files from app stores.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <Zap size={16} className="text-indigo-600 mb-2" />
                      <h4 className="font-semibold text-xs text-slate-900">Persistent authentication</h4>
                      <p className="text-[11px] text-slate-600 mt-1 leading-normal">
                        Remains securely logged in on teacher devices like a native mobile app.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                      <ShieldCheck size={16} className="text-indigo-600 mb-2" />
                      <h4 className="font-semibold text-xs text-slate-900">Cloud synchronization</h4>
                      <p className="text-[11px] text-slate-600 mt-1 leading-normal">
                        All student records sync securely with cloud servers in real time.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. PRICING CALCULATOR SECTION */}
      <section id="calculator" className="px-6 py-20 sm:px-8 bg-slate-50/50 border-b border-slate-200">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <span className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
              Transparent per-student pricing
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              Two simple plans tailored to your institution
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs sm:text-sm text-slate-600">
              Pay only for active enrolled students. No long-term lock-in contracts or surprise maintenance charges.
            </p>
          </div>

          {/* TWO SIDE-BY-SIDE PLAN CARDS */}
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {/* Standard Plan */}
            <div
              onClick={() => setSelectedPlanType("standard")}
              className={`cursor-pointer rounded-2xl border p-6 transition-all bg-white flex flex-col justify-between ${
                selectedPlanType === "standard"
                  ? "border-slate-900 shadow-md ring-1 ring-slate-900"
                  : "border-slate-200 hover:border-slate-300 shadow-xs"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                    Standard plan
                  </span>
                  <span className="text-xs text-slate-500 font-medium">Core operations</span>
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl font-bold text-slate-900 font-mono tabular-nums">₹5</span>
                  <span className="text-xs text-slate-500 font-medium">/ student / month</span>
                </div>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 border border-slate-200 font-mono">
                  <span>Cap ceiling: ₹1,699/mo (₹19,999/yr)</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Ideal for budget-conscious schools and coaching batches needing essential daily management.
                </p>

                <div className="mt-5 space-y-2.5 pt-5 border-t border-slate-100 text-xs text-slate-700">
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>Student and parent directory with photo records</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>Real-time attendance register with instant cloud auto-save</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>Fee collection with A4 and thermal receipt printing</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>1-click WhatsApp alerts for absent students and circulars</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>Daily homework and timetable planner</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-slate-900 shrink-0 mt-0.5" />
                    <span>Mobile PWA app for teachers and office staff</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlanType("standard");
                  }}
                  className={`w-full rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    selectedPlanType === "standard"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {selectedPlanType === "standard" ? "Selected (₹5 / student)" : "Select Standard Plan"}
                </button>
              </div>
            </div>

            {/* Pro Plan */}
            <div
              onClick={() => setSelectedPlanType("pro")}
              className={`cursor-pointer rounded-2xl border p-6 transition-all bg-white flex flex-col justify-between ${
                selectedPlanType === "pro"
                  ? "border-indigo-600 shadow-md ring-1 ring-indigo-600"
                  : "border-slate-200 hover:border-slate-300 shadow-xs"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-900">
                    Pro plan
                  </span>
                  <span className="text-xs text-indigo-600 font-medium">Recommended</span>
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl font-bold text-slate-900 font-mono tabular-nums">₹7</span>
                  <span className="text-xs text-slate-500 font-medium">/ student / month</span>
                </div>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 border border-slate-200 font-mono">
                  <span>Cap ceiling: ₹2,199/mo (₹24,999/yr)</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Comprehensive smart campus suite including PVC ID cards, luxury marksheets, and gate kiosk.
                </p>

                <div className="mt-5 space-y-2.5 pt-5 border-t border-slate-100 text-xs text-slate-700">
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span><strong>All Standard plan features</strong> included</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>Gate QR Scanner Kiosk with fee alert status</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>PVC Student ID card generator (8-per-page A4 + barcode)</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>Luxury board marksheets with QR verification</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>Academic session reshuffle & fee carry-forward wizard</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>TC & Bonafide certificate generator</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                    <span>Granular staff roles for teachers, cashiers, and clerks</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlanType("pro");
                  }}
                  className={`w-full rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    selectedPlanType === "pro"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {selectedPlanType === "pro" ? "Selected (₹7 / student - Pro)" : "Select Pro Plan"}
                </button>
              </div>
            </div>
          </div>

          {/* DYNAMIC CALCULATOR BOX */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs text-slate-500 font-medium">Billing tier selected:</span>
                <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                  {selectedPlanType === "pro" ? "Pro Plan (₹7 / student)" : "Standard Plan (₹5 / student)"}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSelectedPlanType("standard")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    selectedPlanType === "standard"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Standard (₹5)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPlanType("pro")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    selectedPlanType === "pro"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Pro (₹7)
                </button>
              </div>
            </div>

            {/* Slider */}
            <div className="mt-6">
              <div className="flex justify-between items-center">
                <label className="text-xs sm:text-sm font-semibold text-slate-800">
                  Enrolled student count
                </label>
                <span className="rounded border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-bold text-slate-900 font-mono tabular-nums">
                  {studentCount} Students
                </span>
              </div>

              <input
                type="range"
                min="20"
                max="1500"
                step="10"
                value={studentCount}
                onChange={(e) => setStudentCount(Number(e.target.value))}
                className="mt-4 w-full h-2 rounded bg-slate-200 appearance-none cursor-pointer accent-indigo-600"
              />

              <div className="mt-2 flex justify-between text-[11px] font-mono text-slate-400">
                <span>50</span>
                <span>250</span>
                <span>600</span>
                <span>1,200+</span>
              </div>
            </div>

            {/* Output Cards */}
            <div className="mt-6 grid gap-3 sm:grid-cols-3 pt-5 border-t border-slate-100">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                  Monthly Total
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                  ₹{calculatedCost.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-slate-500"> /mo</span>
                </p>
                <div className="mt-1.5 text-[11px] text-slate-600 font-mono">
                  {isCapApplied ? (
                    <span className="text-emerald-700 font-semibold">
                      Max cap active (₹{(calculatedCost * 12).toLocaleString("en-IN")}/yr)
                    </span>
                  ) : (
                    <span>₹{(calculatedCost * 12).toLocaleString("en-IN")} / year</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                  Legacy ERP Average
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-semibold text-slate-400 line-through font-mono tabular-nums">
                  ₹{legacySoftwareCost.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-slate-400"> /mo</span>
                </p>
                <p className="mt-1.5 text-[11px] text-slate-400 font-medium">
                  Upfront contracts + server fees
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-center flex flex-col justify-center">
                <span className="text-[11px] font-medium text-emerald-800 uppercase tracking-wide">
                  Estimated Savings
                </span>
                <p className="mt-1 text-2xl sm:text-3xl font-bold text-emerald-800 font-mono tabular-nums">
                  {estimatedSavings}% lower
                </p>
                <p className="mt-1.5 text-[11px] text-emerald-700 font-medium">
                  {isCapApplied
                    ? `Max cap saves ₹${monthlySavingsFromCap.toLocaleString("en-IN")}/mo`
                    : `Approx. ₹${(ratePerStudent / 30).toFixed(2)} per student / day`}
                </p>
              </div>
            </div>

            {/* Max Cap Indicator */}
            {isCapApplied && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={16} className="text-emerald-700 shrink-0" />
                  <span>
                    <strong>Flat Ceiling Guarantee:</strong> Even with {studentCount} students, your monthly fee remains capped at ₹{calculatedCost.toLocaleString("en-IN")}.
                  </span>
                </div>
                <span className="font-mono font-semibold text-emerald-800 text-[11px] shrink-0">
                  Flat ₹{(calculatedCost * 12).toLocaleString("en-IN")}/year
                </span>
              </div>
            )}

            {/* Calculator Footer CTA */}
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t border-slate-100">
              <div className="text-xs text-slate-500 text-center sm:text-left">
                Start risk-free with up to {studentCount} students without payment details.
              </div>
              <Link
                href="/register"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
              >
                <span>Start trial for {studentCount} students</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          {/* ZERO HIDDEN COST GUARANTEE */}
          <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
            <div className="border-b border-slate-100 pb-4">
              <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                Transparent billing guarantee
              </span>
              <h3 className="mt-2 text-lg sm:text-xl font-bold text-slate-900">
                No hidden operational costs
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Unlike legacy software that adds setup and SMS charges, EduTechLab keeps pricing clear and predictable.
              </p>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                <MessageCircle size={18} className="text-slate-800 mb-2" />
                <h4 className="text-xs font-bold text-slate-900">Zero SMS gateway bills</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Direct WhatsApp web links allow unlimited attendance and fee alerts without SMS gateway fees.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                <Zap size={18} className="text-slate-800 mb-2" />
                <h4 className="text-xs font-bold text-slate-900">Zero setup or onboarding fee</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  No ₹20,000–₹50,000 upfront installation fee. Create an account and start managing students in minutes.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                <Download size={18} className="text-slate-800 mb-2" />
                <h4 className="text-xs font-bold text-slate-900">Unrestricted data export</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Download students, fees, and attendance registers in Excel format anytime. No vendor lock-in.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
                <Users size={18} className="text-slate-800 mb-2" />
                <h4 className="text-xs font-bold text-slate-900">Unlimited teacher logins</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Add 5 or 50 staff members with specific access permissions at no additional per-seat fee.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. INSTITUTES SECTION */}
      <section id="institutes" className="px-6 py-20 sm:px-8 max-w-4xl mx-auto">
        <div className="text-center">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            Institutional workflows
          </span>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Tailored for diverse Indian education models
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm text-slate-600">
            Workflows designed to address specific needs across schools, coaching centers, madrasas, and colleges.
          </p>
        </div>

        {/* Type Switcher Tabs */}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {[
            { id: "schools", label: "K-12 Schools" },
            { id: "coaching", label: "Coaching & Batches" },
            { id: "madrasas", label: "Madrasas & Maktabs" },
            { id: "colleges", label: "Higher Academies" },
          ].map((type) => (
            <button
              key={type.id}
              onClick={() => setActiveType(type.id as any)}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                activeType === type.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>

        {/* Type Details */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          {activeType === "schools" && (
            <div className="grid gap-6 md:grid-cols-2 items-center">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  For K-12 Schools
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  Daily school operations on a single dashboard
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  Class-wise admissions, bus transport tracking, board marksheet generation,
                  daily WhatsApp attendance, and monthly fee collection reports.
                </p>
                <div className="mt-4 space-y-2 text-xs text-slate-700 font-medium">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Digital Student ID cards with optical barcodes</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Subject-wise marks entry and automatic grading</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Role-based teacher and office staff permissions</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="text-xs font-semibold text-slate-700">Administrator review</div>
                <p className="mt-2 text-xs italic text-slate-600 leading-relaxed">
                  "Teachers previously spent hours on register calculations and fee receipts. With EduTechLab, attendance is recorded on phones in two minutes and marksheets generate automatically."
                </p>
                <p className="mt-3 text-xs font-semibold text-slate-900">— Al-Huda Academy, Patna</p>
              </div>
            </div>
          )}

          {activeType === "coaching" && (
            <div className="grid gap-6 md:grid-cols-2 items-center">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  For Coaching & Institutes
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  Batch tracking, test marks, and fee control
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  Morning/evening batch management, weekly test results, WhatsApp score updates,
                  and student fee tracking with zero ledger confusion.
                </p>
                <div className="mt-4 space-y-2 text-xs text-slate-700 font-medium">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Direct UPI QR codes for monthly fee collection</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>1-click fee defaulters list with pending balances</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Test scorecards with batch ranks</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="text-xs font-semibold text-slate-700">Director feedback</div>
                <p className="mt-2 text-xs italic text-slate-600 leading-relaxed">
                  "For our 120 students, enterprise software was overpriced. EduTechLab's per-student model keeps our total cost under ₹800/month while handling batches and tests cleanly."
                </p>
                <p className="mt-3 text-xs font-semibold text-slate-900">— Target Science Coaching, Gaya</p>
              </div>
            </div>
          )}

          {activeType === "madrasas" && (
            <div className="grid gap-6 md:grid-cols-2 items-center">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  For Madrasas & Maktabs
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  Hifz logs, talaba attendance, and fee ledgers
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  Specialized interface for madrasas: Hifz para progression, hostel/mess fee tracking,
                  donor contribution records, and student attendance on mobile.
                </p>
                <div className="mt-4 space-y-2 text-xs text-slate-700 font-medium">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Daily Hifz and Nazra completion records</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Monthly fees, hostel expenses, and contribution records</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Operates entirely on phones without desktop hardware</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="text-xs font-semibold text-slate-700">Management feedback</div>
                <p className="mt-2 text-xs italic text-slate-600 leading-relaxed">
                  "Teachers record talaba attendance and meal fees directly on mobile devices without needing a computer setup. Straightforward and practical."
                </p>
                <p className="mt-3 text-xs font-semibold text-slate-900">— Jamia Arabia Islamia</p>
              </div>
            </div>
          )}

          {activeType === "colleges" && (
            <div className="grid gap-6 md:grid-cols-2 items-center">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  For Higher Academies
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  Multi-department access and semester grading
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                  Stream-wise enrollments (Science, Commerce, Arts), multi-semester evaluation,
                  faculty permissions, and bulk Excel data operations.
                </p>
                <div className="mt-4 space-y-2 text-xs text-slate-700 font-medium">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Departmental administrator and faculty access</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>High-volume CSV data import and export</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-700 shrink-0" />
                    <span>Consolidated financial audit reports</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <div className="text-xs font-semibold text-slate-700">Founder review</div>
                <p className="mt-2 text-xs italic text-slate-600 leading-relaxed">
                  "Scaling from 300 to 1,200 students was straightforward. The per-student pricing avoids negotiating expensive enterprise contracts annually."
                </p>
                <p className="mt-3 text-xs font-semibold text-slate-900">— Apex Global Academy</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 7. COMPARISON TABLE */}
      <section className="px-6 py-20 sm:px-8 border-t border-slate-200 bg-slate-50/60">
        <div className="mx-auto max-w-4xl">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Traditional ERP vs. EduTechLab
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 font-medium">
              Why modern institutions are moving away from legacy desktop software.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {/* Legacy Approach */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                Legacy Software & Paper Registers
              </div>
              <ul className="mt-4 space-y-3 text-xs text-slate-600 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="text-slate-400 font-mono font-bold">✕</span>
                  <span><strong>₹20,000–₹50,000/year</strong> upfront contracts regardless of actual student count.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-slate-400 font-mono font-bold">✕</span>
                  <span>Restricted to single office computers; teachers cannot use mobile devices.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-slate-400 font-mono font-bold">✕</span>
                  <span>Manual duplicate receipt entry with no automated WhatsApp confirmation.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-slate-400 font-mono font-bold">✕</span>
                  <span>Complex installation and mandatory multi-day staff training.</span>
                </li>
              </ul>
            </div>

            {/* EduTechLab Approach */}
            <div className="rounded-2xl border border-slate-900 bg-white p-6 shadow-sm">
              <div className="text-xs font-bold text-indigo-600 uppercase tracking-wide">
                The EduTechLab System
              </div>
              <ul className="mt-4 space-y-3 text-xs text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                  <span><strong>From ₹5/student/month</strong> with flat maximum price protection.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                  <span><strong>Built-in mobile PWA:</strong> Teachers mark attendance from smartphones in under a minute.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                  <span><strong>Direct UPI fee collection:</strong> Instant digital PDF receipts sent to parents.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={14} className="text-indigo-600 shrink-0 mt-0.5" />
                  <span><strong>Immediate deployment:</strong> Zero installation required, works in modern browsers.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ SECTION */}
      <section id="faq" className="px-6 py-20 sm:px-8 max-w-3xl mx-auto">
        <div className="text-center">
          <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            Frequently asked questions
          </span>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Frequently asked questions
          </h2>
        </div>

        <div className="mt-8 space-y-2.5">
          {[
            {
              q: "Can this be run directly on mobile devices like an app?",
              a: "Yes. EduTechLab is built on Progressive Web App (PWA) architecture. Opening the web link on a mobile browser presents an 'Install App' prompt that places an icon directly on the home screen, opening full-screen with persistent login.",
            },
            {
              q: "What is the difference between Standard (₹5) and Pro (₹7) plans?",
              a: "The Standard plan (₹5/student/month) covers core school operations: student directory, attendance auto-save, fee collection with thermal/A4 receipts, homework, and WhatsApp notices. The Pro plan (₹7/student/month) adds gate QR scanner kiosks, PVC ID card generation, luxury board marksheets, session promotion wizards, and TC certificate generation.",
            },
            {
              q: "How does billing adjust when student enrollment changes?",
              a: "Billing adapts to your active enrolled student count. There are no annual lock-in commitments. As student capacity increases or decreases in new sessions, you adjust the capacity directly from the dashboard.",
            },
            {
              q: "Is a credit card required for the free trial?",
              a: "No. The 15-day trial is completely free with no payment or card details required. All platform features can be evaluated with your institution's records before deciding to subscribe.",
            },
            {
              q: "How are fee collections handled? Does payment go to the school account?",
              a: "Yes. The institution administrator configures their own UPI ID and QR code. Parents scan and pay directly into the school's bank account without intermediary escrow.",
            },
            {
              q: "Can individual staff members receive separate login credentials?",
              a: "Yes. Administrators generate unique Staff IDs with granular permissions. A teacher can be restricted to attendance and marks entry without accessing overall school finances.",
            },
          ].map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between p-4 text-left text-xs sm:text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={15}
                    className={`text-slate-400 transition-transform duration-200 shrink-0 ml-3 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 text-xs leading-relaxed text-slate-600 border-t border-slate-100 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 9. FINAL CTA SECTION */}
      <section className="px-6 py-16 sm:px-8 border-t border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-block rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-300 font-mono">
            Setup in 2 minutes
          </span>

          <h2 className="mt-4 text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            Streamline your institution's daily operations
          </h2>

          <p className="mx-auto mt-3 max-w-lg text-xs sm:text-sm leading-relaxed text-slate-300">
            Start a 15-day trial with full feature access. No credit card required, zero setup charges.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 transition-colors"
            >
              <span>Create institution account</span>
              <ArrowRight size={14} />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:bg-slate-700 transition-colors"
            >
              <span>Sign in to existing account</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 10. REFINED FOOTER */}
      <footer className="border-t border-slate-200 bg-white px-6 py-10 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 overflow-hidden rounded-md border border-slate-200 bg-slate-50 p-0.5 flex items-center justify-center">
                <img
                  src="/icons/icon-192.png"
                  alt="EduTechLab Logo"
                  className="h-full w-full object-contain rounded"
                />
              </div>
              <span className="font-semibold text-slate-900">{platformSettings.brand_name}</span>
            </div>
            <span>© 2026. All rights reserved.</span>
            {platformSettings.company_address && (
              <span className="text-slate-400 hidden sm:inline">• {platformSettings.company_address}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-slate-600 font-medium">
            {platformSettings.contact_phone && (
              <a
                href={`tel:${platformSettings.contact_phone.replace(/\s+/g, "")}`}
                className="hover:text-slate-900 transition-colors"
              >
                {platformSettings.contact_phone}
              </a>
            )}
            {platformSettings.contact_email && (
              <a
                href={`mailto:${platformSettings.contact_email}`}
                className="hover:text-slate-900 transition-colors"
              >
                {platformSettings.contact_email}
              </a>
            )}
            <Link href="/parent-portal" className="hover:text-slate-900 transition-colors">
              Parent Portal
            </Link>
            <Link href="/agent-portal" className="hover:text-slate-900 transition-colors">
              Partner Portal
            </Link>
            <Link href="/login" className="hover:text-slate-900 transition-colors">
              Staff Login
            </Link>
            <Link href="/register" className="hover:text-slate-900 transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Consultation Button */}
      <a
        href={`https://wa.me/${platformSettings.whatsapp_number.replace(/\D/g, "")}?text=${encodeURIComponent(
          `Hello ${platformSettings.brand_name}, I would like to request a demo for our institution.`
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-slate-50 transition-colors"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-600" />
        <MessageCircle size={15} className="text-emerald-700" />
        <span className="hidden sm:inline">WhatsApp Demo</span>
      </a>
    </main>
  );
}
