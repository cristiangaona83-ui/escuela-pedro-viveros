import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Users, CheckCircle2, Clock } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { createClient } from "@/lib/supabase/server";
import { getCourseSubjectAverages } from "@/services/report-data";
import { getCourseGradeDetail } from "@/services/grade-overview";
import { isExcludedFromReports, isTaller } from "@/config/curriculum-subjects";
import { isEnsenanzaBasica } from "@/lib/pdf/academic-certificate-wording";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { PrintAllButton } from "@/features/reports/PrintAllButton";
import { StudentReportActions } from "@/features/reports/StudentReportActions";
import { FinalResultSelect, MarkPromotedButton } from "@/features/reports/FinalResultSelect";
import { SemesterNoteButton } from "@/features/reports/SemesterNoteButton";
import { getSemesterNotes } from "@/services/academic-closure";
import { getCoursePromotion, getRecommendations, type PromotionRow } from "@/services/promotion";
import { FOLLOW_UP, PROMOTION_FROM_YEAR, SITUATION_LABEL, formatAttendance } from "@/lib/promotion";
import { RecommendationButton } from "@/features/reports/RecommendationButton";
import { PromoteByDecreeButton } from "@/features/promotion/PromoteByDecreeButton";
import { getPromotionTexts } from "@/services/school-config";

const ALLOWED_ROLES = ["director", "utp", "administrativo", "superadmin"] as const;
/** Registran la situación final y las observaciones (igual que la RLS de 0062). */
const EDITOR_ROLES = ["director", "utp", "superadmin"] as const;

const TIPO_LABEL: Record<string, string> = {
  semestral: "Informe Semestral",
  anual: "Informe Anual",
  "cierre-anio": "Informe de Cierre de Año",
};

export async function generateMetadata({ params }: { params: Promise<{ tipo: string; cursoId: string }> }): Promise<Metadata> {
  const { tipo } = await params;
  return { title: TIPO_LABEL[tipo] ?? "Informes" };
}

export default async function InformesCursoPage({
  params,
  searchParams,
}: {
  params: Promise<{ tipo: string; cursoId: string }>;
  searchParams: Promise<{ year?: string; period?: string }>;
}) {
  const { tipo, cursoId } = await params;
  const sp = await searchParams;
  if (!TIPO_LABEL[tipo]) notFound();
  if (!sp.year) redirect("/plataforma/informes");
  if (tipo === "semestral" && !sp.period) redirect("/plataforma/informes");
  const year = sp.year;
  const period = sp.period;

  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...ALLOWED_ROLES])) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{TIPO_LABEL[tipo]}</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para consultar informes." />
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("level, letter").eq("id", cursoId).maybeSingle();
  if (!course || !isEnsenanzaBasica(course.level)) notFound();

  const courseLabel = `${course.level} ${course.letter}`.trim();
  const periodForQuery = tipo === "semestral" ? period : undefined;
  const [reports, gradeDetail] = await Promise.all([
    getCourseSubjectAverages(cursoId, year, periodForQuery, { excludeTalleres: true }),
    getCourseGradeDetail(cursoId, year, periodForQuery),
  ]);
  const isClosing = tipo === "cierre-anio";
  const isSemester = tipo === "semestral";
  const canEdit = canWrite(session.roles, [...EDITOR_ROLES]);
  const studentIds = reports.map((r) => r.studentId);
  const [notes, academicYear, periodDates] = await Promise.all([
    isSemester ? getSemesterNotes(period!, studentIds) : null,
    isClosing ? supabase.from("academic_years").select("year").eq("id", year).maybeSingle() : null,
    isSemester ? supabase.from("academic_periods").select("start_date, end_date").eq("id", period!).maybeSingle() : null,
  ]);
  const calendarYear = academicYear?.data?.year;
  const [promotionRows, recommendations, texts] = await Promise.all([
    isClosing && calendarYear ? getCoursePromotion(cursoId, year, calendarYear) : null,
    isClosing && canEdit ? getRecommendations(year, studentIds) : null,
    isClosing && canEdit ? getPromotionTexts() : null,
  ]);
  const promotion = new Map((promotionRows ?? []).map((r) => [r.studentId, r]));
  const regulated = Boolean(calendarYear && calendarYear >= PROMOTION_FROM_YEAR);

  const isReady = (r: (typeof reports)[number]) => r.generalAverage !== null && (!isClosing || promotion.get(r.studentId)?.block === null);
  const completed = reports.filter(isReady);
  const pending = reports.filter((r) => !isReady(r));
  // El registro masivo solo alcanza a quienes cumplen todo, con antecedentes completos y sin expediente.
  const undecided = (promotionRows ?? [])
    .filter((r) => !r.result && !r.closure && !r.incomplete && r.evaluation.academic === "cumple" && r.evaluation.attendance === "cumple")
    .map((r) => r.studentId);
  /** Con expediente, sin requisitos o con repitencia, la situación se resuelve en el análisis individual. */
  const needsAnalysis = (p: PromotionRow) => regulated && Boolean(p.closure || p.evaluation.reasons.length > 0 || p.result === "repitente");
  /** Solo falla la asistencia: se puede promover desde esta misma lista. */
  const canPromoteHere = (p: PromotionRow) =>
    regulated && p.evaluation.attendance === "bajo" && p.evaluation.academic === "cumple" && p.closure?.status !== "resuelto";
  const missingDates = isSemester && !(periodDates?.data?.start_date && periodDates.data.end_date);
  // Solo se avisa lo que deja un informe sin promedio: una asignatura sin
  // evaluaciones o estudiantes sin ninguna nota en ella. Tener menos notas que
  // el resto del curso (llegó a mitad de año, faltó a una prueba) no es alerta.
  // Mismas reglas que el informe (report-data.ts): Orientación y los Talleres
  // no figuran en estos informes, así que tampoco se avisan.
  const subjectsPending = (gradeDetail?.subjects ?? [])
    .filter((s) => !isExcludedFromReports(s.subjectName) && !isTaller(s.subjectName) && !s.linkedSubjectId)
    .filter((s) => s.status === "sin_evaluaciones" || s.studentsWithoutGrades > 0)
    .map((s) =>
      s.status === "sin_evaluaciones"
        ? `${s.subjectName} (sin evaluaciones)`
        : `${s.subjectName}: ${s.studentsWithoutGrades} estudiante${s.studentsWithoutGrades === 1 ? "" : "s"} sin notas`
    );

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: "Gestión Pedagógica", href: "/plataforma/areas/utp" },
          { label: "Informes", href: "/plataforma/informes" },
          { label: `${courseLabel} — ${TIPO_LABEL[tipo]}` },
        ]}
      />

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {courseLabel} — {TIPO_LABEL[tipo]}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> {reports.length} estudiante{reports.length === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {completed.length} completado{completed.length === 1 ? "" : "s"}
            </span>
            {pending.length > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-700">
                <Clock className="h-3.5 w-3.5" /> {pending.length} pendiente{pending.length === 1 ? "" : "s"}
              </span>
            )}
          </p>
        </div>
        <PrintAllButton
          tipo={tipo}
          courseId={cursoId}
          courseLabel={courseLabel}
          year={year}
          period={period}
          pendingCount={pending.length}
          availableCount={completed.length}
          subjectsPending={subjectsPending}
        />
      </div>

      {isClosing && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-800">
          <span>
            El informe se emite con la <strong>situación final registrada</strong>. Con menos de 85% de asistencia y notas aprobadas, use{" "}
            <strong>Promover (Decreto 67)</strong>: la observación se agrega sola al informe.{" "}
            {canEdit && (
              <Link href={`/plataforma/informes/promocion?year=${year}&curso=${cursoId}`} className="font-semibold underline">
                Ver análisis de promoción
              </Link>
            )}
          </span>
          {canEdit && undecided.length > 0 && <MarkPromotedButton academicYearId={year} studentIds={undecided} />}
        </div>
      )}
      {missingDates && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Este semestre no tiene fechas de inicio y término, así que el informe muestra la asistencia del año a la fecha. Dirección puede
          registrarlas en Administración → Años académicos.
        </p>
      )}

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
                    <th className="py-2 pr-3">Estado</th>
                    {isClosing && <th className="py-2 pr-3">Referencia</th>}
                    {isClosing && <th className="py-2 pr-3">Situación final</th>}
                    {isClosing && canEdit && <th className="py-2 pr-3">Recomendación</th>}
                    {isSemester && <th className="py-2 pr-3">Observación</th>}
                    <th className="py-2 pr-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => {
                    const p = promotion.get(r.studentId);
                    return (
                    <tr key={r.studentId} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3 text-slate-800">{r.studentName}</td>
                      <td className="py-2 pr-3">
                        {isReady(r) ? <Badge tone="success">Completado</Badge> : <Badge tone="warning">Pendiente</Badge>}
                      </td>
                      {isClosing && (
                        <td className="py-2 pr-3 text-xs text-slate-500">
                          {r.generalAverage === null ? "Sin notas" : `Promedio ${r.generalAverage.toFixed(1).replace(".", ",")}`}
                          {p && p.facts.failed.length > 0 && <span className="font-medium text-red-700"> · {p.facts.failed.length} bajo 4,0</span>}
                          {p?.facts.attendance != null && (
                            <span className={p.evaluation.attendance === "bajo" ? "font-medium text-amber-700" : undefined}>
                              {" "}
                              · Asist. {formatAttendance(p.facts.attendance)}
                            </span>
                          )}
                        </td>
                      )}
                      {isClosing && (
                        <td className="py-2 pr-3">
                          {p && canEdit && !needsAnalysis(p) ? (
                            <FinalResultSelect
                              key={`${r.studentId}:${p.result ?? ""}`}
                              studentId={r.studentId}
                              studentName={r.studentName}
                              academicYearId={year}
                              status={p.result}
                              allowRepeat={!regulated}
                            />
                          ) : (
                            <span className="text-xs text-slate-600">
                              {p && needsAnalysis(p) ? FOLLOW_UP[p.state].label : p?.result ? SITUATION_LABEL[p.result] : "Sin registrar"}
                              {p && needsAnalysis(p) && p.result ? ` (${SITUATION_LABEL[p.result]})` : ""}
                            </span>
                          )}
                          {p && canEdit && canPromoteHere(p) && (
                            <div className="mt-1">
                              <PromoteByDecreeButton
                                studentId={r.studentId}
                                studentName={r.studentName}
                                yearId={year}
                                confirmationText={texts?.confirmation}
                                incomplete={p.incomplete}
                              />
                            </div>
                          )}
                          {p && canEdit && regulated && (
                            <Link href={`/plataforma/informes/promocion/${r.studentId}?year=${year}`} className="mt-0.5 block text-xs font-medium text-brand-700 hover:underline">
                              {p.closure?.status === "resuelto" ? "Ver o deshacer" : needsAnalysis(p) ? "Otra decisión" : "Analizar riesgo o repitencia"}
                            </Link>
                          )}
                        </td>
                      )}
                      {isClosing && canEdit && (
                        <td className="py-2 pr-3">
                          <RecommendationButton
                            studentId={r.studentId}
                            studentName={r.studentName}
                            academicYearId={year}
                            recommendation={recommendations?.get(r.studentId) ?? null}
                          />
                        </td>
                      )}
                      {isSemester && (
                        <td className="py-2 pr-3">
                          {canEdit ? (
                            <SemesterNoteButton studentId={r.studentId} studentName={r.studentName} periodId={period!} observation={notes?.get(r.studentId) ?? null} />
                          ) : (
                            <span className="text-xs text-slate-500">{notes?.has(r.studentId) ? "Registrada" : "—"}</span>
                          )}
                        </td>
                      )}
                      <td className="py-2 pr-3">
                        <StudentReportActions
                          tipo={tipo}
                          studentId={r.studentId}
                          courseId={cursoId}
                          year={year}
                          period={period}
                          available={isReady(r)}
                          unavailableReason={r.generalAverage === null ? "Sin notas suficientes" : (p?.block ?? "Falta situación final")}
                          draft={isClosing && r.generalAverage !== null}
                        />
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
