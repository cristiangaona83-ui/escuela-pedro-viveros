import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HeartHandshake, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { getPersonalityCourse, getPersonalityCourseReports } from "@/services/personality";
import { currentSemester, parseSemester } from "@/config/personality";
import { PersonalityReportForm } from "@/features/personality/PersonalityReportForm";

export const metadata: Metadata = { title: "Registrar Informe de Desarrollo Personal y Social" };

export default async function PersonalityStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ cursoId: string; studentId: string }>;
  searchParams: Promise<{ year?: string; sem?: string }>;
}) {
  const { cursoId, studentId } = await params;
  const { year, sem } = await searchParams;
  if (!year) redirect("/plataforma/informes");
  const semester = parseSemester(sem) ?? currentSemester();

  const course = await getPersonalityCourse(cursoId, year);
  if (!course) notFound();
  if (!course.canWrite) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Registrar informe</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="Este informe lo registran el/la Profesor(a) Jefe del curso, UTP o Dirección." />
        </div>
      </div>
    );
  }

  const report = (await getPersonalityCourseReports(cursoId, year, semester)).find((r) => r.studentId === studentId);
  if (!report) notFound();

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: `/plataforma/informes?year=${year}` },
          { label: `${course.label} — Desarrollo Personal y Social`, href: `/plataforma/informes/personalidad/${cursoId}?year=${year}&sem=${semester}` },
          { label: report.studentName },
        ]}
      />

      <div className="mt-2 flex items-center gap-3">
        <HeartHandshake className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{report.studentName}</h1>
          <p className="text-sm text-slate-500">
            {report.courseLabel} · Informe de Desarrollo Personal y Social · {report.year}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <PersonalityReportForm
          key={`${report.studentId}:${year}:${semester}`}
          studentId={report.studentId}
          academicYearId={year}
          courseId={cursoId}
          semester={semester}
          initialRatings={report.ratings}
          initialObservations={report.observations ?? ""}
        />
      </div>
    </div>
  );
}
