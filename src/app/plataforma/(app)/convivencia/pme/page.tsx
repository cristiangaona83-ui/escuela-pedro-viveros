import type { Metadata } from "next";
import Link from "next/link";
import { FileText, ExternalLink, ArrowRight } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { getPmePlan, listPmeActions, listPmeIndicators, getPmeDashboardSummary } from "@/services/pme";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Articulación PME — Convivencia Educativa" };

export default async function ArticulacionPmePage() {
  const plan = await getPmePlan();

  if (!plan) {
    return (
      <EmptyState
        icon={FileText}
        title="Sin PME cargado para el año vigente"
        description="Cuando se cargue el PME del año activo en Convivencia > Configuración > Marco Normativo (o directamente vía migración), sus acciones relacionadas con Convivencia Educativa aparecerán aquí."
      />
    );
  }

  const [actions, indicators, summary] = await Promise.all([
    listPmeActions(plan.id),
    listPmeIndicators(plan.id),
    getPmeDashboardSummary(),
  ]);

  const actionsByStrategy = new Map<string, typeof actions>();
  for (const a of actions) {
    const key = a.strategy ?? "Sin estrategia";
    const list = actionsByStrategy.get(key) ?? [];
    list.push(a);
    actionsByStrategy.set(key, list);
  }

  return (
    <div>
      <Card>
        <CardBody>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{plan.title}</p>
              {plan.source_note && <p className="mt-1 text-sm text-slate-500">{plan.source_note}</p>}
            </div>
            {plan.document_url && (
              <a
                href={plan.document_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-slate-50"
              >
                Ver PME original <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Este listado muestra solo los elementos del PME con relación real con Convivencia Educativa (dimensión &ldquo;Convivencia
            Escolar&rdquo;). El PME es un instrumento de planificación y gestión institucional — no es fuente jurídica, y no se usa
            como fundamento para activar protocolos del Asistente Normativo.
          </p>
        </CardBody>
      </Card>

      {summary && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Acciones PME", value: summary.totalPmeActions },
            { label: "Vinculadas al Plan", value: summary.linkedManagementPlanCount },
            { label: "En ejecución", value: summary.byStatus.en_ejecucion ?? 0 },
            { label: "Sin evidencia", value: summary.withoutEvidence },
            { label: "Próximas a vencer", value: summary.nearingDue },
          ].map((s) => (
            <Card key={s.label}>
              <CardBody className="py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{s.label}</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{s.value}</p>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-6 space-y-6">
        {Array.from(actionsByStrategy.entries()).map(([strategy, list]) => {
          const relatedIndicators = indicators.filter((i) => i.strategy && strategy.startsWith(i.strategy.slice(0, 30)));
          return (
            <Card key={strategy}>
              <CardBody>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estrategia PME</p>
                <p className="mt-1 text-sm text-slate-700">{strategy}</p>

                <div className="mt-4 divide-y divide-slate-100">
                  {list.map((a) => (
                    <Link key={a.id} href={`/plataforma/convivencia/pme/${a.id}`} className="block py-3 hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium text-slate-900">{a.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {a.responsible ?? "—"}
                            {a.start_date && a.end_date ? ` · ${formatDate(a.start_date)} – ${formatDate(a.end_date)}` : ""}
                            {a.program ? ` · ${a.program}` : ""}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </div>
                    </Link>
                  ))}
                </div>

                {relatedIndicators.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Indicadores/metas reales del PME</p>
                    <ul className="mt-2 space-y-1.5">
                      {relatedIndicators.map((i) => (
                        <li key={i.id} className="text-xs text-slate-600">
                          <Badge tone="neutral">{i.name}</Badge> <span className="text-slate-500">{i.goal}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
