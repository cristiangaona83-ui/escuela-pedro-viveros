import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Target, Sparkles, FileText } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate } from "@/lib/utils";
import { getPmeActionDetail } from "@/services/pme";
import { PLAN_STATUS_LABELS, PLAN_STATUS_TONE } from "@/features/convivencia/labels";

export const metadata: Metadata = { title: "Acción PME — Convivencia Educativa" };

export default async function PmeActionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getPmeActionDetail(id);
  if (!detail) notFound();

  const { action, indicators, managementPlanItems, preventiveActions } = detail;

  return (
    <div>
      <Link href="/plataforma/convivencia/pme" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft className="h-4 w-4" /> Articulación PME
      </Link>

      <Card className="mt-4">
        <CardBody>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{action.dimension}</p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">{action.name}</h2>
          {action.description && <p className="mt-2 text-sm text-slate-600">{action.description}</p>}

          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Objetivo estratégico</dt>
              <dd className="mt-0.5 text-sm text-slate-700">{action.objective ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Estrategia</dt>
              <dd className="mt-0.5 text-sm text-slate-700">{action.strategy ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Responsable</dt>
              <dd className="mt-0.5 text-sm text-slate-700">{action.responsible ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Período</dt>
              <dd className="mt-0.5 text-sm text-slate-700">
                {action.start_date && action.end_date ? `${formatDate(action.start_date)} – ${formatDate(action.end_date)}` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Programa asociado</dt>
              <dd className="mt-0.5 text-sm text-slate-700">{action.program ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Medios de verificación</dt>
              <dd className="mt-0.5 text-sm text-slate-700">{action.verification_means ?? "—"}</dd>
            </div>
          </dl>
        </CardBody>
      </Card>

      {indicators.length > 0 && (
        <Card className="mt-4">
          <CardBody>
            <h3 className="font-semibold text-slate-900">Indicadores / metas reales del PME</h3>
            <ul className="mt-3 space-y-2">
              {indicators.map((i) => (
                <li key={i.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="font-medium text-slate-800">{i.name}</span>
                  {i.goal && <p className="mt-0.5 text-slate-500">{i.goal}</p>}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card className="mt-4">
        <CardBody>
          <div className="flex items-center gap-2 text-slate-500">
            <Target className="h-4 w-4" strokeWidth={1.75} />
            <h3 className="font-semibold text-slate-900">Plan de Gestión de Convivencia vinculado</h3>
          </div>
          {managementPlanItems.length > 0 ? (
            <div className="mt-3 divide-y divide-slate-100">
              {managementPlanItems.map((m) => (
                <div key={m.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-slate-800">{m.action}</p>
                    <Badge tone={PLAN_STATUS_TONE[m.status]}>{PLAN_STATUS_LABELS[m.status]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {m.responsible_name}
                    {m.end_date ? ` · Término: ${formatDate(m.end_date)}` : ""} · Avance: {m.progress_percent}%
                  </p>
                  {m.evidence && <p className="mt-1 text-xs text-slate-500">Evidencia: {m.evidence}</p>}
                  {m.document_title && (
                    <a href={m.document_url ?? "#"} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                      <FileText className="h-3 w-3" /> {m.document_title}
                    </a>
                  )}
                  {m.observations && <p className="mt-1 text-xs text-slate-400">Resultado/observaciones: {m.observations}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-400">Sin acciones del Plan de Gestión vinculadas todavía.</p>
          )}
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody>
          <div className="flex items-center gap-2 text-slate-500">
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            <h3 className="font-semibold text-slate-900">Acciones preventivas ejecutadas y evidencias</h3>
          </div>
          {preventiveActions.length > 0 ? (
            <div className="mt-3 divide-y divide-slate-100">
              {preventiveActions.map((p) => (
                <div key={p.id} className="py-3">
                  <p className="font-medium text-slate-800">{p.activity}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(p.action_date)} · {p.responsible_name}
                    {p.courseLabels.length > 0 ? ` · ${p.courseLabels.join(", ")}` : ""}
                    {p.participants_count ? ` · ${p.participants_count} participantes` : ""}
                  </p>
                  {p.evidence && <p className="mt-1 text-xs text-slate-500">Evidencia: {p.evidence}</p>}
                  {p.document_title && (
                    <a href={p.document_url ?? "#"} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                      <FileText className="h-3 w-3" /> {p.document_title}
                    </a>
                  )}
                  {p.result && <p className="mt-1 text-xs text-slate-400">Resultado: {p.result}</p>}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={Sparkles} title="Sin acciones preventivas vinculadas" description="Vincula una acción preventiva a esta acción PME desde Acciones preventivas > Nueva." />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
