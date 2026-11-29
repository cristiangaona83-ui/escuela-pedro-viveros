import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { HeartHandshake, Printer, Pencil, Eye, Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Tabs } from "@/components/ui/Tabs";
import { buttonClassName } from "@/components/ui/Button";
import { getPersonalityCourse, getPersonalityCourseReports, personalityProgress } from "@/services/personality";
import { currentSemester, parseSemester } from "@/config/personality";

export const metadata: Metadata = { title: "Informe de Desarrollo Personal y Social" };

export default async function PersonalityCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ cursoId: string }>;
  searchParams: Promise<{ year?: string; sem?: string }>;
}) {
  const { cursoId } = await params;
  const { year, sem } = await searchParams;
  if (!year) redirect("/plataforma/informes");
  const semester = parseSemester(sem) ?? currentSemester();

  const course = await getPersonalityCourse(cursoId, year);
  if (!course) notFound();
  if (!course.canRead) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Informe de Desarrollo Personal y Social</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="Solo puedes ver el curso del que eres Profesor(a) Jefe." />
        </div>
      </div>
    );
  }

  const reports = await getPersonalityCourseReports(cursoId, year, semester);

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: `/plataforma/informes?year=${year}` },
          { label: `${course.label} — Desarrollo Personal y Social` },
        ]}
      />

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <HeartHandshake className="h-6 w-6 text-brand-700" /> {course.label} — Desarrollo Personal y Social
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {reports.length} estudiante{reports.length === 1 ? "" : "s"} · {semester}° Semestre
          </p>
        </div>
        {reports.length > 0 && (
          <a
            href={`/plataforma/api/informes/personalidad/masivo?course_id=${cursoId}&year=${year}&sem=${semester}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClassName("primary", "sm")}
          >
            <Printer className="h-4 w-4" /> Imprimir todos
          </a>
        )}
      </div>

      <div className="mt-4">
        <Tabs
          basePath={`/plataforma/informes/personalidad/${cursoId}`}
          paramName="sem"
          tabs={[
            { key: "1", label: "1° Semestre" },
            { key: "2", label: "2° Semestre" },
          ]}
          active={String(semester)}
          extraParams={{ year }}
        />
      </div>

      <Card className="mt-6">
        <CardBody>
          {reports.length === 0 ? (
            <EmptyState icon={Users} title="Sin estudiantes matriculados" description="Este curso no tiene matrícula activa para el año seleccionado." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3">Estudiante</th>
                    <th className="py-2 pr-3">Indicadores</th>
                    <th className="py-2 pr-3">Observaciones</th>
                    <th className="py-2 pr-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => {
                    const p = personalityProgress(r);
                    return (
                      <tr key={r.studentId} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3 text-slate-800">{r.studentName}</td>
                        <td className="py-2 pr-3">
                          <Badge tone={p.filled === 0 ? "neutral" : p.filled >= p.total ? "success" : "warning"}>
                            {p.filled}/{p.total}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          {p.hasObservations ? <Badge tone="success">Con observaciones</Badge> : <span className="text-xs text-slate-400">—</span>}
                        </td>
                        <td className="py-2 pr-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {course.canWrite && (
                              <Link
                                href={`/plataforma/informes/personalidad/${cursoId}/${r.studentId}?year=${year}&sem=${semester}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Registrar
                              </Link>
                            )}
                            <a
                              href={`/plataforma/api/informes/personalidad?student_id=${r.studentId}&year=${year}&sem=${semester}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" /> Ver PDF
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
