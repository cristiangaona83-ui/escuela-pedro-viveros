import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Award, Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { createClient } from "@/lib/supabase/server";
import { getCourseSubjectAverages } from "@/services/report-data";
import { isOctavoBasico } from "@/lib/pdf/academic-certificate-wording";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { DEFAULT_GRADING_CONFIG } from "@/config/grading";
import { LicenciaForm } from "@/features/reports/LicenciaForm";

export const metadata: Metadata = { title: "Licencia de Enseñanza Básica" };

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;

export default async function LicenciaCursoPage({
  params,
  searchParams,
}: {
  params: Promise<{ cursoId: string }>;
  searchParams: Promise<{ year?: string }>;
}) {
  const { cursoId } = await params;
  const { year } = await searchParams;
  if (!year) redirect("/plataforma/informes");

  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...ALLOWED_ROLES])) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Licencia de Enseñanza Básica</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para emitir licencias." />
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("level, letter").eq("id", cursoId).eq("academic_year_id", year).maybeSingle();
  if (!course || !isOctavoBasico(course.level)) notFound();

  const courseLabel = `${course.level} ${course.letter}`.trim();
  const reports = await getCourseSubjectAverages(cursoId, year, undefined, { excludeTalleres: true });
  const minimum = DEFAULT_GRADING_CONFIG.approvalMinimum;
  const students = reports.map((r) => {
    const failedSubjects = r.rows.filter((row) => row.average !== null && row.average < minimum).length;
    return {
      id: r.studentId,
      name: r.studentName,
      run: r.studentRun,
      average: r.generalAverage,
      failedSubjects,
      approved: r.generalAverage !== null && r.generalAverage >= minimum && failedSubjects === 0,
    };
  });
  // Hoy en Chile (YYYY-MM-DD), como fecha propuesta.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: `/plataforma/informes?year=${year}` },
          { label: `${courseLabel} — Licencia de Enseñanza Básica` },
        ]}
      />

      <div className="mt-2">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <Award className="h-6 w-6 text-brand-700" /> {courseLabel} — Licencia de Enseñanza Básica
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          Una hoja por estudiante, lista para imprimir en tamaño real (100 %). Quedan marcados quienes tienen su promedio y todas sus
          asignaturas con nota de aprobación; revisa que las calificaciones del año estén completas antes de imprimir.
        </p>
      </div>

      <div className="mt-6">
        {students.length === 0 ? (
          <Card>
            <CardBody>
              <EmptyState icon={Users} title="Sin estudiantes matriculados" description="Este curso no tiene matrícula activa para el año seleccionado." />
            </CardBody>
          </Card>
        ) : (
          <LicenciaForm key={`${cursoId}:${year}`} courseId={cursoId} academicYearId={year} defaultDate={today} students={students} />
        )}
      </div>
    </div>
  );
}
