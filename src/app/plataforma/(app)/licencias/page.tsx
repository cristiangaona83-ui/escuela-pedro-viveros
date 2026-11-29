import type { Metadata } from "next";
import { GraduationCap, Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Tabs } from "@/components/ui/Tabs";
import { createClient } from "@/lib/supabase/server";
import { getActiveAcademicYear } from "@/services/courses";
import { getCourseSubjectAverages } from "@/services/report-data";
import { isOctavoBasico } from "@/lib/pdf/academic-certificate-wording";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { DEFAULT_GRADING_CONFIG } from "@/config/grading";
import { LicenciaForm } from "@/features/reports/LicenciaForm";

export const metadata: Metadata = { title: "Licencias" };

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;

/**
 * Licencias: entrada propia del menú, aparte de Informes. Hoy contiene la
 * Licencia de Enseñanza Básica: muestra directamente la nómina de 8° Básico del
 * año de trabajo (selector de la barra superior) para descargar o imprimir.
 */
export default async function LicenciasPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const { curso } = await searchParams;

  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...ALLOWED_ROLES])) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Licencias</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para emitir licencias." />
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const year = await getActiveAcademicYear();
  const { data } = year
    ? await supabase.from("courses").select("id, level, letter").eq("academic_year_id", year.id).eq("active", true)
    : { data: [] };
  const courses = (data ?? [])
    .filter((c) => isOctavoBasico(c.level))
    .sort((a, b) => a.letter.localeCompare(b.letter))
    .map((c) => ({ id: c.id, label: `${c.level} ${c.letter}`.trim() }));
  const course = courses.find((c) => c.id === curso) ?? courses[0];

  const minimum = DEFAULT_GRADING_CONFIG.approvalMinimum;
  const reports = year && course ? await getCourseSubjectAverages(course.id, year.id, undefined, { excludeTalleres: true }) : [];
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
      <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
        <GraduationCap className="h-6 w-6 text-brand-700" /> Licencias
      </h1>
      <h2 className="mt-6 text-lg font-semibold text-slate-900">Licencia de Enseñanza Básica — 8° Básico</h2>
      <p className="mt-1 max-w-3xl text-sm text-slate-500">
        {year ? `Año escolar ${year.year}. ` : ""}Una hoja por estudiante; imprime en tamaño real (100 %). Quedan marcados quienes tienen su
        promedio y todas sus asignaturas con nota de aprobación: revisa que las calificaciones del año estén completas.
      </p>

      {courses.length > 1 && course && (
        <div className="mt-4">
          <Tabs basePath="/plataforma/licencias" paramName="curso" tabs={courses.map((c) => ({ key: c.id, label: c.label }))} active={course.id} />
        </div>
      )}

      <div className="mt-6">
        {!year || !course || students.length === 0 ? (
          <Card>
            <CardBody>
              <EmptyState
                icon={Users}
                title={course ? "Sin estudiantes matriculados" : "Sin curso de 8° Básico"}
                description={
                  course
                    ? `${course.label} no tiene matrícula activa este año.`
                    : "No hay un 8° Básico activo en el año seleccionado. Puedes cambiar de año en la barra superior."
                }
              />
            </CardBody>
          </Card>
        ) : (
          <LicenciaForm key={`${course.id}:${year.id}`} courseId={course.id} academicYearId={year.id} defaultDate={today} students={students} />
        )}
      </div>
    </div>
  );
}
