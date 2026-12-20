import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, ExternalLink } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import { getCaseMinute } from "@/services/caseMinutes";
import { CaseMinuteSignedUpload } from "@/features/convivencia/CaseMinuteSignedUpload";
import { ViewSignedAttachmentButton } from "@/features/convivencia/ViewSignedAttachmentButton";
import { FinalizeMinuteButton } from "@/features/convivencia/FinalizeMinuteButton";
import { MINUTE_TYPE_LABELS, MINUTE_STATUS_LABELS, MINUTE_STATUS_TONE, MINUTE_MODULE_LABELS } from "@/features/convivencia/labels";

export const metadata: Metadata = { title: "Acta — Convivencia Educativa" };

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="mb-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{value}</p>
    </div>
  );
}

export default async function ActaDetailPage({ params }: { params: Promise<{ id: string; minuteId: string }> }) {
  const { id, minuteId } = await params;
  const minute = await getCaseMinute(minuteId);
  if (!minute || minute.case_id !== id) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/plataforma/convivencia/casos/${id}`} className="text-xs font-medium text-brand-700 hover:underline">
        ← Caso N.º {minute.case_folio}
      </Link>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">
          {MINUTE_TYPE_LABELS[minute.minute_type]} — {formatDate(minute.occurred_on)}
        </h2>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">{MINUTE_MODULE_LABELS[minute.module]}</Badge>
          <Badge tone={MINUTE_STATUS_TONE[minute.status]}>{MINUTE_STATUS_LABELS[minute.status]}</Badge>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`/plataforma/api/case-minutes/${minute.id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-slate-50"
        >
          Generar PDF <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a
          href={`/plataforma/api/case-minutes/${minute.id}/pdf?director=1`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Generar PDF (con firma Director)
        </a>
        <CaseMinuteSignedUpload minuteId={minute.id} />
        {minute.status === "borrador" && <FinalizeMinuteButton minuteId={minute.id} module={minute.module} />}
      </div>

      <Card className="mt-4">
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Fecha / hora / lugar</p>
              <p className="mt-0.5 text-sm text-slate-700">
                {formatDate(minute.occurred_on)}
                {minute.occurred_time ? ` · ${minute.occurred_time.slice(0, 5)}` : ""}
                {minute.location ? ` · ${minute.location}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Responsable</p>
              <p className="mt-0.5 text-sm text-slate-700">{minute.responsible_name}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Estudiante(s)</p>
              <p className="mt-0.5 text-sm text-slate-700">
                {minute.students.map((s) => `${s.last_names}, ${s.first_names}`).join("; ") || "—"}
              </p>
            </div>
            {minute.guardian_name && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Apoderado/a</p>
                <p className="mt-0.5 text-sm text-slate-700">{minute.guardian_name}</p>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <Field label="Funcionario(s) presentes" value={minute.staff_present} />
            <Field label="Motivo" value={minute.reason} />
            <Field label="Antecedentes expuestos" value={minute.background} />
            <Field label="Descripción objetiva de los hechos" value={minute.facts_description} />
            <Field label="Versión o antecedentes aportados por el apoderado/a" value={minute.guardian_version} />
            <Field label="Acuerdos adoptados" value={minute.agreements} />
            <Field label="Compromisos del establecimiento" value={minute.school_commitments} />
            <Field label="Compromisos del apoderado/a" value={minute.guardian_commitments} />
            <Field label="Medidas o acciones a realizar" value={minute.measures} />
            {minute.followup_date && <Field label="Fecha de seguimiento" value={formatDate(minute.followup_date)} />}
            <Field label="Observaciones" value={minute.observations} />
          </div>
          <p className="mt-2 text-xs text-slate-400">Redactada por {minute.created_by_name}.</p>
        </CardBody>
      </Card>

      <Card className="mt-4">
        <CardBody>
          <h3 className="font-semibold text-slate-900">Acta firmada</h3>
          {minute.attachments.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {minute.attachments.map((a) => (
                <li key={a.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-sm text-slate-700">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  {a.file_name}
                  <span className="text-xs text-slate-400">{formatDate(a.created_at)}</span>
                  <ViewSignedAttachmentButton storagePath={a.storage_path} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-400">Todavía no se ha subido el acta firmada.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
