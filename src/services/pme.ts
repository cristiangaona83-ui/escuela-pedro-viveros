import { createClient } from "@/lib/supabase/server";
import { getActiveAcademicYear } from "@/services/courses";
import type {
  PmePlanRow,
  PmeActionRow,
  PmeIndicatorRow,
  ConvivenciaManagementPlanRow,
  ConvivenciaPreventiveActionRow,
} from "@/types/database";

/**
 * Articulación PME <-> Convivencia Educativa. Deliberadamente separado del
 * motor normativo (src/services/convivencia.ts solo importa de acá lo que
 * necesita para mostrar vínculos, nunca al revés): el PME es un
 * instrumento de planificación y gestión estratégica, no una fuente
 * jurídica -- el Asistente Normativo nunca debe leer estas tablas.
 */

export type PmePlanWithDocument = PmePlanRow & { document_title: string | null; document_url: string | null };

/** PME del año activo (o del año indicado). Null si todavía no se cargó ninguno para ese año. */
export async function getPmePlan(academicYearId?: string): Promise<PmePlanWithDocument | null> {
  const supabase = await createClient();
  const yearId = academicYearId ?? (await getActiveAcademicYear())?.id;
  if (!yearId) return null;

  const { data } = await supabase
    .from("pme_plans")
    .select("*, document:documents(title, file_url)")
    .eq("academic_year_id", yearId)
    .maybeSingle();
  if (!data) return null;

  type Row = PmePlanRow & { document: { title: string; file_url: string } | null };
  const row = data as unknown as Row;
  return {
    ...row,
    document_title: row.document?.title ?? null,
    document_url: row.document?.file_url ?? row.file_url ?? null,
  };
}

export async function listPmeActions(pmePlanId: string): Promise<PmeActionRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pme_actions")
    .select("*")
    .eq("pme_plan_id", pmePlanId)
    .order("strategy", { ascending: true })
    .order("name", { ascending: true });
  return data ?? [];
}

export async function listPmeIndicators(pmePlanId: string): Promise<PmeIndicatorRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("pme_indicators").select("*").eq("pme_plan_id", pmePlanId).order("name");
  return data ?? [];
}

export type PmeActionOption = { id: string; name: string; strategy: string | null };

/** Lista liviana para los selectores "Vincular con PME" del Plan de Gestión y Acciones preventivas. */
export async function listPmeActionsForLinking(): Promise<PmeActionOption[]> {
  const plan = await getPmePlan();
  if (!plan) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("pme_actions")
    .select("id, name, strategy")
    .eq("pme_plan_id", plan.id)
    .order("name");
  return data ?? [];
}

export async function getPmeAction(id: string): Promise<PmeActionRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("pme_actions").select("*").eq("id", id).maybeSingle();
  return data ?? null;
}

export type LinkedManagementPlanItem = ConvivenciaManagementPlanRow & {
  responsible_name: string;
  document_title: string | null;
  document_url: string | null;
};

export type LinkedPreventiveActionItem = ConvivenciaPreventiveActionRow & {
  responsible_name: string;
  courseLabels: string[];
  document_title: string | null;
  document_url: string | null;
};

export interface PmeActionDetail {
  action: PmeActionRow;
  indicators: PmeIndicatorRow[];
  managementPlanItems: LinkedManagementPlanItem[];
  preventiveActions: LinkedPreventiveActionItem[];
}

/** Trazabilidad completa: PME -> Plan de Gestión -> Acciones ejecutadas -> Evidencias -> Resultados. */
export async function getPmeActionDetail(pmeActionId: string): Promise<PmeActionDetail | null> {
  const supabase = await createClient();
  const { data: action } = await supabase.from("pme_actions").select("*").eq("id", pmeActionId).maybeSingle();
  if (!action) return null;

  const [{ data: indicators }, { data: planLinks }, { data: preventiveLinks }] = await Promise.all([
    supabase
      .from("pme_indicators")
      .select("*")
      .eq("pme_plan_id", action.pme_plan_id)
      .or(`related_action_id.eq.${pmeActionId},dimension.eq.${action.dimension}`)
      .order("name"),
    supabase
      .from("convivencia_management_plan_pme_links")
      .select("management_plan:convivencia_management_plan(*, responsible:profiles(full_name), document:documents(title, file_url))")
      .eq("pme_action_id", pmeActionId),
    supabase
      .from("convivencia_preventive_action_pme_links")
      .select(
        "preventive_action:convivencia_preventive_actions(*, responsible:profiles(full_name), document:documents(title, file_url), courses:convivencia_preventive_action_courses(course:courses(level, letter)))"
      )
      .eq("pme_action_id", pmeActionId),
  ]);

  type PlanLinkRow = {
    management_plan:
      | (ConvivenciaManagementPlanRow & {
          responsible: { full_name: string } | null;
          document: { title: string; file_url: string } | null;
        })
      | null;
  };
  const managementPlanItems = ((planLinks ?? []) as unknown as PlanLinkRow[])
    .map((r) => r.management_plan)
    .filter((m): m is NonNullable<typeof m> => Boolean(m))
    .map((m) => ({
      ...m,
      responsible_name: m.responsible?.full_name ?? "—",
      document_title: m.document?.title ?? null,
      document_url: m.document?.file_url ?? null,
    }));

  type PreventiveLinkRow = {
    preventive_action:
      | (ConvivenciaPreventiveActionRow & {
          responsible: { full_name: string } | null;
          document: { title: string; file_url: string } | null;
          courses: { course: { level: string; letter: string } | null }[];
        })
      | null;
  };
  const preventiveActions = ((preventiveLinks ?? []) as unknown as PreventiveLinkRow[])
    .map((r) => r.preventive_action)
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => ({
      ...p,
      responsible_name: p.responsible?.full_name ?? "—",
      courseLabels: p.courses.filter((c) => c.course).map((c) => `${c.course!.level} ${c.course!.letter}`),
      document_title: p.document?.title ?? null,
      document_url: p.document?.file_url ?? null,
    }));

  return { action, indicators: indicators ?? [], managementPlanItems, preventiveActions };
}

export interface PmeDashboardSummary {
  totalPmeActions: number;
  linkedManagementPlanCount: number;
  byStatus: Record<string, number>;
  withoutEvidence: number;
  nearingDue: number;
}

/**
 * Resumen para la tarjeta "Articulación PME" del dashboard de Convivencia.
 * El avance real (%) vive en cada acción del Plan de Gestión vinculada y
 * se muestra junto al indicador/meta real del PME -- este resumen NO
 * calcula un "cumplimiento PME" agregado a partir de conteos de
 * actividad, solo cuenta estados y vencimientos.
 */
export async function getPmeDashboardSummary(): Promise<PmeDashboardSummary | null> {
  const plan = await getPmePlan();
  if (!plan) return null;
  const supabase = await createClient();

  const [{ count: totalPmeActions }, { data: linkRows }] = await Promise.all([
    supabase.from("pme_actions").select("id", { count: "exact", head: true }).eq("pme_plan_id", plan.id),
    supabase
      .from("convivencia_management_plan_pme_links")
      .select("management_plan_id, management_plan:convivencia_management_plan(status, evidence, document_id, end_date)"),
  ]);

  type Row = {
    management_plan_id: string;
    management_plan: { status: string; evidence: string | null; document_id: string | null; end_date: string | null } | null;
  };
  const rows = (linkRows ?? []) as unknown as Row[];
  const seen = new Map<string, Row["management_plan"]>();
  for (const r of rows) if (r.management_plan) seen.set(r.management_plan_id, r.management_plan);

  const byStatus: Record<string, number> = {};
  let withoutEvidence = 0;
  let nearingDue = 0;
  const in30Days = new Date();
  in30Days.setDate(in30Days.getDate() + 30);
  const in30DaysStr = in30Days.toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);

  for (const m of seen.values()) {
    if (!m) continue;
    byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
    if (m.status !== "finalizada" && !m.evidence && !m.document_id) withoutEvidence += 1;
    if (m.status !== "finalizada" && m.end_date && m.end_date >= today && m.end_date <= in30DaysStr) nearingDue += 1;
  }

  return {
    totalPmeActions: totalPmeActions ?? 0,
    linkedManagementPlanCount: seen.size,
    byStatus,
    withoutEvidence,
    nearingDue,
  };
}
