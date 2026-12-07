"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut, Upload, KeyRound, Palette, BookOpen, ShieldAlert, ArrowUpRight, CreditCard, QrCode, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useUserAccess } from "@/lib/auth/permissions";
import AccessDenied from "@/components/auth/AccessDenied";
import { compressAvatarPhoto } from "@/lib/imageCompression";
import { resolveStorageUrl } from "@/lib/storage";

export default function Settings() {
  const s = createClient();
  const { loading: authLoading, orgId: org, hasAccess, can, isAdmin } = useUserAccess([
    "settings.manage",
  ]);

  const [userEmail, setUserEmail] = useState("");
  const [loginId, setLoginId] = useState("");
  const [adminName, setAdminName] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState("");
  const [feeQrFile, setFeeQrFile] = useState<File | null>(null);
  const [feeQrPreviewUrl, setFeeQrPreviewUrl] = useState("");
  const [form, setForm] = useState({
    name: "",
    type: "school",
    phone: "",
    email: "",
    address: "",
    website: "",
    contact_person: "",
    timezone: "Asia/Kolkata",
    currency: "INR",
    logo_url: "",
    primary_color: "#171625",
    secondary_color: "#6657e8",
    marksheet_style: "classic",
    marksheet_title: "Statement of Marks",
    receipt_footer: "",
    authorized_signatory: "",
    attendance_cutoff_time: "09:30",
    auto_mark_absent: true,
    fee_upi_id: "",
    fee_upi_name: "",
    fee_qr_url: "",
    fee_bank_details: "",
    fee_payment_instructions: "",
  });
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const canManage = can("settings.manage");

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await s.auth.getUser();
      if (!user) return;
      setUserEmail(user.email || "");

      const { data: p } = await s
        .from("profiles")
        .select("organization_id,full_name,login_id,role")
        .eq("id", user.id)
        .single();
      if (!p) return;
      setAdminName(p.full_name || "");
      setLoginId(p.login_id || "");

      const [{ data: o, error: oe }, { data: st, error: se }] = await Promise.all([
        s.from("organizations").select("name").eq("id", p.organization_id).single(),
        s
          .from("organization_settings")
          .select("*")
          .eq("organization_id", p.organization_id)
          .maybeSingle(),
      ]);

      if (oe) setError(oe.message || "Could not load organization");
      if (se && !se.message?.includes("schema cache")) {
        console.warn("organization_settings load note:", se.message);
      }
      setForm({
        name: o?.name || "",
        type: st?.institute_type || "school",
        phone: st?.phone || "",
        email: st?.email || "",
        address: st?.address || "",
        website: st?.website || "",
        contact_person: st?.contact_person || "",
        timezone: st?.timezone || "Asia/Kolkata",
        currency: st?.currency || "INR",
        logo_url: st?.logo_url || "",
        primary_color: st?.primary_color || "#171625",
        secondary_color: st?.secondary_color || "#6657e8",
        marksheet_style: st?.marksheet_style || "classic",
        marksheet_title: st?.marksheet_title || "Statement of Marks",
        receipt_footer: st?.receipt_footer || "",
        authorized_signatory: st?.authorized_signatory || "",
        attendance_cutoff_time: (st as any)?.attendance_cutoff_time || "09:30",
        auto_mark_absent: (st as any)?.auto_mark_absent !== false,
        fee_upi_id: (st as any)?.fee_upi_id || "",
        fee_upi_name: (st as any)?.fee_upi_name || o?.name || "",
        fee_qr_url: (st as any)?.fee_qr_url || "",
        fee_bank_details: (st as any)?.fee_bank_details || "",
        fee_payment_instructions: (st as any)?.fee_payment_instructions || "",
      });
      if (st?.logo_url) {
        const resolved = await resolveStorageUrl(s, st.logo_url);
        setLogoPreviewUrl(resolved);
      }
      if ((st as any)?.fee_qr_url) {
        const resolvedQr = await resolveStorageUrl(s, (st as any).fee_qr_url);
        setFeeQrPreviewUrl(resolvedQr);
      }
    })();
  }, []);

  const save = async () => {
    if (!canManage) {
      setError("You do not have permission to modify institute settings.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");

    try {
      let logoUrl = form.logo_url;
      if (logo) {
        // Compress school logo to lightweight WebP
        const compressedLogo = await compressAvatarPhoto(logo);
        const ext = compressedLogo.name.split(".").pop()?.toLowerCase() || "webp";
        const u = await s.storage
          .from("institution-assets")
          .upload(`${org}/settings/logo.${ext}`, compressedLogo, {
            upsert: true,
            contentType: compressedLogo.type,
          });
        if (u.error) throw u.error;
        logoUrl = u.data.path;
      }

      let feeQrUrl = form.fee_qr_url;
      if (feeQrFile) {
        const compressedQr = await compressAvatarPhoto(feeQrFile);
        const qrExt = compressedQr.name.split(".").pop()?.toLowerCase() || "webp";
        const qrUp = await s.storage
          .from("institution-assets")
          .upload(`${org}/settings/fee-qr.${qrExt}`, compressedQr, {
            upsert: true,
            contentType: compressedQr.type,
          });
        if (qrUp.error) throw qrUp.error;
        feeQrUrl = qrUp.data.path;
      }

      const a = await s.from("organizations").update({ name: form.name.trim() }).eq("id", org);
      
      const settingsPayload: Record<string, any> = {
        organization_id: org,
        institute_type: form.type,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
        website: form.website || null,
        contact_person: form.contact_person || null,
        timezone: form.timezone,
        currency: form.currency,
        logo_url: logoUrl || null,
        primary_color: form.primary_color,
        secondary_color: form.secondary_color,
        marksheet_style: form.marksheet_style,
        marksheet_title: form.marksheet_title,
        receipt_footer: form.receipt_footer || null,
        authorized_signatory: form.authorized_signatory || null,
        attendance_cutoff_time: form.attendance_cutoff_time || "09:30",
        auto_mark_absent: form.auto_mark_absent,
        fee_upi_id: form.fee_upi_id.trim() || null,
        fee_upi_name: form.fee_upi_name.trim() || null,
        fee_qr_url: feeQrUrl || null,
        fee_bank_details: form.fee_bank_details.trim() || null,
        fee_payment_instructions: form.fee_payment_instructions.trim() || null,
      };

      let b = await s.from("organization_settings").upsert(settingsPayload, { onConflict: "organization_id" });
      
      // If schema cache hasn't loaded newer columns yet, retry gracefully
      if (b.error && b.error.message?.includes("schema cache")) {
        delete settingsPayload.attendance_cutoff_time;
        delete settingsPayload.auto_mark_absent;
        b = await s.from("organization_settings").upsert(settingsPayload, { onConflict: "organization_id" });
      }

      const {
        data: { user },
      } = await s.auth.getUser();
      const c = user
        ? await s.from("profiles").update({ full_name: adminName.trim() }).eq("id", user.id)
        : { error: null };

      if (a.error || b.error || c.error) throw a.error || b.error || c.error;
      setForm({ ...form, logo_url: logoUrl, fee_qr_url: feeQrUrl });
      if (logoUrl) {
        const resolved = await resolveStorageUrl(s, logoUrl);
        setLogoPreviewUrl(resolved);
      }
      if (feeQrUrl) {
        const resolvedQr = await resolveStorageUrl(s, feeQrUrl);
        setFeeQrPreviewUrl(resolvedQr);
      }
      setLogo(null);
      setFeeQrFile(null);
      setSaved("Settings saved successfully.");
    } catch (e: any) {
      setError(e.message || "Could not save settings");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    const p = prompt("Enter your new password (minimum 8 characters):") || "";
    if (!p) return;
    if (p.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    const { error } = await s.auth.updateUser({ password: p });
    if (error) setError(error.message);
    else setSaved("Password updated successfully.");
  };

  const logout = async () => {
    await s.auth.signOut();
    window.location.href = "/login";
  };

  if (authLoading) {
    return (
      <main className="mx-auto max-w-5xl p-8 text-center text-sm text-slate-500">
        Verifying permissions...
      </main>
    );
  }

  if (!hasAccess) {
    return <AccessDenied moduleName="Institute Settings" />;
  }

  return (
    <main className="mx-auto max-w-5xl p-5 sm:p-8">
      <button
        onClick={() => window.history.back()}
        className="mb-5 inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
      >
        <ArrowLeft size={16} />
        Back
      </button>

      <p className="text-sm text-slate-500">Administration</p>
      <h1 className="mt-1 text-3xl font-bold">Settings</h1>
      <p className="mt-2 text-sm text-slate-500">Institute identity, branding, marksheets and account.</p>

      {error && <div className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {saved && <div className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-700">{saved}</div>}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h3 className="text-base font-bold text-slate-900">Academic Structure</h3>
          <p className="mt-0.5 text-xs text-slate-500">Configure Classes, Sections, and Academic Years/Sessions for your institute.</p>
        </div>
        <Link
          href="/academics"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
        >
          <BookOpen size={16} />
          Manage Classes & Sessions
        </Link>
      </div>


      <section className="mt-6 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Institute profile</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {[
            ["name", "Institute name"],
            ["phone", "Phone"],
            ["email", "Official email"],
            ["website", "Website"],
            ["contact_person", "Contact person"],
          ].map(([k, l]) => (
            <label key={k} className="text-sm font-medium">
              {l}
              <input
                disabled={!canManage}
                value={String(form[k as keyof typeof form] ?? "")}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
              />
            </label>
          ))}
          <label className="text-sm font-medium">
            Institute type
            <select
              disabled={!canManage}
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            >
              <option value="school">School</option>
              <option value="coaching">Coaching</option>
              <option value="madrasa">Madrasa</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            Address
            <textarea
              disabled={!canManage}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            />
          </label>
        </div>
      </section>

      <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Institute branding</h2>
        <p className="mt-1 text-sm text-slate-500">
          These settings control this institute's own marksheet and receipt identity.
        </p>
        <div className="mt-5 flex items-center gap-4">
          {logoPreviewUrl ? (
            <div className="h-20 w-20 rounded-xl border bg-white p-2 text-xs">
              <img src={logoPreviewUrl} alt="Institute logo" className="h-full w-full object-contain" />
            </div>
          ) : (
            <div className="grid h-20 w-20 place-items-center rounded-xl border bg-slate-50 text-xs text-slate-400">
              No logo
            </div>
          )}
          {canManage && (
            <label className="cursor-pointer rounded-xl border border-dashed px-4 py-3 text-sm hover:bg-slate-50">
              <Upload className="mr-2 inline" size={16} />
              {logo?.name || "Upload logo"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setLogo(picked);
                  if (picked) {
                    setLogoPreviewUrl(URL.createObjectURL(picked));
                  }
                }}
                className="hidden"
              />
            </label>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Primary color
            <div className="mt-1 flex gap-2">
              <input
                disabled={!canManage}
                type="color"
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="h-11 w-14 rounded-lg border p-1"
              />
              <input
                disabled={!canManage}
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="flex-1 rounded-xl border px-3 py-2.5 font-mono text-sm outline-none disabled:bg-slate-50"
              />
            </div>
          </label>
          <label className="text-sm font-medium">
            Accent color
            <div className="mt-1 flex gap-2">
              <input
                disabled={!canManage}
                type="color"
                value={form.secondary_color}
                onChange={(e) => setForm({ ...form, secondary_color: e.target.value })}
                className="h-11 w-14 rounded-lg border p-1"
              />
              <input
                disabled={!canManage}
                value={form.secondary_color}
                onChange={(e) => setForm({ ...form, secondary_color: e.target.value })}
                className="flex-1 rounded-xl border px-3 py-2.5 font-mono text-sm outline-none disabled:bg-slate-50"
              />
            </div>
          </label>
          <label className="text-sm font-medium">
            Marksheet style
            <select
              disabled={!canManage}
              value={form.marksheet_style}
              onChange={(e) => setForm({ ...form, marksheet_style: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            >
              <option value="classic">Classic</option>
              <option value="modern">Modern rounded</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Marksheet title
            <input
              disabled={!canManage}
              value={form.marksheet_title}
              onChange={(e) => setForm({ ...form, marksheet_title: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            />
          </label>
          <label className="text-sm font-medium">
            Authorized signatory
            <input
              disabled={!canManage}
              value={form.authorized_signatory}
              onChange={(e) => setForm({ ...form, authorized_signatory: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            />
          </label>
          <label className="text-sm font-medium">
            Receipt footer
            <input
              disabled={!canManage}
              value={form.receipt_footer}
              onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            />
          </label>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-xl border p-4">
          <Palette size={18} className="text-slate-500" />
          <div>
            <p className="text-sm font-semibold">Preview palette</p>
            <div className="mt-2 flex gap-2">
              <span className="h-7 w-20 rounded-md" style={{ background: form.primary_color }} />
              <span className="h-7 w-20 rounded-md" style={{ background: form.secondary_color }} />
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Regional defaults</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Timezone
            <select
              disabled={!canManage}
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            >
              <option>Asia/Kolkata</option>
              <option>Asia/Dubai</option>
              <option>Europe/Luxembourg</option>
              <option>UTC</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Currency
            <select
              disabled={!canManage}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            >
              <option>INR</option>
              <option>AED</option>
              <option>EUR</option>
              <option>USD</option>
            </select>
          </label>
        </div>
      </section>

      <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Attendance Timing & Cutoff Automation</h2>
        <p className="mt-1 text-sm text-slate-500">
          Set your daily attendance cutoff time. Students unmarked after this cutoff can be automatically marked Absent and alerted via WhatsApp.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Daily Attendance Cutoff Time (24h / HH:MM)
            <input
              disabled={!canManage}
              type="time"
              value={form.attendance_cutoff_time}
              onChange={(e) => setForm({ ...form, attendance_cutoff_time: e.target.value })}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"
            />
            <span className="mt-1 block text-xs text-slate-400">
              e.g. 09:30 AM. After this time, any student not marked present is placed on the Absentee list.
            </span>
          </label>

          <div className="flex flex-col justify-center">
            <label className="flex items-center gap-3 cursor-pointer pt-2">
              <input
                disabled={!canManage}
                type="checkbox"
                checked={form.auto_mark_absent}
                onChange={(e) => setForm({ ...form, auto_mark_absent: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800">Auto-Enforce Absent on Cutoff</span>
                <p className="text-xs text-slate-500">
                  Enable 1-click automatic absentee status for students who haven't arrived by cutoff time.
                </p>
              </div>
            </label>
          </div>
        </div>
      </section>

      {/* DIRECT SCHOOL FEE UPI, QR & BANK DETAILS (0% GATEWAY FEE) */}
      <section className="mt-5 rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-white via-emerald-50/20 to-teal-50/30 p-5 sm:p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-800 border border-emerald-200">
                Direct to School Account
              </span>
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800">
                0% Gateway Charge
              </span>
              {form.fee_upi_id && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <CheckCircle2 size={11} /> Active on Parent Portal &amp; WhatsApp Links
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              School Fee Collection UPI, QR &amp; Bank Details
            </h2>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl">
              Yahan apne school ka <strong>UPI ID (PhonePe / GPay / Paytm / Bank UPI)</strong> aur optional Static QR daalein. Parents seedhe aapke account me pay karenge aur UTR submit karne par aap 1-click me approve karke receipt kaat sakenge.
            </p>
          </div>
          <div className="hidden sm:grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <QrCode size={24} />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            School Fee UPI ID (VPA)
            <input
              disabled={!canManage}
              value={form.fee_upi_id}
              onChange={(e) => setForm({ ...form, fee_upi_id: e.target.value })}
              placeholder="e.g. demoschool@okicici or 9876543210@ybl"
              className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-emerald-600 disabled:bg-slate-50"
            />
            <span className="mt-1 block text-[11px] text-slate-500">
              Is UPI ID par system automatic exact due amount wala Dynamic QR generate karega.
            </span>
          </label>

          <label className="text-sm font-medium">
            Payee / School Account Name
            <input
              disabled={!canManage}
              value={form.fee_upi_name}
              onChange={(e) => setForm({ ...form, fee_upi_name: e.target.value })}
              placeholder="e.g. Demo Public School"
              className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-50"
            />
          </label>

          <label className="text-sm font-medium sm:col-span-2">
            Bank Account &amp; IFSC Details (Optional for NEFT / IMPS)
            <textarea
              disabled={!canManage}
              rows={2}
              value={form.fee_bank_details}
              onChange={(e) => setForm({ ...form, fee_bank_details: e.target.value })}
              placeholder="A/C Name: Demo Public School | A/C No: 123456789012 | IFSC: SBIN0001234 | Branch: Barsoi"
              className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-50"
            />
          </label>

          <label className="text-sm font-medium sm:col-span-2">
            Instructions for Parents (Shown on Fee Payment Screen)
            <input
              disabled={!canManage}
              value={form.fee_payment_instructions}
              onChange={(e) => setForm({ ...form, fee_payment_instructions: e.target.value })}
              placeholder="e.g. QR scan karke pay karne ke baad 12-digit UTR number zaroor submit karein."
              className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-50"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-emerald-100 bg-white p-4">
          {feeQrPreviewUrl ? (
            <div className="h-20 w-20 shrink-0 rounded-xl border bg-white p-1.5">
              <img src={feeQrPreviewUrl} alt="School Fee QR" className="h-full w-full object-contain" />
            </div>
          ) : (
            <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl border bg-slate-50 text-center text-[10px] font-semibold text-slate-400 p-1">
              Optional Static QR
            </div>
          )}
          <div className="flex-1 min-w-[200px]">
            <p className="text-sm font-bold text-slate-800">Upload Static PhonePe / GPay / Bank QR (Optional)</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Agar aap Dynamic QR ke alawa apna printed shop/bank QR bhi dikhana chahte hain, to yahan upload karein.
            </p>
            {canManage && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition">
                  <Upload size={14} />
                  <span>{feeQrFile?.name || (feeQrPreviewUrl ? "Replace Static QR" : "Upload QR Image")}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      setFeeQrFile(picked);
                      if (picked) setFeeQrPreviewUrl(URL.createObjectURL(picked));
                    }}
                    className="hidden"
                  />
                </label>
                {feeQrPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeeQrFile(null);
                      setFeeQrPreviewUrl("");
                      setForm({ ...form, fee_qr_url: "" });
                    }}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Remove QR
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* RAZORPAY ONLINE PAYMENTS & WEBHOOK SETUP */}
      <section className="mt-5 rounded-2xl border border-purple-200 bg-gradient-to-br from-white via-purple-50/20 to-indigo-50/30 p-5 sm:p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-800 border border-purple-200">
                Automated UPI &amp; Cards
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Zero Gateway Setup Fee
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Razorpay Payment Gateway &amp; Instant Webhook
            </h2>
            <p className="mt-1 text-xs text-slate-500 max-w-xl">
              Parents se online school fees (Google Pay, PhonePe, Paytm, QR, NetBanking, Debit/Credit Cards) collect karein. Payment hone par Razorpay webhook dwara system me receipt automatic generate hogi.
            </p>
          </div>
          <div className="hidden sm:grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-600 text-white shadow-md shadow-purple-600/20">
            <CreditCard size={24} />
          </div>
        </div>

        <div className="mt-5 space-y-4 rounded-xl border border-purple-100 bg-white p-4">
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Your System Webhook URL (Razorpay Dashboard me paste karein):
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 font-mono text-xs text-purple-700 select-all font-semibold">
                https://www.edutechlab.in/api/payments/razorpay/webhook
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText("https://www.edutechlab.in/api/payments/razorpay/webhook");
                  alert("Webhook URL copied to clipboard!");
                }}
                className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Copy URL
              </button>
            </div>
          </div>

          <div className="grid gap-3 pt-2 text-xs text-slate-600 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <p className="font-bold text-slate-800">1. Required Webhook Events:</p>
              <p className="mt-1 text-slate-500 font-medium">
                Razorpay Webhooks me <strong>payment.captured</strong> aur <strong>order.paid</strong> select karein.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <p className="font-bold text-slate-800">2. API Keys Configuration:</p>
              <p className="mt-1 text-slate-500 font-medium">
                Razorpay Dashboard (<a href="https://dashboard.razorpay.com/app/keys" target="_blank" rel="noreferrer" className="text-purple-600 font-bold underline">API Keys</a>) se Key ID aur Secret ko .env me set karein.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Account</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Name
            <input
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none"
            />
          </label>
          <label className="text-sm font-medium">
            Login ID
            <input
              value={loginId}
              disabled
              className="mt-1 w-full rounded-xl border bg-slate-50 px-3 py-2.5 font-mono text-sm"
            />
          </label>
          <label className="text-sm font-medium">
            Email
            <input
              value={userEmail}
              disabled
              className="mt-1 w-full rounded-xl border bg-slate-50 px-3 py-2.5 text-sm"
            />
          </label>
        </div>
        <button
          onClick={changePassword}
          className="mt-4 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
        >
          <KeyRound className="mr-2 inline" size={16} />
          Change password
        </button>
      </section>

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button
          onClick={logout}
          className="rounded-xl border px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50"
        >
          <LogOut className="mr-2 inline" size={16} />
          Log out
        </button>
        {canManage && (
          <button
            disabled={busy}
            onClick={save}
            className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save all changes"}
          </button>
        )}
      </div>
    </main>
  );
}
