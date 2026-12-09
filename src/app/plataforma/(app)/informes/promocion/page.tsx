import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, listAcademicYears } from "@/services/courses";
import { getCoursePromotion, getRegulations, listBasicCourses, type PromotionRow } from "@/services/promotion";
import {
  FOLLOW_UP,
  PROMOTION_ACCESS_ROLES,
  PROMOTION_CONFIRM_ROLES,
  PROMOTION_DIRECTOR_ROLES,
  DEFAULT_REFS,
  PROMOTION_FROM_YEAR,
  PROMOTION_MANAGER_ROLES,
  REASON_LABEL,
  SITUATION_LABEL,
  formatAttendance,
  type FollowUpColor,
} from "@/lib/promotion";
import { ReportPdfButton } from "@/features/promotion/CaseActions";
import { RegulationManager } from "@/features/promotion/RegulationManager";
import { PromotionTextsForm } from "@/features/promotion/PromotionTextsForm";
import { getPromotionTexts } from "@/services/school-config";
import { getFollowUpCounts } from "@/services/pedagogical-support";

/** Desde este año el panel se usa durante todo el año como seguimiento preventivo. */
const PREVENTIVE_FROM_YEAR = 2027;

export const metadata: Metadata = { title: "Análisis de Promoción Escolar" };

const COLOR: Record<FollowUpColor, string> = {
  verde: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amarillo: "bg-yellow-50 text-yellow-800 ring-yellow-300",
  naranjo: "bg-orange-50 text-orange-800 ring-orange-300",
  rojo: "bg-red-50 text-red-700 ring-red-200",
  azul: "bg-sky-50 text-sky-800 ring-sky-200",
};
const PRIORITY: Record<FollowUpColor, number> = { rojo: 0, amarillo: 1, naranjo: 2, azul: 3, verde: 4 };

const planPending = (r: PromotionRow) =>
  Boolean(r.closure) && r.case?.report_mode !== "externo" && !(r.accompaniment?.plan.objetivos?.trim() || r.accompaniment?.plan.acciones?.trim());
const inAlert = (r: PromotionRow) => r.evaluation.attendance === "bajo" || r.facts.failed.length > 0;

const STATE_FILTER: Record<string, { label: string; test: (r: PromotionRow) => boolean }> = {
  requiere: { label: "Requieren análisis, sin abrir", test: (r) => !r.closure && r.evaluation.reasons.length > 0 && !r.result },
  verificar: { label: "Registrados sin respaldo", test: (r) => r.state === "verificar_respaldo" },
  pendiente: { label: "Con análisis pendiente de resolución", test: (r) => Boolean(r.closure) && r.closure!.status !== "resuelto" },
  resuelto: { label: "Con resolución fundada", test: (r) => r.closure?.status === "resuelto" },
  alerta: { label: "En alerta (asistencia o asignaturas)", test: inAlert },
  cumple: { label: "Cumplen requisitos", test: (r) => r.evaluation.academic === "cumple" && r.evaluation.attendance === "cumple" && !r.closure },
};

export default async function PromocionPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; curso?: string; asistencia?: string; academica?: string; estado?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, PROMOTION_ACCESS_ROLES)) {
    return <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para consultar la promoción escolar." />;
  }

  const [years, active] = await Promise.all([listAcademicYears(), getActiveAcademicYear()]);
  const eligible = years.filter((y) => y.year >= PROMOTION_FROM_YEAR);
  const selected = eligible.find((y) => y.id === sp.year) ?? eligible.find((y) => y.id === active?.id) ?? eligible[0];
  if (!selected) return <EmptyState icon={Users} title="Sin año académico" description="No hay años académicos desde 2026." />;

  const preventive = selected.year >= PREVENTIVE_FROM_YEAR;
  const header = (
    <>
      <Breadcrumbs items={[{ label: "Informes", href: "/plataforma/informes" }, { label: "Promoción escolar" }]} />
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">
        {preventive ? "Seguimiento preventivo de trayectorias educativas" : "Análisis de Promoción Escolar – Decreto N.º 67/2018"}
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        1° a 8° Básico, año {selected.year}. Prekínder y Kínder no se rigen por calificaciones ni por el 85% de asistencia.
        {preventive && " Las alertas usan las notas y la asistencia registradas a la fecha."}
      </p>
    </>
  );

  // Quienes colaboran ven solo los casos en que participan, sin antecedentes reservados.
  if (!canWrite(session.roles, PROMOTION_MANAGER_ROLES)) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("promotion_cases_for_me", { p_year_id: selected.id });
    if (error) throw new Error(`No se pudieron leer los casos: ${error.message}`);
    return (
      <div>
        {header}
        <Card className="mt-6">
          <CardBody>
            {!data?.length ? (
              <EmptyState icon={Users} title="Sin casos" description="No tienes estudiantes con análisis de promoción en los que colaborar." />
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {data.map((c) => (
                  <li key={c.case_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-slate-800">
                      {c.last_names} {c.first_names} · {c.course_level} {c.course_letter}
                      <span className="block text-xs text-slate-500">{c.reasons.map((r) => REASON_LABEL[r]).join(" · ")}</span>
                    </span>
                    <Link href={`/plataforma/informes/promocion/${c.student_id}?year=${selected.id}`} className="text-xs font-medium text-brand-700 hover:underline">
                      Colaborar
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  const [courses, regulations, texts] = await Promise.all([listBasicCourses(selected.id), getRegulations(), getPromotionTexts()]);
  const canEditTexts = canWrite(session.roles, PROMOTION_CONFIRM_ROLES);
  const [grouped, followUpCount] = await Promise.all([
    Promise.all(courses.map((c) => getCoursePromotion(c.id, selected.id, selected.year))),
    getFollowUpCounts(selected.year),
  ]);
  const rows = grouped.flat();
  const unattended = (r: PromotionRow) => inAlert(r) && !followUpCount.has(r.studentId);

  const count = (test: (r: PromotionRow) => boolean) => rows.filter(test).length;
  const low = (r: PromotionRow) => r.evaluation.attendance === "bajo";
  const failing = (r: PromotionRow) => r.evaluation.academic === "no_cumple";
  const indicators: [string, number][] = [
    ...(preventive
      ? ([
          ["En alerta temprana", count(inAlert)],
          ["En alerta sin seguimiento registrado", count(unattended)],
        ] as [string, number][])
      : []),
    ["Estudiantes analizados", rows.length],
    ["Cumplen los requisitos", count(STATE_FILTER.cumple.test)],
    ["Asistencia bajo 85%", count(low)],
    ["No cumplen requisitos académicos", count(failing)],
    ["Ambas condiciones", count((r) => low(r) && failing(r))],
    ["Derivados a análisis", count((r) => Boolean(r.closure))],
    ["Pendientes de resolución", count(STATE_FILTER.pendiente.test)],
    ["Promociones autorizadas", count((r) => r.closure?.status === "resuelto" && r.closure.decision === "promovido")],
    ["Repitencias resueltas", count((r) => r.closure?.status === "resuelto" && r.closure.decision === "repitente")],
    ["Informes individuales pendientes", count((r) => Boolean(r.closure) && !r.hasReport)],
    ["Acompañamientos pendientes", count(planPending)],
    ["Registrados sin respaldo (verificar)", count(STATE_FILTER.verificar.test)],
  ];

  const filtered = rows
    .filter((r) => !sp.curso || r.courseId === sp.curso)
    .filter((r) => !sp.asistencia || r.evaluation.attendance === sp.asistencia)
    .filter((r) => !sp.academica || r.evaluation.academic === sp.academica)
    .filter((r) => !sp.estado || !STATE_FILTER[sp.estado] || STATE_FILTER[sp.estado].test(r))
    .sort((a, b) =>
      preventive ? Number(unattended(b)) - Number(unattended(a)) || Number(inAlert(b)) - Number(inAlert(a)) : PRIORITY[FOLLOW_UP[a.state].color] - PRIORITY[FOLLOW_UP[b.state].color]
    );

  const link = (r: PromotionRow, anchor: string, text: string) => (
    <Link href={`/plataforma/informes/promocion/${r.studentId}?year=${selected.id}${anchor}`} className="text-xs font-medium text-brand-700 hover:underline">
      {text}
    </Link>
  );

  return (
    <div>
      {header}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {indicators.map(([label, value]) => (
          <Card key={label}>
            <CardBody className="p-3">
              <p className="text-2xl font-semibold text-slate-900">{value}</p>
              <p className="text-xs text-slate-500">{label}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <form method="get" className="mt-5 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Select name="year" defaultValue={selected.id} aria-label="Año académico">
          {eligible.map((y) => (
            <option key={y.id} value={y.id}>
              Año {y.year}
            </option>
          ))}
        </Select>
        <Select name="curso" defaultValue={sp.curso ?? ""} aria-label="Curso">
          <option value="">Todos los cursos</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
        <Select name="asistencia" defaultValue={sp.asistencia ?? ""} aria-label="Asistencia">
          <option value="">Toda asistencia</option>
          <option value="bajo">Bajo 85%</option>
          <option value="cumple">85% o más</option>
          <option value="sin_datos">Sin registros</option>
        </Select>
        <Select name="academica" defaultValue={sp.academica ?? ""} aria-label="Situación académica">
          <option value="">Toda situación académica</option>
          <option value="cumple">Cumple requisitos</option>
          <option value="no_cumple">No cumple requisitos</option>
          <option value="sin_datos">Sin notas</option>
        </Select>
        <Select name="estado" defaultValue={sp.estado ?? ""} aria-label="Estado de resolución">
          <option value="">Todo estado</option>
          {Object.entries(STATE_FILTER).map(([value, f]) => (
            <option key={value} value={value}>
              {f.label}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </form>

      <Card className="mt-4">
        <CardBody>
          {filtered.length === 0 ? (
            <EmptyState icon={Users} title="Sin estudiantes" description="Ningún estudiante coincide con los filtros." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3">Estudiante</th>
                    <th className="py-2 pr-3">Promedio anual</th>
                    <th className="py-2 pr-3">Asignaturas reprobadas</th>
                    <th className="py-2 pr-3">Asistencia</th>
                    <th className="py-2 pr-3">Situación preliminar</th>
                    <th className="py-2 pr-3">Resolución</th>
                    <th className="py-2 pr-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.studentId} className="border-b border-slate-100 align-top last:border-0">
                      <td className="py-2 pr-3 text-slate-800">
                        {r.name}
                        <span className="block text-xs text-slate-400">{r.course}</span>
                      </td>
                      <td className="py-2 pr-3">
                        {r.facts.average === null ? "—" : r.facts.average.toFixed(1).replace(".", ",")}
                        {r.incomplete && <span className="block text-xs text-orange-700">Notas incompletas</span>}
                      </td>
                      <td className="py-2 pr-3 text-xs text-slate-600">{r.facts.failed.length ? r.facts.failed.join(", ") : "Ninguna"}</td>
                      <td className={`py-2 pr-3 ${low(r) ? "font-medium text-amber-700" : ""}`}>{formatAttendance(r.facts.attendance)}</td>
                      <td className="py-2 pr-3">
                        {preventive && !r.closure && !r.result && inAlert(r) ? (
                          <Badge className={`${COLOR.amarillo} max-w-56 whitespace-normal`}>
                            Alerta:{" "}
                            {[low(r) && "asistencia bajo 85%", r.facts.failed.length > 0 && `${r.facts.failed.length} bajo 4,0`].filter(Boolean).join(" y ")}
                          </Badge>
                        ) : (
                          <Badge className={`${COLOR[FOLLOW_UP[r.state].color]} max-w-56 whitespace-normal`}>{FOLLOW_UP[r.state].label}</Badge>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-xs text-slate-600">
                        {r.closure?.status === "resuelto" && r.closure.decision
                          ? SITUATION_LABEL[r.closure.decision]
                          : r.closure
                            ? "Pendiente de resolución"
                            : r.result
                              ? `${SITUATION_LABEL[r.result]} (sin expediente)`
                              : "—"}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex max-w-64 flex-wrap gap-x-3 gap-y-1">
                          {link(r, "", "Ver antecedentes")}
                          {r.closure?.status !== "resuelto" && link(r, "#resolucion", "Registrar resolución")}
                          <Link href={`/plataforma/seguimiento?estudiante=${r.studentId}`} className="text-xs font-medium text-brand-700 hover:underline">
                            Seguimiento ({followUpCount.get(r.studentId) ?? 0})
                          </Link>
                          {r.closure && (
                            <>
                              {link(r, "#acompanamiento", "Acompañamiento")}
                              {r.case?.report_mode !== "externo" && <ReportPdfButton studentId={r.studentId} yearId={selected.id} />}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {canEditTexts && (
        <Card className="mt-6 scroll-mt-20" id="textos">
          <CardBody>
            <h2 className="text-base font-semibold text-slate-900">Textos del Informe de Cierre</h2>
            <p className="mb-3 mt-1 text-sm text-slate-500">Lo que se imprime bajo la situación final. Los informes ya emitidos no cambian.</p>
            <PromotionTextsForm
              stored={texts}
              refs={regulations.versions.find((v) => v.id === regulations.years.get(selected.year))?.refs ?? DEFAULT_REFS}
            />
          </CardBody>
        </Card>
      )}

      <Card className="mt-6">
        <CardBody>
          <h2 className="text-base font-semibold text-slate-900">Reglamento de Evaluación por año escolar</h2>
          <div className="mt-3">
            <RegulationManager
              versions={regulations.versions}
              years={[...regulations.years].sort(([a], [b]) => a - b)}
              canManage={canWrite(session.roles, PROMOTION_DIRECTOR_ROLES)}
            />
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
