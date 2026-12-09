"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import { CONFIRMATION_TEXT } from "@/lib/promotion";

/**
 * Promoción directa de quien cumple las notas pero tiene menos de 85% de
 * asistencia. La decisión la toma quien presiona y acepta la confirmación;
 * el Informe de Cierre agrega solo la observación del Decreto 67.
 */
export function PromoteByDecreeButton({
  studentId,
  studentName,
  yearId,
  confirmationText,
  incomplete,
}: {
  studentId: string;
  studentName: string;
  yearId: string;
  confirmationText?: string;
  incomplete: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function promote() {
    const message = [
      `Promover a ${studentName} conforme al Decreto 67.`,
      incomplete ? "Atención: hay asignaturas con notas pendientes." : null,
      confirmationText || CONFIRMATION_TEXT,
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!window.confirm(message)) return;
    setBusy(true);
    try {
      const { error } = await createClient().rpc("open_promotion_case", { p_student_id: studentId, p_year_id: yearId, p_reasons: ["asistencia"] });
      if (error) throw new Error(error.message);
      const response = await fetch("/plataforma/api/informes/promocion/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          academic_year_id: yearId,
          resolution: { status: "promovido", mode: "simplificado", fields: { confirmacion: "si" } },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo registrar la promoción.");
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "No se pudo registrar la promoción.");
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <Button type="button" size="sm" disabled={busy} onClick={() => void promote()}>
      {busy ? "Registrando…" : "Promover (Decreto 67)"}
    </Button>
  );
}
