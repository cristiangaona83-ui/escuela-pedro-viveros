"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { ReportMode } from "@/types/database";

/** Cómo aparece la asignatura en los informes académicos; guarda apenas se cambia. */
export function ReportModeSelect({ subjectId, subjectName, reportMode }: { subjectId: string; subjectName: string; reportMode: ReportMode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleChange(value: ReportMode) {
    setLoading(true);
    const { error } = await createClient().from("subjects").update({ report_mode: value }).eq("id", subjectId);
    setLoading(false);
    if (error) {
      window.alert("No pudimos actualizar la forma de evaluación.");
      return;
    }
    router.refresh();
  }

  return (
    <select
      aria-label={`En los informes, ${subjectName}`}
      value={reportMode}
      onChange={(e) => void handleChange(e.target.value as ReportMode)}
      disabled={loading}
      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 disabled:opacity-50"
    >
      <option value="nota">Nota (promedia)</option>
      <option value="concepto">Concepto (no promedia)</option>
    </select>
  );
}
