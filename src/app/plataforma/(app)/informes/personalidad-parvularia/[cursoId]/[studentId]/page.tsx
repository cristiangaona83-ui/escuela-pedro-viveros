import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HeartHandshake, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { getEarlyCourse, getEarlyCourseReports } from "@/services/early-personality";
import { EARLY_LEVEL_LABEL, parseEarlyPeriod } from "@/config/early-personality";
import { currentSemester } from "@/config/personality";
import { ageLabel } from "@/lib/parvularia";
import { EarlyReportForm } from "@/features/early-personality/EarlyReportForm";

export const metadata: Metadata = { title: "Registrar Informe de Personalidad" };

export default async function EarlyStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ cursoId: string; studentId: string }>;
  searchParams: Promise<{ year?: string; periodo?: string }>;
}) {
  const { cursoId, studentId } = await params;
  const { year, periodo } = await searchParams;
  if (!year) redirect("/plataforma/informes?nivel=prebasica");
  const period = parseEarlyPeriod(periodo) ?? (`sem${currentSemester()}` as const);

  const course = await getEarlyCourse(cursoId, year);
  if (!course) notFound();
  if (!course.canWrite) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Registrar informe</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="Este informe lo registran la educadora a cargo del curso, UTP o Dirección." />
        </div>
      </div>
    );
  }

  const report = (await getEarlyCourseReports(cursoId, year, period)).find((r) => r.studentId === studentId);
  if (!report) notFound();

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: `/plataforma/informes?nivel=prebasica&year=${year}` },
          { label: `${course.label} — Informe de Personalidad`, href: `/plataforma/informes/personalidad-parvularia/${cursoId}?year=${year}&periodo=${period}` },
          { label: report.studentName },
        ]}
      />

      <div className="mt-2 flex items-center gap-3">
        <HeartHandshake className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{report.studentName}</h1>
          <p className="text-sm text-slate-500">
            {report.courseLabel} · {EARLY_LEVEL_LABEL[report.level]} · {report.year}
            {report.birthDate ? ` · ${ageLabel(report.birthDate)}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <EarlyReportForm
          key={`${report.studentId}:${year}:${period}`}
          studentId={report.studentId}
          academicYearId={year}
          courseId={cursoId}
          period={period}
          sections={report.sections}
          record={report.record}
        />
      </div>
    </div>
  );
}
