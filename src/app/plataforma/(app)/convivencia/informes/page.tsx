import type { Metadata } from "next";
import Link from "next/link";
import { Brain } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/Button";
import { formatDate } from "@/lib/utils";
import { listMyReports } from "@/services/psychologistReports";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { REPORT_STATUS_LABELS, REPORT_STATUS_TONE } from "@/features/convivencia/labels";

export const metadata: Metadata = { title: "Informes profesionales — Convivencia Educativa" };

const CREATE_ROLES = ["director", "superadmin", "psicologo"] as const;

export default async function InformesPsicologoPage() {
  const [reports, session] = await Promise.all([listMyReports(), getSessionContext()]);
  const canCreate = canWrite(session?.roles ?? [], [...CREATE_ROLES]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Informes profesionales del psicólogo. No incluyen diagnósticos clínicos ni información PIE — son documentos administrativos de
          intervención, seguimiento, observación, acompañamiento o derivación.
        </p>
        {canCreate && (
          <LinkButton href="/plataforma/convivencia/informes/nueva" size="sm">
            + Nuevo informe
          </LinkButton>
        )}
      </div>

      <Card className="mt-4">
        <CardBody>
          {reports.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Tipo</th>
                    <th className="py-2 pr-4">Estudiante</th>
                    <th className="py-2 pr-4">Caso</th>
                    <th className="py-2">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-4 text-slate-500">{formatDate(r.report_date)}</td>
                      <td className="py-2.5 pr-4 text-slate-800">
                        <Link href={`/plataforma/convivencia/informes/${r.id}`} className="hover:underline">
                          {r.type_label}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500">{r.student_name}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{r.case_folio ? `N.º ${r.case_folio}` : "—"}</td>
                      <td className="py-2.5">
                        <Badge tone={REPORT_STATUS_TONE[r.status]}>{REPORT_STATUS_LABELS[r.status]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Brain} title="Sin informes registrados" description="Crea el primer informe profesional." />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
