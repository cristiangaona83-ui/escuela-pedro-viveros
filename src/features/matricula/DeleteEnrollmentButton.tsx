"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { createClient } from "@/lib/supabase/client";

/**
 * Elimina una matrícula ingresada por error (RPC delete_enrollment_by_error).
 * Distinto de "Registrar retiro": aquí la matrícula desaparece, y si el
 * estudiante no tenía historial en la escuela, también su ficha.
 */
export function DeleteEnrollmentButton({
  enrollmentId,
  studentName,
  courseLabel,
}: {
  enrollmentId: string;
  studentName: string;
  courseLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("delete_enrollment_by_error", {
      p_enrollment_id: enrollmentId,
      p_reason: reason.trim() || undefined,
    });
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message || "No pudimos eliminar la matrícula.");
      return;
    }
    setOpen(false);
    setReason("");
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-red-600 hover:underline">
        Eliminar
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={handleDelete}
        title="Eliminar matrícula ingresada por error"
        confirmLabel="Eliminar matrícula"
        requireTypedConfirmation
        loading={loading}
        description={
          <div className="space-y-3">
            <p>
              Se eliminará la matrícula de <span className="font-semibold text-slate-800">{studentName}</span> en{" "}
              <span className="font-semibold text-slate-800">{courseLabel}</span>, con su documentación y firmas.
            </p>
            <p>
              Si el estudiante no tiene historial en la escuela, también se borra su ficha. Si es alumno de años anteriores, su ficha se conserva.
            </p>
            <p className="text-xs text-slate-500">
              Usa esta opción solo para corregir errores. Si el estudiante deja la escuela, registra su <span className="font-medium">retiro</span> desde su ficha.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Motivo (opcional, queda en la bitácora)</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej.: matriculado en el curso equivocado"
                className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          </div>
        }
      />
    </>
  );
}
