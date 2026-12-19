"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserX, AlertCircle, CheckCircle2, FileText, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField, Input } from "@/components/ui/Field";
import { todayInSantiago } from "@/lib/bulletin-schedule";
import { WITHDRAWAL_CERT_LABELS, type WithdrawalCertType } from "@/lib/withdrawal-roles";

type IssuedDocument = { id: string; cert_type: WithdrawalCertType; folio: string; pdf: "listo" | "pendiente" };
type Result = { documents: IssuedDocument[]; issueError: string | null };

/**
 * Registrar el retiro de un estudiante. Es un solo paso: al guardarlo, la
 * plataforma emite sola la Constancia de retiro y el Certificado de traslado
 * (supabase/migrations/0078_documentos_de_retiro.sql).
 */
export function WithdrawStudentButton({
  studentId,
  academicYearId,
  studentName,
  year,
  canViewDocuments,
}: {
  studentId: string;
  academicYearId: string;
  studentName: string;
  year?: number;
  /** Si quien retira puede abrir los documentos (si no, quedan en Certificados para quien corresponda). */
  canViewDocuments: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const today = todayInSantiago();

  function close() {
    if (loading) return;
    setOpen(false);
    setError(null);
    if (result) {
      setResult(null);
      router.refresh();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setError(null);
    const response = await fetch("/plataforma/api/retiros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student_id: studentId,
        academic_year_id: academicYearId,
        effective_date: String(form.get("effective_date") || ""),
        destination_school: String(form.get("destination_school") || ""),
        reason: String(form.get("reason") || ""),
      }),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setError(data.error ?? "No pudimos registrar el retiro.");
      return;
    }
    setResult({ documents: data.documents ?? [], issueError: data.issue_error ?? null });
  }

  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50"
      >
        <UserX className="h-4 w-4" /> Registrar retiro
      </Button>

      <Modal open={open} onClose={close} title={result ? "Retiro registrado" : "Registrar retiro"}>
        {result ? (
          <div className="space-y-4 text-sm">
            <p className="flex items-start gap-2 text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              El retiro de {studentName} quedó registrado.
            </p>
            {result.issueError || result.documents.length === 0 ? (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                Los documentos quedaron pendientes. Se pueden emitir desde Certificados, sin repetir el retiro.
              </p>
            ) : (
              <div>
                <p className="mb-2 text-slate-600">Se emitieron automáticamente:</p>
                <ul className="space-y-1.5">
                  {result.documents.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-800">{WITHDRAWAL_CERT_LABELS[d.cert_type]}</span>
                        <span className="block whitespace-nowrap text-xs text-slate-500">Folio {d.folio}</span>
                      </span>
                      {canViewDocuments && (
                        <a
                          href={`/plataforma/api/certificados/retiro/${d.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-brand-700 hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" /> Abrir PDF
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-500">
                  Quedan guardados en{" "}
                  {canViewDocuments ? (
                    <Link href="/plataforma/certificados" className="font-medium text-brand-700 hover:underline">Certificados</Link>
                  ) : (
                    "Certificados"
                  )}{" "}
                  y en la ficha del estudiante.
                </p>
              </div>
            )}
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={close}>Cerrar</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-slate-600">
              Se cerrará la matrícula{year ? ` ${year}` : ""} de <span className="font-semibold text-slate-800">{studentName}</span> y se
              emitirán su Constancia de retiro y su Certificado de traslado.
            </p>
            <FormField label="Fecha efectiva del retiro" htmlFor="effective_date" required>
              <Input id="effective_date" name="effective_date" type="date" required defaultValue={today} max={today} />
            </FormField>
            <FormField label="Establecimiento de destino" htmlFor="destination_school" hint="Opcional. Si se indica, aparece en el Certificado de traslado.">
              <Input id="destination_school" name="destination_school" autoComplete="off" placeholder="Ej.: Escuela Básica Los Aromos" />
            </FormField>
            <FormField label="Motivo" htmlFor="reason" hint="Opcional. Queda en la ficha y en la bitácora; no aparece en los documentos.">
              <Input id="reason" name="reason" autoComplete="off" />
            </FormField>
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={close} disabled={loading}>Cancelar</Button>
              <Button type="submit" size="sm" disabled={loading} className="bg-red-600 hover:bg-red-700 focus-visible:ring-red-600">
                {loading ? "Registrando…" : "Registrar retiro"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
