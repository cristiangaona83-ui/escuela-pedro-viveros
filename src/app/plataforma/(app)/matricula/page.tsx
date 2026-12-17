import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardSignature, UserPlus, Inbox, FileText, FolderCheck, Users, ArrowRight, Folder, ChevronRight } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { StatCard } from "@/components/ui/StatCard";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, levelSortIndex, listCourseOptions } from "@/services/courses";
import { formatDate, formatRun } from "@/lib/utils";
import { EnrollmentReadiness } from "@/features/matricula/EnrollmentReadiness";
import { DeleteEnrollmentButton } from "@/features/matricula/DeleteEnrollmentButton";
import { EnrollmentCertificateButton } from "@/features/matricula/EnrollmentCertificateButton";
import { commitmentsTemplate } from "@/config/enrollment-documents";
import { ENROLLMENT_ADMIN_ROLES, ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

export const metadata: Metadata = { title: "Matrícula" };

export default async function MatriculaPage() {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, ENROLLMENT_ROLES)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Matrícula</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para ver el módulo de matrícula." />
        </div>
      </div>
    );
  }

  // Convivencia y PIE matriculan, pero no eliminan matrículas ni emiten certificados.
  const canAdmin = canWrite(session.roles, ENROLLMENT_ADMIN_ROLES);

  const supabase = await createClient();
  const year = await getActiveAcademicYear();

  const [{ data: recent }, { count: activeCount }, { count: pendingCount }, yearCourses] = await Promise.all([
    year
      ? supabase
          .from("enrollments")
          .select("id, student_id, status, enrolled_at, enrollment_number, admission_condition, students(first_names, last_names, run), courses(level, letter)")
          .eq("academic_year_id", year.id)
          .limit(2000)
      : Promise.resolve({ data: [] }),
    year
      ? supabase.from("enrollments").select("id", { count: "exact", head: true }).eq("academic_year_id", year.id).eq("status", "activa")
      : Promise.resolve({ count: 0 }),
    supabase.from("prematricula_requests").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
    year ? listCourseOptions(year.id) : Promise.resolve([]),
  ]);

  type Row = {
    id: string;
    student_id: string;
    status: string;
    enrolled_at: string;
    enrollment_number: string | null;
    admission_condition: string | null;
    students: { first_names: string; last_names: string; run: string } | null;
    courses: { level: string; letter: string } | null;
  };
  const rows = (recent ?? []) as unknown as Row[];

  // Carpetas por curso (en el orden de los niveles); dentro de cada una, los estudiantes por apellido.
  const byCourse = new Map<string, { level: string; letter: string; label: string; rows: Row[] }>();
  // Todos los cursos del año tienen su carpeta, aunque todavía no tengan estudiantes matriculados.
  for (const c of yearCourses) {
    const label = `${c.level} ${c.letter}`.trim();
    byCourse.set(label, { level: c.level, letter: c.letter, label, rows: [] });
  }
  for (const r of rows) {
    const level = r.courses?.level ?? "";
    const letter = r.courses?.letter ?? "";
    const label = r.courses ? `${level} ${letter}`.trim() : "Sin curso";
    const group = byCourse.get(label) ?? { level, letter, label, rows: [] };
    group.rows.push(r);
    byCourse.set(label, group);
  }
  const folders = [...byCourse.values()]
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"))
    .map((g) => ({
      ...g,
      rows: g.rows.sort((a, b) => (a.students?.last_names ?? "").localeCompare(b.students?.last_names ?? "", "es") || (a.students?.first_names ?? "").localeCompare(b.students?.first_names ?? "", "es")),
    }));

  return (
    <div>
      <Breadcrumbs items={[{ label: "Inspectoría General" }, { label: "Matrícula" }]} />
      <div className="mt-2 flex items-center gap-3">
        <ClipboardSignature className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Matrícula {year?.year ?? ""}</h1>
          <p className="text-sm text-slate-500">Registro de matrículas y pre-matrícula en línea. Cambia el año con el selector de la barra superior.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <StatCard icon={Users} label={`Matriculados ${year?.year ?? ""}`} value={activeCount ?? 0} />
        <StatCard icon={Inbox} label="Pre-matrículas por revisar" value={pendingCount ?? 0} />
      </div>

      <EnrollmentReadiness />

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link href="/plataforma/matricula/nueva">
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardBody className="space-y-2">
              <UserPlus className="h-6 w-6 text-brand-700" />
              <h2 className="font-semibold text-slate-900">Nueva matrícula</h2>
              <p className="text-sm text-slate-500">Ficha en 3 pasos: estudiante, apoderados, retiro y constancias. Crea la ficha y la matrícula de una vez.</p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">Matricular <ArrowRight className="h-3.5 w-3.5" /></span>
            </CardBody>
          </Card>
        </Link>
        <Link href="/plataforma/matricula/prematricula">
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardBody className="space-y-2">
              <Inbox className="h-6 w-6 text-brand-700" />
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                Pre-matrícula en línea {(pendingCount ?? 0) > 0 && <Badge tone="warning">{pendingCount}</Badge>}
              </h2>
              <p className="text-sm text-slate-500">Genera el enlace para que las familias completen la ficha y revisa las solicitudes recibidas.</p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">Abrir <ArrowRight className="h-3.5 w-3.5" /></span>
            </CardBody>
          </Card>
        </Link>
        <Link href="/plataforma/matricula/documentacion">
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardBody className="space-y-2">
              <FolderCheck className="h-6 w-6 text-brand-700" />
              <h2 className="font-semibold text-slate-900">Documentación y firmas</h2>
              <p className="text-sm text-slate-500">Compromisos y autorizaciones: imprimir, registrar firmas y ver lo pendiente por curso.</p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">Abrir <ArrowRight className="h-3.5 w-3.5" /></span>
            </CardBody>
          </Card>
        </Link>
        <a href="/plataforma/api/matricula/ficha?blank=1" target="_blank" rel="noopener noreferrer">
          <Card className="h-full transition-shadow hover:shadow-md">
            <CardBody className="space-y-2">
              <FileText className="h-6 w-6 text-brand-700" />
              <h2 className="font-semibold text-slate-900">Ficha en blanco (PDF)</h2>
              <p className="text-sm text-slate-500">La ficha de matrícula para imprimir y completar a mano, de contingencia o para atención en mesón.</p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">Descargar <ArrowRight className="h-3.5 w-3.5" /></span>
            </CardBody>
          </Card>
        </a>
      </div>

      <h2 className="mt-8 text-lg font-semibold text-slate-900">Matriculados por curso</h2>
      <p className="mt-1 text-sm text-slate-500">Cada curso es una carpeta: ábrela para ver a sus estudiantes.</p>
      {folders.length === 0 ? (
        <Card className="mt-3">
          <CardBody>
            <EmptyState icon={Users} title="Aún no hay matrículas en este año" description="Registra la primera con «Nueva matrícula», desde una pre-matrícula o desde la lista de continuidad." />
          </CardBody>
        </Card>
      ) : (
        <div className="mt-3 space-y-3">
          {folders.map((g) => (
            <details key={g.label} className="group rounded-xl border border-slate-200 bg-white">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" aria-hidden />
                <Folder className="h-5 w-5 text-brand-700" aria-hidden />
                <span className="font-semibold text-slate-900">{g.label}</span>
                <Badge tone={g.rows.length === 0 ? "neutral" : "brand"}>{g.rows.length === 0 ? "Sin matriculados" : `${g.rows.length} ${g.rows.length === 1 ? "estudiante" : "estudiantes"}`}</Badge>
              </summary>
              {g.rows.length === 0 ? (
                <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">Aún no hay estudiantes matriculados en este curso.</p>
              ) : (
              <div className="overflow-x-auto border-t border-slate-100 px-4 pb-3">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="py-2 pr-3">Estudiante</th>
                      <th className="py-2 pr-3">Tipo</th>
                      <th className="py-2 pr-3">Folio</th>
                      <th className="py-2 pr-3">Fecha</th>
                      <th className="py-2 pr-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r) => (
                      <tr key={r.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">
                          <Link href={`/plataforma/estudiantes/${r.student_id}`} className="font-medium text-slate-800 hover:text-brand-700">
                            {r.students ? `${r.students.last_names}, ${r.students.first_names}` : "—"}
                          </Link>
                          <span className="ml-2 text-xs text-slate-400">{formatRun(r.students?.run)}</span>
                          {r.status !== "activa" && <Badge tone="neutral" className="ml-2">{r.status === "retirada" ? "Retirado" : r.status === "trasladada" ? "Trasladado" : r.status}</Badge>}
                        </td>
                        <td className="py-2 pr-3 text-slate-600">{r.admission_condition ?? "—"}</td>
                        <td className="py-2 pr-3 text-xs text-slate-500">{r.enrollment_number ?? "—"}</td>
                        <td className="py-2 pr-3 text-slate-600">{formatDate(r.enrolled_at)}</td>
                        <td className="py-2 pr-3">
                          <span className="flex flex-wrap gap-3 text-xs font-medium text-brand-700">
                            <Link href={`/plataforma/matricula/documentacion/${r.id}`} className="hover:underline">
                              Documentación
                            </Link>
                            <a
                              href={
                                commitmentsTemplate(year?.year)
                                  ? `/plataforma/api/matricula/documentos?enrollment=${r.id}&doc=completo`
                                  : `/plataforma/api/matricula/ficha?student_id=${r.student_id}&year=${year?.id}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              Imprimir
                            </a>
                            {canAdmin && r.status === "activa" && <EnrollmentCertificateButton enrollmentId={r.id} />}
                            {canAdmin && (
                              <DeleteEnrollmentButton
                                enrollmentId={r.id}
                                studentName={r.students ? `${r.students.first_names} ${r.students.last_names}` : "este estudiante"}
                                courseLabel={g.label}
                              />
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
