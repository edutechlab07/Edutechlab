"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Printer,
  Search,
  CheckSquare,
  Square,
  CalendarClock,
  Ticket,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useUserAccess } from "@/lib/auth/permissions";
import AccessDenied from "@/components/auth/AccessDenied";
import FeatureGate from "@/components/FeatureGate";
import { fetchInstitutionFeatures } from "@/lib/features";
import { resolveStorageUrl, resolveStorageUrlMap } from "@/lib/storage";

type StudentRow = {
  id: string;
  admission_no: string;
  roll_no: string | null;
  first_name: string;
  last_name: string | null;
  father_name: string | null;
  mother_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  photo_url: string | null;
  class_id: string | null;
  section_id: string | null;
  classes?: { name: string } | null;
  sections?: { name: string } | null;
};

type ExamSubjectRow = {
  id: string;
  subject: string;
  max_marks: number;
  pass_percentage: number;
  sort_order: number;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  room_no: string | null;
};

export default function ExamAdmitCardsPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const supabase = createClient();
  const { loading: authLoading, orgId, hasAccess } = useUserAccess([
    "exams.view",
    "exams.manage",
    "results.manage",
  ]);

  const [featureActive, setFeatureActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [examId, setExamId] = useState("");
  const [exam, setExam] = useState<{ id: string; name: string; exam_date: string | null } | null>(null);
  const [orgName, setOrgName] = useState("Educational Institution");
  const [sessionName, setSessionName] = useState("2026-2027");
  const [settings, setSettings] = useState<any>({});
  const [logoUrl, setLogoUrl] = useState("");
  const [subjects, setSubjects] = useState<ExamSubjectRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  // Interactive Print Filter States
  const [classFilter, setClassFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [perPage, setPerPage] = useState<2 | 4>(2);
  const [examCenter, setExamCenter] = useState<string>("Main School Campus");
  const [instructions, setInstructions] = useState<string>(
    "1. Bring this Admit Card daily to the Examination Hall. 2. Report 20 minutes before exam start time. 3. Electronic gadgets & smartwatches are strictly prohibited."
  );

  useEffect(() => {
    if (!orgId || !hasAccess) return;
    let mounted = true;
    (async () => {
      const resolvedParams = await params;
      const eId = resolvedParams.examId;
      if (!mounted) return;
      setExamId(eId);

      const feat = await fetchInstitutionFeatures(supabase, orgId);
      if (feat && feat.exams === false) {
        setFeatureActive(false);
        setLoading(false);
        return;
      }

      const [examRes, orgRes, setRes, subRes, stRes, clRes, sesRes] = await Promise.all([
        supabase
          .from("exams")
          .select("id,name,exam_date")
          .eq("id", eId)
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase.from("organizations").select("name").eq("id", orgId).single(),
        supabase
          .from("organization_settings")
          .select("address,phone,email,authorized_signatory,logo_url,primary_color,secondary_color")
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase
          .from("exam_subjects")
          .select("id,subject,max_marks,pass_percentage,sort_order,exam_date,start_time,end_time,room_no")
          .eq("exam_id", eId)
          .eq("organization_id", orgId)
          .order("sort_order"),
        supabase
          .from("students")
          .select(
            "id,admission_no,roll_no,first_name,last_name,father_name,mother_name,date_of_birth,gender,photo_url,class_id,section_id,classes(name),sections(name)"
          )
          .eq("organization_id", orgId)
          .eq("status", "active")
          .order("first_name"),
        supabase.from("classes").select("id,name").eq("organization_id", orgId),
        supabase.from("academic_sessions").select("name,is_current").eq("organization_id", orgId),
      ]);

      if (!mounted) return;

      setExam(examRes.data || null);
      if (orgRes.data?.name) setOrgName(orgRes.data.name);
      if (setRes.data) {
        setSettings(setRes.data);
        if (setRes.data.address) {
          setExamCenter(`${orgRes.data?.name || "Main Campus"} (${setRes.data.address.split("\n")[0]})`);
        } else if (orgRes.data?.name) {
          setExamCenter(orgRes.data.name);
        }
        if (setRes.data.logo_url) {
          const signedLogo = await resolveStorageUrl(supabase, setRes.data.logo_url);
          if (mounted) setLogoUrl(signedLogo || "");
        }
      }

      const activeSes = (sesRes.data || []).find((s: any) => s.is_current) || sesRes.data?.[0];
      if (activeSes?.name) setSessionName(activeSes.name);

      setSubjects(subRes.data || []);
      const stList = (stRes.data || []) as unknown as StudentRow[];
      setStudents(stList);
      setClasses(clRes.data || []);
      setSelectedIds(new Set(stList.map((s) => s.id)));

      const photoPaths = stList.map((s) => s.photo_url).filter(Boolean) as string[];
      if (photoPaths.length > 0) {
        const pMap = await resolveStorageUrlMap(supabase, photoPaths);
        if (mounted) setPhotoMap(pMap);
      }

      // Generate verification QR data URLs
      const qrOut: Record<string, string> = {};
      for (const st of stList) {
        try {
          const payload = `HALL-TICKET|${orgRes.data?.name || "School"}|${examRes.data?.name || "Exam"}|ADM:${st.admission_no}|ROLL:${st.roll_no || "-"}|${st.first_name} ${st.last_name || ""}`.trim();
          qrOut[st.id] = await QRCode.toDataURL(payload, { width: 120, margin: 1 });
        } catch {}
      }
      if (mounted) {
        setQrMap(qrOut);
        setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [orgId, hasAccess, params]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (classFilter !== "all" && st.class_id !== classFilter) return false;
      if (!q) return true;
      return (
        `${st.first_name} ${st.last_name || ""}`.toLowerCase().includes(q) ||
        (st.admission_no || "").toLowerCase().includes(q) ||
        (st.roll_no || "").toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, searchQuery]);

  const printableStudents = useMemo(
    () => filteredStudents.filter((s) => selectedIds.has(s.id)),
    [filteredStudents, selectedIds]
  );

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    const allSelected = filteredStudents.every((s) => selectedIds.has(s.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredStudents.forEach((s) => next.delete(s.id));
      } else {
        filteredStudents.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const brandColor = settings?.primary_color || "#5b21b6";

  if (authLoading || loading) {
    return (
      <main className="mx-auto max-w-6xl p-8 text-center text-sm text-slate-500">
        Preparing Examination Admit Cards...
      </main>
    );
  }

  if (!hasAccess) {
    return <AccessDenied moduleName="Exam Admit Cards" />;
  }

  if (!featureActive) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <FeatureGate featureKey="exams" />
      </div>
    );
  }

  if (!exam) {
    return (
      <main className="mx-auto max-w-3xl p-8 text-center">
        <p className="text-slate-600 font-semibold">Exam not found.</p>
        <button
          onClick={() => history.back()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back to Exams
        </button>
      </main>
    );
  }

  // Group printableStudents into pages of `perPage` (2 or 4 cards per A4 page)
  const pages: StudentRow[][] = [];
  for (let i = 0; i < printableStudents.length; i += perPage) {
    pages.push(printableStudents.slice(i, i + perPage));
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body {
            background: white !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .admit-sheet {
            page-break-after: always;
            break-after: page;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: none !important;
          }
          .admit-sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Top Controls Bar (Hidden in Print) */}
      <div className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur px-4 py-4 shadow-sm print:hidden">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => history.back()}
                className="inline-flex items-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft size={15} /> Back
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Ticket size={19} className="text-purple-700" />
                  Admit Card Generator — {exam.name}
                </h1>
                <p className="text-xs text-slate-500">
                  {printableStudents.length} of {filteredStudents.length} students selected &bull;{" "}
                  {pages.length} A4 print sheet{pages.length === 1 ? "" : "s"} ({perPage} cards/page)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPerPage(2)}
                  className={
                    perPage === 2
                      ? "rounded-lg bg-white px-3 py-1.5 text-slate-900 shadow-sm"
                      : "px-3 py-1.5 text-slate-500"
                  }
                >
                  2 / A4 Page (Full)
                </button>
                <button
                  type="button"
                  onClick={() => setPerPage(4)}
                  className={
                    perPage === 4
                      ? "rounded-lg bg-white px-3 py-1.5 text-slate-900 shadow-sm"
                      : "px-3 py-1.5 text-slate-500"
                  }
                >
                  4 / A4 Page (Compact)
                </button>
              </div>

              <button
                type="button"
                disabled={printableStudents.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-purple-800 disabled:opacity-50 cursor-pointer"
              >
                <Printer size={16} />
                Print Admit Cards ({printableStudents.length})
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
            >
              <option value="all">All Classes ({students.length})</option>
              {classes.map((c) => {
                const count = students.filter((s) => s.class_id === c.id).length;
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({count})
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-2 rounded-xl border bg-slate-50 px-3 py-2">
              <Search size={14} className="text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, Adm No, Roll No..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            <input
              value={examCenter}
              onChange={(e) => setExamCenter(e.target.value)}
              placeholder="Examination Center..."
              className="rounded-xl border bg-slate-50 px-3 py-2 text-xs outline-none"
              title="Examination Center shown on Admit Card"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleAllFiltered}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {filteredStudents.every((s) => selectedIds.has(s.id)) ? (
                  <>
                    <CheckSquare size={14} className="text-purple-700" /> Deselect Filtered
                  </>
                ) : (
                  <>
                    <Square size={14} /> Select Filtered ({filteredStudents.length})
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Student Quick Selection Chips + Instructions */}
          <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto rounded-xl border bg-slate-50 p-2">
              {filteredStudents.map((st) => {
                const checked = selectedIds.has(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleStudent(st.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition border ${
                      checked
                        ? "border-purple-300 bg-purple-100 text-purple-900"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                    }`}
                  >
                    {checked ? "✓ " : ""}
                    {st.first_name} {st.last_name || ""} ({st.admission_no})
                  </button>
                );
              })}
              {filteredStudents.length === 0 && (
                <span className="text-xs text-slate-400 px-2">No students match this filter.</span>
              )}
            </div>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="rounded-xl border bg-slate-50 px-3 py-2 text-xs outline-none"
              placeholder="Exam Hall Instructions..."
            />
          </div>
        </div>
      </div>

      {/* Printable A4 Sheets */}
      <div className="mx-auto max-w-5xl p-4 sm:p-6 print:p-0 space-y-6 print:space-y-0">
        {pages.length === 0 ? (
          <div className="rounded-2xl border bg-white p-12 text-center text-sm text-slate-500">
            Select at least one student above to preview and print Admit Cards.
          </div>
        ) : (
          pages.map((group, pageIdx) => (
            <section
              key={pageIdx}
              className={`admit-sheet rounded-2xl bg-white p-4 shadow-sm print:rounded-none ${
                perPage === 4 ? "grid grid-cols-1 md:grid-cols-2 gap-3" : "space-y-5"
              }`}
            >
              {group.map((st) => {
                const fullName = `${st.first_name} ${st.last_name || ""}`.trim();
                const photoSrc = st.photo_url ? photoMap[st.photo_url] || "" : "";
                const qrSrc = qrMap[st.id] || "";
                const classSec = [st.classes?.name, st.sections?.name ? `Sec ${st.sections.name}` : ""]
                  .filter(Boolean)
                  .join(" • ");

                return (
                  <article
                    key={st.id}
                    className={`rounded-xl border-2 border-slate-800 bg-white overflow-hidden break-inside-avoid ${
                      perPage === 4 ? "p-3 text-[11px]" : "p-4 sm:p-5 text-xs"
                    }`}
                  >
                    {/* Header Banner */}
                    <div
                      className="flex items-center justify-between gap-3 border-b-2 pb-2.5"
                      style={{ borderColor: brandColor }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={orgName}
                            className={`${
                              perPage === 4 ? "h-10 w-10" : "h-14 w-14"
                            } rounded-lg border border-slate-200 object-contain p-0.5 shrink-0 bg-white`}
                          />
                        ) : null}
                        <div className="min-w-0">
                          <h2
                            className={`${
                              perPage === 4 ? "text-sm" : "text-lg"
                            } font-black tracking-tight text-slate-900 uppercase truncate`}
                          >
                            {orgName}
                          </h2>
                          {settings?.address && perPage === 2 && (
                            <p className="text-[11px] text-slate-600 truncate">
                              {settings.address.replace(/\n/g, ", ")}
                            </p>
                          )}
                          <p className="text-[10px] font-bold uppercase tracking-wider text-purple-800 mt-0.5">
                            {exam.name} &bull; Session {sessionName}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className="inline-block rounded-md px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-white"
                          style={{ backgroundColor: brandColor }}
                        >
                          Admit Card
                        </span>
                        {exam.exam_date && (
                          <p className="mt-1 text-[10px] font-semibold text-slate-500">
                            Starts: {exam.exam_date}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Student Details + Photo + Verification QR */}
                    <div
                      className={`mt-3 grid gap-3 items-start ${
                        perPage === 4
                          ? "grid-cols-[1fr_68px]"
                          : "grid-cols-[1fr_92px_78px]"
                      }`}
                    >
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">
                            Student Name
                          </span>
                          <b className="text-slate-900 font-bold uppercase">{fullName}</b>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">
                            Roll No. / Adm No.
                          </span>
                          <b className="font-mono text-slate-900 font-bold">
                            {st.roll_no ? `Roll ${st.roll_no}` : "—"} &bull; {st.admission_no}
                          </b>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">
                            Class &amp; Section
                          </span>
                          <b className="text-slate-800">{classSec || "Standard"}</b>
                        </div>
                        <div>
                          <span className="block text-[9px] font-bold uppercase text-slate-400">
                            Father&apos;s Name
                          </span>
                          <b className="text-slate-800">{st.father_name || "—"}</b>
                        </div>
                        {perPage === 2 && (
                          <>
                            <div>
                              <span className="block text-[9px] font-bold uppercase text-slate-400">
                                Date of Birth
                              </span>
                              <b className="text-slate-800">{st.date_of_birth || "—"}</b>
                            </div>
                            <div>
                              <span className="block text-[9px] font-bold uppercase text-slate-400">
                                Exam Center
                              </span>
                              <b className="text-slate-800 flex items-center gap-1 truncate">
                                <MapPin size={10} className="text-purple-700 shrink-0" />
                                <span className="truncate">{examCenter}</span>
                              </b>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Passport Photo */}
                      <div
                        className={`${
                          perPage === 4 ? "h-20 w-16" : "h-28 w-23"
                        } rounded-lg border border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center mx-auto`}
                      >
                        {photoSrc ? (
                          <img
                            src={photoSrc}
                            alt={fullName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-[9px] text-center text-slate-400 px-1 font-semibold">
                            Student Photo
                          </span>
                        )}
                      </div>

                      {/* QR Verification (Full layout) */}
                      {perPage === 2 && (
                        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 p-1.5 bg-white">
                          {qrSrc ? (
                            <img src={qrSrc} alt="Hall Ticket QR" className="h-16 w-16" />
                          ) : null}
                          <span className="mt-1 flex items-center gap-0.5 text-[8px] font-bold uppercase text-emerald-700">
                            <ShieldCheck size={9} /> Verified
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Subject Datesheet & Timing Table */}
                    <div className="mt-3 overflow-hidden rounded-lg border border-slate-300">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-800 text-white text-[10px] uppercase tracking-wider">
                            <th className="px-2.5 py-1.5">Subject</th>
                            <th className="px-2.5 py-1.5">Exam Date</th>
                            <th className="px-2.5 py-1.5">Timing</th>
                            {perPage === 2 && <th className="px-2.5 py-1.5 text-right">Room / Hall</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {subjects.map((sub, idx) => (
                            <tr
                              key={sub.id || sub.subject}
                              className={`border-t border-slate-200 ${
                                idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"
                              }`}
                            >
                              <td className="px-2.5 py-1 font-semibold text-slate-900">
                                {sub.subject}
                              </td>
                              <td className="px-2.5 py-1 font-mono text-slate-700">
                                {sub.exam_date || exam.exam_date || "TBA"}
                              </td>
                              <td className="px-2.5 py-1 text-slate-700">
                                {sub.start_time || sub.end_time
                                  ? `${sub.start_time || "09:30 AM"} – ${sub.end_time || "12:30 PM"}`
                                  : "09:30 AM – 12:30 PM"}
                              </td>
                              {perPage === 2 && (
                                <td className="px-2.5 py-1 text-right text-slate-600">
                                  {sub.room_no || "Exam Hall"}
                                </td>
                              )}
                            </tr>
                          ))}
                          {subjects.length === 0 && (
                            <tr>
                              <td colSpan={4} className="px-3 py-2 text-center text-slate-400">
                                No subjects configured. Add subjects or datesheet in Exams &amp; Results.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Footer: Instructions + Signatures */}
                    <div className="mt-3 flex flex-wrap items-end justify-between gap-4 border-t border-dashed border-slate-300 pt-2.5">
                      <div className="max-w-md text-[10px] text-slate-600 leading-snug">
                        <strong className="uppercase text-slate-800 block mb-0.5">
                          Important Instructions:
                        </strong>
                        {instructions}
                      </div>

                      <div className="flex items-end gap-6 ml-auto shrink-0 pt-3">
                        <div className="text-center">
                          <div className="w-24 border-t border-slate-600 pt-1 text-[9px] font-bold uppercase text-slate-700">
                            Exam Controller
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="w-28 border-t border-slate-800 pt-1 text-[9px] font-bold uppercase text-slate-900">
                            {settings?.authorized_signatory || "Principal / Head"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
