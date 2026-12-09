import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Users } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { foundationFor, getCaseDetail, getStudentPromotion, type CaseDetail } from "@/services/promotion";
import { listSupportRecords } from "@/services/pedagogical-support";
import { getPromotionTexts } from "@/services/school-config";
import { SUPPORT_CATEGORIES } from "@/lib/support";
import { getStudentAttendanceRate } from "@/services/student-attendance";
import {
  ACCOMPANIMENT_COORDINATION,
  AREA_LABEL,
  FOLLOW_UP,
  PROMOTION_ACCESS_ROLES,
  PROMOTION_CONFIRM_ROLES,
  RESOLUTION_LABEL,
  PROMOTION_MANAGER_ROLES,
  REASON_LABEL,
  SITUATION_LABEL,
  formatAttendance,
  type ContributionArea,
} from "@/lib/promotion";
import { CaseEditor } from "@/features/promotion/CaseEditor";
import { AccompanimentForm, AttachmentForm, ContributionForm, PrivateFileButton, ReportPdfButton } from "@/features/promotion/CaseActions";
import { ReopenButton, SimpleResolution } from "@/features/promotion/SimpleResolution";
import type { PromotionAccompanimentRow, RoleCode } from "@/types/database";

export const metadata: Metadata = { title: "Análisis individual de promoción" };

const when = (value: string) =>
  new Intl.DateTimeFormat("es-CL", { dateStyle: "short", timeStyle: "short", timeZone: "America/Santiago" }).format(new Date(value));

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <CardBody>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <div className="mt-3">{children}</div>
      </CardBody>
    </Card>
  );
}

function Contributions({ detail, caseId, areas }: { detail: CaseDetail; caseId: string; areas: ContributionArea[] }) {
  return (
    <Section id="aportes" title="Aportes de los equipos">
      {detail.contributions.length === 0 && <p className="text-sm text-slate-500">Sin aportes registrados.</p>}
      <ul className="space-y-3">
        {detail.contributions.map((c) => (
          <li key={c.id} className="text-sm text-slate-700">
            <p className="text-xs font-medium text-slate-500">
              {AREA_LABEL[c.area]} · {c.author} · {when(c.createdAt)}
            </p>
            <p className="whitespace-pre-wrap">{c.content}</p>
          </li>
        ))}
      </ul>
      {areas.length > 0 && (
        <div className="mt-4">
          <ContributionForm caseId={caseId} areas={areas} />
        </div>
      )}
    </Section>
  );
}

function Files({ detail, caseId }: { detail: CaseDetail; caseId: string }) {
  return (
    <Section id="documentos" title="Documentos (acceso restringido)">
      {detail.files.length === 0 && <p className="text-sm text-slate-500">Sin documentos.</p>}
      <ul className="space-y-1.5">
        {detail.files.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2">
            <PrivateFileButton path={f.path} label={f.label} />
            <span className="text-xs text-slate-400">
              {f.author} · {when(f.createdAt)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <AttachmentForm caseId={caseId} />
      </div>
    </Section>
  );
}

function Accompaniment({ caseId, row, canEdit }: { caseId: string; row: PromotionAccompanimentRow | null; canEdit: boolean }) {
  return (
    <Section id="acompanamiento" title="Plan de acompañamiento (artículo 12)">
      <p className="mb-3 text-xs text-slate-500">{ACCOMPANIMENT_COORDINATION} Corresponde a todo estudiante analizado, promovido o no.</p>
      <AccompanimentForm
        key={row?.updated_at ?? "nuevo"}
        caseId={caseId}
        plan={row?.plan ?? {}}
        authorization={row?.guardian_authorization ?? "pendiente"}
        authorizationDate={row?.authorization_date ?? null}
        canEdit={canEdit}
      />
    </Section>
  );
}

function ownAreas(roles: RoleCode[]): ContributionArea[] {
  const areas: ContributionArea[] = [];
  if (roles.includes("inspectoria_general")) areas.push("asistencia");
  if (roles.includes("docente")) areas.push("pedagogico");
  if (roles.includes("pie")) areas.push("pie");
  if (roles.includes("convivencia")) areas.push("convivencia");
  return areas;
}

export default async function AnalisisEstudiantePage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ year?: string }>;
}) {
  const [{ studentId }, { year: yearId }] = await Promise.all([params, searchParams]);
  if (!yearId) redirect("/plataforma/informes/promocion");
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, PROMOTION_ACCESS_ROLES)) {
    return <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para consultar este análisis." />;
  }
  const supabase = await createClient();
  const { data: year } = await supabase.from("academic_years").select("year").eq("id", yearId).maybeSingle();
  if (!year) notFound();

  const crumbs = (name: string) => (
    <Breadcrumbs items={[{ label: "Promoción escolar", href: `/plataforma/informes/promocion?year=${yearId}` }, { label: name }]} />
  );

  // Vista de colaboración: sin el expediente reservado.
  if (!canWrite(session.roles, PROMOTION_MANAGER_ROLES)) {
    const { data: mine } = await supabase.rpc("promotion_cases_for_me", { p_year_id: yearId });
    const found = mine?.find((c) => c.student_id === studentId);
    if (!found) return <EmptyState icon={Users} title="Sin acceso" description="No participas en el análisis de este estudiante." />;
    const [detail, plan, enrollment] = await Promise.all([
      getCaseDetail(found.case_id),
      supabase.from("promotion_accompaniments").select("*").eq("case_id", found.case_id).maybeSingle(),
      supabase.from("enrollments").select("course_id").eq("student_id", studentId).eq("academic_year_id", yearId).maybeSingle(),
    ]);
    const attendance = enrollment.data
      ? await getStudentAttendanceRate(studentId, enrollment.data.course_id, `${year.year}-01-01`, `${year.year}-12-31`)
      : null;
    const name = `${found.first_names} ${found.last_names}`;
    const canPlan = session.roles.includes("convivencia");
    return (
      <div className="space-y-4">
        <div>
          {crumbs(name)}
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {found.course_level} {found.course_letter} · {year.year} · Asistencia {formatAttendance(attendance)} ·{" "}
            {found.status === "resuelto" ? "Resolución confirmada" : "Pendiente de resolución"}
          </p>
          <p className="mt-1 text-sm text-slate-500">{found.reasons.map((r) => REASON_LABEL[r]).join(" · ")}</p>
        </div>
        <Contributions detail={detail} caseId={found.case_id} areas={ownAreas(session.roles)} />
        {session.roles.includes("inspectoria_general") && <Files detail={detail} caseId={found.case_id} />}
        {(plan.data || canPlan) && <Accompaniment caseId={found.case_id} row={plan.data} canEdit={canPlan} />}
      </div>
    );
  }

  const row = await getStudentPromotion(studentId, yearId, year.year);
  if (!row) notFound();
  const found = row.case;
  const [detail, followUps] = await Promise.all([found ? getCaseDetail(found.id) : null, listSupportRecords({ studentId, year: year.year })]);
  const resolved = found?.status === "resuelto" && found.decision ? found : null;
  const texts = await getPromotionTexts();
  const observation = resolved ? foundationFor(row, texts) : null;
  const confirmation = detail?.versions.find((v) => v.action === "confirmacion");
  const externalFiles = detail?.files.filter((f) => f.kind === "externo") ?? [];
  const canRegister = canWrite(session.roles, PROMOTION_CONFIRM_ROLES);
  const canReopen = canRegister;
  const needsDecision = Boolean(found) || row.evaluation.reasons.length > 0 || row.result === "repitente";

  const form = (
    <SimpleResolution
      key={studentId}
      studentId={studentId}
      yearId={yearId}
      caseId={found?.id ?? null}
      detected={row.evaluation.reasons}
      caseReasons={found?.reasons ?? []}
      initial={{ fields: found?.fields ?? {}, foundations: found?.foundations ?? "", accompaniment: row.accompaniment?.plan.acciones ?? "" }}
      hasExternalFile={externalFiles.length > 0}
      initialExternal={found?.report_mode === "externo"}
      confirmationText={texts.confirmation}
    />
  );

  return (
    <div className="space-y-4">
      <div>
        {crumbs(row.name)}
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{row.name}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {row.course} · Año {year.year} · {FOLLOW_UP[row.state].label}
              {row.result && !found ? ` · Registrado: ${SITUATION_LABEL[row.result]}` : ""}
            </p>
          </div>
          {found && found.report_mode !== "externo" && (
            <ReportPdfButton
              studentId={studentId}
              yearId={yearId}
              label={found.status === "resuelto" ? "Informe individual (PDF)" : "Borrador del informe (PDF)"}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-brand-800 hover:bg-brand-50 disabled:opacity-50"
            />
          )}
        </div>
      </div>

      <Section title="Antecedentes registrados en la plataforma">
        <div className="grid gap-4 md:grid-cols-2">
          <table className="w-full text-sm">
            <tbody>
              {row.report.rows.map((r) => (
                <tr key={r.subjectName} className="border-b border-slate-100">
                  <td className="py-1 pr-3 text-slate-700">{r.subjectName}</td>
                  <td className={`py-1 text-right ${!r.concept && row.facts.failed.includes(r.subjectName) ? "font-semibold text-red-700" : "text-slate-800"}`}>
                    {r.concept ? "Concepto" : r.average === null ? "—" : r.average.toFixed(1).replace(".", ",")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-2 text-sm text-slate-700">
            <div>
              <dt className="text-xs text-slate-400">Promedio general anual</dt>
              <dd className="font-medium">{row.facts.average === null ? "Sin notas" : row.facts.average.toFixed(1).replace(".", ",")}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Asignaturas reprobadas</dt>
              <dd className="font-medium">{row.facts.failed.length ? row.facts.failed.join(", ") : "Ninguna"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Asistencia anual</dt>
              <dd className="font-medium">
                {formatAttendance(row.facts.attendance)}
                {row.attendance.recorded > 0 && ` (${row.attendance.absent} inasistencias en ${row.attendance.recorded} jornadas registradas)`}
              </dd>
            </div>
            {row.incomplete && (
              <p className="rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">Faltan calificaciones de algún semestre: los antecedentes aún pueden cambiar.</p>
            )}
          </dl>
        </div>
      </Section>

      <Section id="seguimiento" title={`Seguimiento registrado en ${year.year}`}>
        {followUps.length === 0 ? (
          <p className="text-sm text-slate-500">Sin registros de seguimiento este año.</p>
        ) : (
          <ul className="space-y-2">
            {followUps.map((f) => (
              <li key={f.id} className="text-sm text-slate-700">
                <p className="text-xs font-medium text-slate-500">
                  {f.event_date} · {f.category ? SUPPORT_CATEGORIES[f.category] : "Seguimiento"}
                  {f.responsible?.full_name ? ` · ${f.responsible.full_name}` : ""}
                </p>
                <p className="whitespace-pre-wrap">{[f.difficulty, f.action, f.follow_up].filter(Boolean).join(" · ") || "—"}</p>
              </li>
            ))}
          </ul>
        )}
        <Link href={`/plataforma/seguimiento?estudiante=${studentId}`} className="mt-3 inline-block text-xs font-medium text-brand-700 hover:underline">
          Registrar intervención, entrevista o compromiso
        </Link>
      </Section>

      <Section id="resolucion" title="Resolución de promoción">
        {resolved ? (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="text-base font-semibold text-slate-900">{RESOLUTION_LABEL[resolved.decision!]}</p>
            <p className="text-xs text-slate-500">
              Registrada {confirmation ? `por ${confirmation.author} el ${when(confirmation.createdAt)}` : ""}
              {resolved.report_mode === "externo" ? " · Respaldo: informe adjunto" : ""}
            </p>
            {externalFiles.map((f) => (
              <PrivateFileButton key={f.id} path={f.path} label={f.label} />
            ))}
            {observation && (
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="text-xs font-medium text-slate-500">Texto que llevará el Informe de Cierre</p>
                <p>{observation.text}</p>
              </div>
            )}
            {canReopen && (
              <div className="flex flex-wrap items-center gap-3">
                <ReopenButton caseId={resolved.id} />
                <Link href="/plataforma/informes/promocion#textos" className="text-xs font-medium text-brand-700 hover:underline">
                  Cambiar los textos del informe
                </Link>
              </div>
            )}
          </div>
        ) : !canRegister ? (
          <p className="text-sm text-slate-600">La resolución la registran Dirección o UTP.</p>
        ) : needsDecision ? (
          <div className="space-y-4">
            {found && row.result && canReopen && <ReopenButton caseId={found.id} />}
            {form}
          </div>
        ) : (
          <details className="text-sm text-slate-600">
            <summary className="cursor-pointer">
              Con los datos actuales cumple los requisitos: su promoción se registra en el Informe de Cierre del curso. Abrir solo si hay riesgo en la
              continuidad de sus aprendizajes (artículo 11).
            </summary>
            <div className="mt-4">{form}</div>
          </details>
        )}
      </Section>

      {found && detail && (
        <>
          <Accompaniment caseId={found.id} row={row.accompaniment} canEdit />
          <Files detail={detail} caseId={found.id} />
          <details className="rounded-xl border border-slate-200 bg-white p-5">
            <summary className="cursor-pointer text-base font-semibold text-slate-900">Análisis detallado y aportes de los equipos (opcional)</summary>
            <div className="mt-4 space-y-4">
              <Contributions detail={detail} caseId={found.id} areas={["pedagogico", "asistencia", "pie", "convivencia"]} />
              <CaseEditor
                key={`${found.id}:${found.status}`}
                caseId={found.id}
                studentId={studentId}
                yearId={yearId}
                status={found.status}
                detected={found.status === "resuelto" ? [] : row.evaluation.reasons}
                accompaniment={row.accompaniment?.plan ?? {}}
                canConfirm={canRegister}
                canReopen={canReopen}
                initial={{
                  reasons: found.reasons,
                  collaborators: found.collaborators,
                  causes: found.causes,
                  fields: found.fields,
                  decision: found.decision,
                  foundations: found.foundations ?? "",
                }}
              />
            </div>
          </details>
          <Section id="historial" title="Historial">
            <ul className="space-y-1 text-xs text-slate-600">
              {detail.versions.map((v) => (
                <li key={v.id}>
                  {when(v.createdAt)} · {v.author} · {v.action}
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}
