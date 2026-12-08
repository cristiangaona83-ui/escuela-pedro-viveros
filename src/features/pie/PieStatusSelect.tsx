"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { PIE_OPTIONS, type PieStatus } from "@/lib/pie";

/** Confirma o corrige la situación PIE de una matrícula. El botón aparece solo si cambió. */
export function PieStatusSelect({ enrollmentId, status, label }: { enrollmentId: string; status: PieStatus; label: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState<PieStatus>(status);
  const [value, setValue] = useState<PieStatus>(status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function save() {
    setSaving(true);
    setError(false);
    const { error: rpcError } = await createClient().rpc("set_enrollment_pie_status", { p_enrollment_id: enrollmentId, p_status: value });
    setSaving(false);
    if (rpcError) {
      console.error("[pie] no se pudo guardar la situación", rpcError.message);
      setError(true);
      return;
    }
    setSaved(value);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label={label} className="min-w-0 flex-1" value={value} onChange={(e) => setValue(e.target.value as PieStatus)}>
        {PIE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </Select>
      {value !== saved && (
        <Button type="button" size="sm" onClick={save} disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
      )}
      {error && <p className="w-full text-xs text-red-700">No se pudo guardar. Inténtalo de nuevo.</p>}
    </div>
  );
}
