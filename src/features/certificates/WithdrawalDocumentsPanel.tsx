"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, Search, AlertCircle, Clock, UserX } from "lucide-react";
import { Input } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate, formatRun } from "@/lib/utils";
import { WITHDRAWAL_CERT_LABELS, WITHDRAWAL_CERT_TYPES } from "@/lib/withdrawal-roles";
import type { WithdrawalRow } from "@/services/withdrawal-documents";

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.\-\s]/g, "");
}

/** Emite los documentos que le falten a un retiro (sin repetir el retiro). */
function IssuePendingButton({ withdrawalId }: { withdrawalId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setLoading(true);
    setError(null);
    const response = await fetch(`/plataforma/api/retiros/${withdrawalId}/emitir`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudieron emitir los documentos.");
      return;
    }
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-800 disabled:opacity-50"
      >
        {loading ? "Emitiendo…" : "Emitir documentos pendientes"}
      </button>
      {error && (
        <span className="flex items-center gap-1 text-[11px] text-red-600">
          <AlertCircle className="h-3 w-3 shrink-0" /> {error}
        </span>
      )}
    </span>
  );
}

/**
 * Constancias de retiro y Certificados de traslado, por retiro. Incluye a los
 * estudiantes que ya no están en la lista de alumnos activos.
 */
export function WithdrawalDocumentsPanel({ withdrawals }: { withdrawals: WithdrawalRow[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return withdrawals;
    return withdrawals.filter((w) => normalize(`${w.student_name} ${w.student_run}`).includes(q));
  }, [withdrawals, query]);

  if (withdrawals.length === 0) {
    return <EmptyState icon={UserX} title="Sin retiros registrados" description="Al registrar un retiro, sus documentos aparecerán aquí automáticamente." />;
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o RUN…" className="pl-9" />
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500">Sin resultados.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {filtered.map((w) => {
            const missing = WITHDRAWAL_CERT_TYPES.filter((t) => !w.documents.some((d) => d.cert_type === t));
            return (
              <li key={w.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{w.student_name}</p>
                    <p className="text-xs text-slate-500">
                      RUN {formatRun(w.student_run)} · {w.course_label} · {w.school_year} · Retiro: {formatDate(w.effective_date)}
                      {w.destination_school ? ` · Destino: ${w.destination_school}` : ""}
                    </p>
                  </div>
                  {missing.length > 0 && <IssuePendingButton withdrawalId={w.id} />}
                </div>
                {w.documents.length > 0 && (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {w.documents.map((d) => (
                      <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-800">{WITHDRAWAL_CERT_LABELS[d.cert_type]}</span>
                          <span className="text-slate-500">
                            Folio {d.folio}
                            {d.status !== "vigente" && <span className="ml-1 text-red-600">({d.status})</span>}
                            {!d.storage_path && (
                              <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700" title="El PDF se genera y se guarda al abrirlo por primera vez">
                                <Clock className="h-3 w-3" /> PDF por generar
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-3 font-medium text-brand-700">
                          <a href={`/plataforma/api/certificados/retiro/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                            <FileText className="h-3.5 w-3.5" /> Abrir
                          </a>
                          <a href={`/plataforma/api/certificados/retiro/${d.id}/pdf?descargar=1`} className="inline-flex items-center gap-1 hover:underline">
                            <Download className="h-3.5 w-3.5" /> Descargar
                          </a>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {missing.length > 0 && (
                  <p className="mt-2 text-xs text-amber-700">
                    Pendiente: {missing.map((t) => WITHDRAWAL_CERT_LABELS[t]).join(" y ")}.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
