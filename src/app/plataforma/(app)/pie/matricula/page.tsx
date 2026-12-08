import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeartHandshake } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Card, CardBody } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { PieStatusSelect } from "@/features/pie/PieStatusSelect";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, listAcademicYears } from "@/services/courses";
import { listPieEnrollments } from "@/services/pie-status";
import { PIE_COORDINATION_ROLES, PIE_FROM_YEAR, PIE_OPTIONS, pieBackgroundText } from "@/lib/pie";
import { SUPPORT_OPTIONS } from "@/lib/matricula";

export const metadata: Metadata = { title: "PIE · Matrículas" };

export default async function PieMatriculaPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; curso?: string; situacion?: string; apoyos?: string }>;
}) {
  const session = await getSessionContext();
  if (!canWrite(session?.roles ?? [], PIE_COORDINATION_ROLES)) redirect("/plataforma/dashboard");

  const { anio, curso, situacion, apoyos } = await searchParams;
  const [allYears, working] = await Promise.all([listAcademicYears(), getActiveAcademicYear()]);
  const years = allYears.filter((y) => y.year >= PIE_FROM_YEAR).sort((a, b) => a.year - b.year);
  const year = years.find((y) => String(y.year) === anio) ?? years.find((y) => y.id === working?.id) ?? years[0];
  const rows = year ? await listPieEnrollments(year.id) : [];

  const courses = [...new Map((rows ?? []).map((r) => [r.courseId, r.course])).entries()];
  const inScope = (rows ?? []).filter((r) => (!curso || r.courseId === curso) && (!apoyos || r.support === "si" || r.support === "verificar"));
  const visible = inScope.filter((r) => !situacion || r.status === situacion);
  const supportLabel = (value: string) => SUPPORT_OPTIONS.find((o) => o.value === value)?.label ?? "Sin respuesta";

  return (
    <div>
      <Breadcrumbs items={[{ label: "PIE", href: "/plataforma/pie" }, { label: "Matrículas" }]} />
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">Situación PIE de las matrículas {year?.year}</h1>
      <p className="mt-1 text-sm text-slate-500">
        Estudiantes con matrícula activa. El antecedente del año anterior es solo referencia: confirma la situación de cada año.
      </p>

      <Card className="mt-6">
        <CardBody>
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto_auto] lg:items-center">
            <Select name="anio" aria-label="Año escolar" defaultValue={year ? String(year.year) : ""}>
              {years.map((y) => (
                <option key={y.id} value={y.year}>Año escolar {y.year}</option>
              ))}
            </Select>
            <Select name="curso" aria-label="Curso" defaultValue={curso ?? ""}>
              <option value="">Todos los cursos</option>
              {courses.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </Select>
            <Select name="situacion" aria-label="Situación PIE" defaultValue={situacion ?? ""}>
              <option value="">Todas las situaciones</option>
              {PIE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" name="apoyos" value="1" defaultChecked={Boolean(apoyos)} className="h-4 w-4" />
              Requiere apoyos
            </label>
            <button type="submit" className="h-11 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-600 hover:bg-slate-50">
              Filtrar
            </button>
          </form>

          <p className="mt-4 text-sm text-slate-600">
            {PIE_OPTIONS.map((o) => `${o.label.replace(".", "")}: ${inScope.filter((r) => r.status === o.value).length}`).join(" · ")}
          </p>

          {rows === null ? (
            <p className="mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">No se pudo cargar la nómina. Vuelve a intentarlo.</p>
          ) : visible.length === 0 ? (
            <EmptyState icon={HeartHandshake} title="Sin estudiantes" description="No hay matrículas activas que coincidan con los filtros." />
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {visible.map((r) => (
                <li key={r.enrollmentId} className="grid gap-2 py-3 md:grid-cols-[1fr_360px] md:items-center">
                  <div>
                    <Link href={`/plataforma/estudiantes/${r.studentId}`} className="text-sm font-medium text-slate-800 hover:underline">
                      {r.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {r.course} · Coordinación de apoyos: {supportLabel(r.support)} · {pieBackgroundText(r.background, year!.year)}
                    </p>
                  </div>
                  <PieStatusSelect key={`${r.enrollmentId}-${r.status}`} enrollmentId={r.enrollmentId} status={r.status} label={`Situación PIE de ${r.name}`} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
