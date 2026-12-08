"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import type { YearEndStatus } from "@/types/database";

/** Registra la situación final oficial de un estudiante (RLS: Dirección, UTP y Superadmin). */
export function FinalResultSelect({
  studentId,
  studentName,
  academicYearId,
  status,
  allowRepeat = false,
}: {
  studentId: string;
  studentName: string;
  academicYearId: string;
  status: YearEndStatus | null;
  /** Desde 2026 la repitencia solo se resuelve desde el análisis individual. */
  allowRepeat?: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState<YearEndStatus | "">(status ?? "");
  const [saving, setSaving] = useState(false);

  async function handleChange(next: YearEndStatus | "") {
    const previous = value;
    setValue(next);
    setSaving(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = next
      ? await supabase
          .from("year_end_results")
          .upsert(
            { student_id: studentId, academic_year_id: academicYearId, status: next, decided_by: auth.user?.id ?? null },
            { onConflict: "student_id,academic_year_id" }
          )
      : await supabase.from("year_end_results").delete().eq("student_id", studentId).eq("academic_year_id", academicYearId);
    setSaving(false);
    if (error) {
      setValue(previous);
      window.alert("No se pudo guardar la situación final. Inténtalo de nuevo.");
      return;
    }
    await supabase.rpc("log_audit", {
      p_action: "registrar_situacion_final",
      p_module: "informes",
      p_entity: "year_end_results",
      p_entity_id: studentId,
      p_details: { academic_year_id: academicYearId, antes: previous || null, ahora: next || null },
    });
    router.refresh();
  }

  return (
    <select
      aria-label={`Situación final de ${studentName}`}
      value={value}
      disabled={saving}
      onChange={(e) => void handleChange(e.target.value as YearEndStatus | "")}
      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 disabled:opacity-50"
    >
      <option value="">Sin registrar</option>
      <option value="promovido">Promovido/a</option>
      {allowRepeat && <option value="repitente">Reprobado/a</option>}
    </select>
  );
}

/** Marca como promovidos a quienes cumplen los requisitos y aún no tienen situación. El resto requiere análisis. */
export function MarkPromotedButton({ academicYearId, studentIds }: { academicYearId: string; studentIds: string[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function handleClick() {
    if (
      !window.confirm(
        `¿Registrar como PROMOVIDOS/AS a los ${studentIds.length} estudiantes que cumplen los requisitos y no tienen situación final?\n\nNo incluye casos que requieren análisis ni con antecedentes incompletos.`
      )
    ) {
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    // Solo inserta: nunca pisa una situación ya registrada por otra persona.
    const { error } = await supabase.from("year_end_results").upsert(
      studentIds.map((id) => ({ student_id: id, academic_year_id: academicYearId, status: "promovido" as const, decided_by: auth.user?.id ?? null })),
      { onConflict: "student_id,academic_year_id", ignoreDuplicates: true }
    );
    setSaving(false);
    if (error) {
      window.alert("No se pudo guardar. Inténtalo de nuevo.");
      return;
    }
    await supabase.rpc("log_audit", {
      p_action: "registrar_situacion_final_curso",
      p_module: "informes",
      p_entity: "year_end_results",
      p_details: { academic_year_id: academicYearId, student_ids: studentIds },
    });
    router.refresh();
  }

  return (
    <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => void handleClick()}>
      <CheckCheck className="h-4 w-4" /> {saving ? "Guardando…" : `Marcar ${studentIds.length} que cumplen como promovidos`}
    </Button>
  );
}
