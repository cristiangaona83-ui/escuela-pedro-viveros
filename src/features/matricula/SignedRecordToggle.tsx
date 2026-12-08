"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";

/** Constancia de que la ficha impresa fue firmada por el apoderado/a y quedó archivada. */
export function SignedRecordToggle({ enrollmentId, filedAt, studentName }: { enrollmentId: string; filedAt: string | null; studentName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function set(filed: boolean) {
    if (!filed && !window.confirm(`¿Anular la constancia de ficha archivada de ${studentName}?`)) return;
    setBusy(true);
    setError(false);
    const { error: rpcError } = await createClient().rpc("set_signed_record_filed", { p_enrollment_id: enrollmentId, p_filed: filed });
    setBusy(false);
    if (rpcError) {
      setError(true);
      return;
    }
    router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      {filedAt ? (
        <>
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> Archivada {formatDate(filedAt)}
          </span>
          <button type="button" disabled={busy} onClick={() => set(false)} className="text-slate-400 hover:underline">
            Anular
          </button>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => set(true)} className="rounded-md border border-slate-200 px-2 py-1 font-medium text-slate-600 hover:bg-slate-50">
          {busy ? "Guardando…" : "Marcar firmada y archivada"}
        </button>
      )}
      {error && <span className="text-red-700">No se pudo guardar</span>}
    </span>
  );
}
