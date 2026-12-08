import type { Metadata } from "next";
import Link from "next/link";
import { FolderCheck, Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { listAcademicYears } from "@/services/courses";
import { DOCUMENT_ROLES, getDocumentationTracking, type TrackingRow } from "@/services/enrollment-documents";
import { commitmentsTemplate } from "@/config/enrollment-documents";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Seguimiento de documentación" };

const INDICATORS: { key: string; label: string; test: (r: TrackingRow) => boolean }[] = [
  { key: "ficha", label: "Fichas pendientes de firma", test: (r) => !r.documents.ficha.signed },
  { key: "compromisos", label: "Compromisos pendientes de firma", test: (r) => !r.documents.compromisos.signed },
  { key: "imagenes", label: "Imágenes sin respuesta", test: (r) => !r.recorded.image_internal || !r.recorded.image_public },
  { key: "salidas", label: "Salidas sin respuesta", test: (r) => !r.recorded.outings },
  { key: "religion", label: "Religión sin respuesta", test: (r) => !r.recorded.religion },
  { key: "reglamento", label: "Reglamento sin entregar", test: (r) => r.recorded.regulation_delivery !== "impresa" && r.recorded.regulation_delivery !== "digital" },
  { key: "firmados", label: "Ambos firmados", test: (r) => r.documents.ficha.signed && r.documents.compromisos.signed },
  { key: "archivados", label: "Ambos archivados", test: (r) => r.documents.ficha.archived && r.documents.compromisos.archived },
  { key: "digitalizados", label: "Ambos digitalizados", test: (r) => r.documents.ficha.scanned && r.documents.compromisos.scanned },
];

function DocumentState({ state }: { state: TrackingRow["documents"]["ficha"] }) {
  const label = state.archived ? "Archivado" : state.signed ? "Firmado" : state.generated ? "Pendiente de firma" : "Sin generar";
  const tone = state.signed ? "success" : state.generated ? "warning" : "neutral";
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Badge tone={tone}>{label}</Badge>
      {state.scanned && <Badge tone="brand">Digitalizado</Badge>}
    </span>
  );
}

export default async function DocumentationTrackingPage({ searchParams }: { searchParams: Promise<{ anio?: string; curso?: string; ver?: string; q?: string }> }) {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...DOCUMENT_ROLES])) {
    return <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para ver la documentación de matrícula." />;
  }

  const { anio, curso, ver, q } = await searchParams;
  const years = (await listAcademicYears()).filter((y) => commitmentsTemplate(y.year));
  const year = years.find((y) => y.id === anio) ?? years.sort((a, b) => b.year - a.year)[0];
  if (!year) return <EmptyState icon={FolderCheck} title="Sin año con documentación" description="No hay un año académico con documento de compromisos." />;

  const rows = await getDocumentationTracking(year.id);
  const courses = [...new Map(rows.map((r) => [r.courseId, r.course])).entries()];
  const inCourse = curso ? rows.filter((r) => r.courseId === curso) : rows;
  const indicator = INDICATORS.find((i) => i.key === ver);
  const search = (q ?? "").trim().toLocaleLowerCase("es");
  const visible = inCourse.filter((r) => (!indicator || indicator.test(r)) && (!search || r.name.toLocaleLowerCase("es").includes(search)));

  const href = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ anio: year.id, curso, ver, q, ...changes })) if (value) params.set(key, value);
    return `/plataforma/matricula/documentacion?${params}`;
  };

  return (
    <div>
      <Breadcrumbs items={[{ label: "Matrícula", href: "/plataforma/matricula" }, { label: "Documentación" }]} />
      <div className="mt-2 flex items-center gap-3">
        <FolderCheck className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Documentación de matrícula {year.year}</h1>
          <p className="text-sm text-slate-500">Estado de firmas, respuestas y archivo de cada matrícula activa.</p>
        </div>
      </div>

      <form className="mt-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="anio" value={year.id} />
        {ver && <input type="hidden" name="ver" value={ver} />}
        <label className="text-xs font-medium text-slate-500">
          Curso
          <select name="curso" defaultValue={curso ?? ""} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800">
            <option value="">Todos</option>
            {courses.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-500">
          Estudiante
          <input name="q" defaultValue={q ?? ""} placeholder="Nombre o apellido" className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800" />
        </label>
        <button type="submit" className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800">Filtrar</button>
      </form>

      <div className="mt-5 grid gap-3 grid-cols-2 md:grid-cols-5">
        <Link href={href({ ver: undefined })} className={cn("rounded-xl border bg-white p-3", !indicator ? "border-brand-600" : "border-slate-200")}>
          <p className="text-2xl font-semibold text-slate-900">{inCourse.length}</p>
          <p className="text-xs text-slate-500">Estudiantes matriculados</p>
        </Link>
        {INDICATORS.map((i) => (
          <Link key={i.key} href={href({ ver: i.key })} className={cn("rounded-xl border bg-white p-3", ver === i.key ? "border-brand-600" : "border-slate-200")}>
            <p className="text-2xl font-semibold text-slate-900">{inCourse.filter(i.test).length}</p>
            <p className="text-xs text-slate-500">{i.label}</p>
          </Link>
        ))}
      </div>

      <Card className="mt-6">
        <CardBody>
          {visible.length === 0 ? (
            <EmptyState icon={Users} title="Sin resultados" description={rows.length === 0 ? `Aún no hay matrículas confirmadas en ${year.year}.` : "Nadie cumple este filtro."} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3">Estudiante</th>
                    <th className="py-2 pr-3">Curso</th>
                    <th className="py-2 pr-3">Ficha</th>
                    <th className="py-2 pr-3">Compromisos</th>
                    <th className="py-2 pr-3">Documentación</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.enrollmentId} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3 font-medium text-slate-800">{r.name}</td>
                      <td className="py-2 pr-3 text-slate-600">{r.course}</td>
                      <td className="py-2 pr-3"><DocumentState state={r.documents.ficha} /></td>
                      <td className="py-2 pr-3"><DocumentState state={r.documents.compromisos} /></td>
                      <td className="py-2 pr-3">
                        <Link href={`/plataforma/matricula/documentacion/${r.enrollmentId}`} className="text-xs font-medium text-brand-700 hover:underline">
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
