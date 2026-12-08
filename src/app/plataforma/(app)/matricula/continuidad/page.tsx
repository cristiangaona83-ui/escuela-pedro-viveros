import type { Metadata } from "next";
import Link from "next/link";
import { Repeat, Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { EmptyState } from "@/components/ui/EmptyState";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, getCurrentAcademicYear, listAcademicYears } from "@/services/courses";
import { getContinuity, previousStudents } from "@/services/continuity";
import { runKey } from "@/lib/continuity";
import { createClient } from "@/lib/supabase/server";
import { formatRun } from "@/lib/utils";

export const metadata: Metadata = { title: "Continuidad" };

const ALLOWED_ROLES = ["director", "utp", "superadmin", "inspectoria_general", "administrativo"] as const;

export default async function ContinuidadPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...ALLOWED_ROLES])) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Continuidad</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para ver la continuidad." />
        </div>
      </div>
    );
  }

  // El año que se matricula: el elegido arriba si es posterior al vigente; si no, el siguiente.
  const [years, working, current] = await Promise.all([listAcademicYears(), getActiveAcademicYear(), getCurrentAcademicYear()]);
  const target = working && current && working.year > current.year ? working : years.find((y) => y.year === (current?.year ?? 0) + 1);
  const search = ((await searchParams).q ?? "").trim();

  const supabase = await createClient();
  const [{ byRun, previousYear }, { data: requests }] = await Promise.all([
    target ? getContinuity(target.id) : Promise.resolve({ byRun: new Map(), previousYear: null }),
    supabase.from("prematricula_requests").select("id, student_run, status").neq("status", "rechazada"),
  ]);
  const requestOf = new Map((requests ?? []).map((r) => [runKey(r.student_run), r.id]));

  const all = previousStudents(byRun);
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = !search
    ? all
    : all.filter((s) => plain(s.name).includes(plain(search)) || (runKey(search).length >= 3 && runKey(s.run).includes(runKey(search))));
  const enrolled = all.filter((s) => s.enrolledCourse).length;
  const graduating = all.filter((s) => s.graduates).length;
  const courses = [...new Set(shown.map((s) => s.previousCourse!))];

  // La ficha toma el año elegido arriba: hay que estar en el año que se matricula.
  const canEnrollHere = working?.id === target?.id;

  return (
    <div>
      <Breadcrumbs items={[{ label: "Matrícula", href: "/plataforma/matricula" }, { label: "Continuidad" }]} />
      <div className="mt-2 flex items-center gap-3">
        <Repeat className="h-6 w-6 text-brand-700" />
        <h1 className="text-2xl font-semibold text-slate-900">Continuidad {target?.year ?? ""}</h1>
      </div>
      <p className="mt-1 max-w-3xl text-justify text-sm text-slate-500">
        Estudiantes con matrícula activa en {previousYear ?? "el año anterior"} y el curso que les correspondería. Es una proyección: nadie queda matriculado hasta que
        se registre su ficha, y el año anterior no se modifica.
      </p>
      <p className="mt-2 text-sm text-slate-700">
        <strong>{all.length}</strong> estudiantes · <strong>{enrolled}</strong> ya matriculados · <strong>{all.length - enrolled - graduating}</strong> pendientes ·{" "}
        <strong>{graduating}</strong> egresan
      </p>
      {!canEnrollHere && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          Para matricular desde esta lista, elige <strong>{target?.year}</strong> en el selector de año de la barra superior.
        </p>
      )}

      <form method="get" className="mt-4">
        <input
          type="search"
          name="q"
          defaultValue={search}
          placeholder="Buscar por nombre o RUN y presionar Enter…"
          aria-label="Buscar estudiantes"
          className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </form>

      {shown.length === 0 && (
        <div className="mt-4">
          <EmptyState icon={Users} title="Sin estudiantes" description="No hay estudiantes que coincidan." />
        </div>
      )}

      {courses.map((course) => (
        <section key={course} className="mt-5">
          <h2 className="text-base font-semibold text-slate-900">{course}</h2>
          <Card className="mt-2">
            <CardBody>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="w-[44%] py-2 pr-3">Estudiante</th>
                      <th className="w-[28%] py-2 pr-3">Curso {target?.year}</th>
                      <th className="w-[28%] py-2">Matrícula</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.filter((s) => s.previousCourse === course).map((s) => (
                      <tr key={s.studentId} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">
                          <p className="font-medium text-slate-800">{s.name}</p>
                          <p className="text-xs text-slate-400">{formatRun(s.run)}</p>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">
                          {s.graduates ? "Egresa" : s.projectedLevel}
                          {!s.graduates && s.basis !== "promovido" && <span className="ml-1 text-xs text-slate-400">({s.basis})</span>}
                          {s.pendingResolution && <span className="mt-0.5 block text-xs font-medium text-amber-700">Promoción pendiente de resolución</span>}
                        </td>
                        <td className="py-2">
                          {s.enrolledCourse ? (
                            <Badge tone="success">Matriculado en {s.enrolledCourse}</Badge>
                          ) : s.graduates ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : requestOf.has(runKey(s.run)) ? (
                            <Link href={`/plataforma/matricula/prematricula/${requestOf.get(runKey(s.run))}`} className="text-xs font-medium text-brand-700 hover:underline">
                              Tiene pre-matrícula: revisar
                            </Link>
                          ) : canEnrollHere ? (
                            <Link href={`/plataforma/matricula/nueva?student=${s.studentId}`} className="text-xs font-medium text-brand-700 hover:underline">
                              Matricular
                            </Link>
                          ) : (
                            <span className="text-xs text-slate-400">Pendiente</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        </section>
      ))}
    </div>
  );
}
