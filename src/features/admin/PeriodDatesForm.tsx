"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Fechas de inicio y término de un semestre. Con ellas el Informe Semestral
 * calcula la asistencia de ese semestre y no la del año completo.
 */
export function PeriodDatesForm({
  periodId,
  periodName,
  startDate,
  endDate,
}: {
  periodId: string;
  periodName: string;
  startDate: string | null;
  endDate: string | null;
}) {
  const router = useRouter();
  const [start, setStart] = useState(startDate ?? "");
  const [end, setEnd] = useState(endDate ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = start !== (startDate ?? "") || end !== (endDate ?? "");

  async function handleSave() {
    if (start && end && start > end) {
      window.alert("La fecha de término debe ser posterior a la de inicio.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("academic_periods")
      .update({ start_date: start || null, end_date: end || null })
      .eq("id", periodId)
      .select("id");
    setSaving(false);
    if (error || !data?.length) {
      window.alert("No se pudieron guardar las fechas.");
      return;
    }
    await supabase.rpc("log_audit", { p_action: "fechas_periodo", p_module: "academico", p_entity: "academic_periods", p_entity_id: periodId, p_details: { start, end } });
    router.refresh();
  }

  const input = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700";
  return (
    <span className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
      <input type="date" aria-label={`Inicio ${periodName}`} value={start} onChange={(e) => setStart(e.target.value)} className={input} />
      a
      <input type="date" aria-label={`Término ${periodName}`} value={end} onChange={(e) => setEnd(e.target.value)} className={input} />
      {dirty && (
        <button type="button" onClick={() => void handleSave()} disabled={saving} className="font-medium text-brand-700 hover:underline disabled:opacity-50">
          {saving ? "Guardando…" : "Guardar fechas"}
        </button>
      )}
    </span>
  );
}
