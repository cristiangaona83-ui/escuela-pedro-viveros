import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import { getPsychologistReport } from "@/services/psychologistReports";
import { FinalizeReportButton } from "@/features/convivencia/FinalizeReportButton";
import { REPORT_STATUS_LABELS, REPORT_STATUS_TONE } from "@/features/convivencia/labels";

export const metadata: Metadata = { title: "Informe profesional — Convivencia Educativa" };

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="mb-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{value}</p>
    </div>
  );
}

export default async function InformeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await getPsychologistReport(id);
  if (!report) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/plataforma/convivencia/informes" className="text-xs font-medium text-brand-700 hover:underline">
        ← Informes profesionales
      </Link>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">
          {report.type_label} — {report.student_name}
        </h2>
        <Badge tone={REPORT_STATUS_TONE[report.status]}>{REPORT_STATUS_LABELS[report.status]}</Badge>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`/plataforma/api/psychologist-reports/${report.id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-slate-50"
        >
          Generar PDF <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a
          href={`/plataforma/api/psychologist-reports/${report.id}/pdf?director=1`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Generar PDF (con firma Dirección)
        </a>
        {report.status === "borrador" && <FinalizeReportButton reportId={report.id} />}
      </div>

      <Card className="mt-4">
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Fecha</p>
              <p className="mt-0.5 text-sm text-slate-700">{formatDate(report.report_date)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Profesional responsable</p>
              <p className="mt-0.5 text-sm text-slate-700">{report.professional_name}</p>
            </div>
            {report.case_folio && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Caso asociado</p>
                <p className="mt-0.5 text-sm text-slate-700">N.º {report.case_folio}</p>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <Field label="Motivo" value={report.reason} />
            <Field label="Antecedentes relevantes" value={report.background} />
            <Field label="Acciones realizadas" value={report.actions_taken} />
            <Field label="Observaciones profesionales" value={report.professional_observations} />
            <Field label="Acuerdos" value={report.agreements} />
            <Field label="Recomendaciones institucionales" value={report.institutional_recommendations} />
            <Field label="Seguimiento" value={report.followup} />
            {report.next_review_date && <Field label="Fecha próxima revisión" value={formatDate(report.next_review_date)} />}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
