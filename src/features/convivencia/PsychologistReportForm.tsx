"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Save, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import type { PsychologistReportTypeRow } from "@/types/database";

export interface StudentOption {
  id: string;
  first_names: string;
  last_names: string;
}
export interface CaseOption {
  id: string;
  folio: string;
  title: string;
}

/** Informe profesional del psicólogo (borrador o finalizado). No incluye
 * campos de diagnóstico clínico -- deliberadamente. */
export function PsychologistReportForm({
  reportTypes,
  students,
  cases,
}: {
  reportTypes: PsychologistReportTypeRow[];
  students: StudentOption[];
  cases: CaseOption[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<"borrador" | "finalizada" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status: "borrador" | "finalizada" = submitter?.value === "finalizada" ? "finalizada" : "borrador";
    setLoading(status);
    setError(null);
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(null);
      setError("Sesión no válida.");
      return;
    }

    const payload = {
      report_type_id: String(form.get("report_type_id") || ""),
      student_id: String(form.get("student_id") || ""),
      case_id: String(form.get("case_id") || "") || null,
      report_date: String(form.get("report_date") || ""),
      reason: String(form.get("reason") || "").trim() || null,
      background: String(form.get("background") || "").trim() || null,
      actions_taken: String(form.get("actions_taken") || "").trim() || null,
      professional_observations: String(form.get("professional_observations") || "").trim() || null,
      agreements: String(form.get("agreements") || "").trim() || null,
      institutional_recommendations: String(form.get("institutional_recommendations") || "").trim() || null,
      followup: String(form.get("followup") || "").trim() || null,
      next_review_date: String(form.get("next_review_date") || "") || null,
      status,
      professional_id: user.id,
      finalized_at: status === "finalizada" ? new Date().toISOString() : null,
      finalized_by: status === "finalizada" ? user.id : null,
      created_by: user.id,
    };
    if (!payload.report_type_id || !payload.student_id || !payload.report_date) {
      setLoading(null);
      setError("Selecciona el tipo de informe, el estudiante y la fecha.");
      return;
    }

    const { data: report, error: insertError } = await supabase.from("psychologist_reports").insert(payload).select("id").single();
    if (insertError || !report) {
      setLoading(null);
      setError("No pudimos guardar el informe.");
      return;
    }

    await supabase.rpc("log_audit", {
      p_action: status === "finalizada" ? "finalizar_informe_psicologo" : "crear_informe_psicologo",
      p_module: "convivencia",
      p_entity: "psychologist_reports",
      p_entity_id: report.id,
      p_details: { status },
    });

    setLoading(null);
    router.push(`/plataforma/convivencia/informes/${report.id}`);
    router.refresh();
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Tipo de informe" htmlFor="report_type_id" required>
          <Select id="report_type_id" name="report_type_id" required defaultValue="">
            <option value="" disabled>
              Selecciona…
            </option>
            {reportTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Estudiante" htmlFor="student_id" required>
          <Select id="student_id" name="student_id" required defaultValue="">
            <option value="" disabled>
              Selecciona…
            </option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.last_names}, {s.first_names}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Fecha" htmlFor="report_date" required>
          <Input id="report_date" name="report_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        </FormField>
      </div>

      {cases.length > 0 && (
        <FormField label="Caso de Convivencia asociado" htmlFor="case_id" hint="Opcional">
          <Select id="case_id" name="case_id" defaultValue="">
            <option value="">Sin caso asociado</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                N.º {c.folio} — {c.title}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      <FormField label="Motivo" htmlFor="reason">
        <Textarea id="reason" name="reason" rows={2} />
      </FormField>
      <FormField label="Antecedentes relevantes" htmlFor="background">
        <Textarea id="background" name="background" rows={2} />
      </FormField>
      <FormField label="Acciones realizadas" htmlFor="actions_taken">
        <Textarea id="actions_taken" name="actions_taken" rows={2} />
      </FormField>
      <FormField label="Observaciones profesionales" htmlFor="professional_observations">
        <Textarea id="professional_observations" name="professional_observations" rows={3} />
      </FormField>
      <FormField label="Acuerdos" htmlFor="agreements">
        <Textarea id="agreements" name="agreements" rows={2} />
      </FormField>
      <FormField label="Recomendaciones institucionales" htmlFor="institutional_recommendations">
        <Textarea id="institutional_recommendations" name="institutional_recommendations" rows={2} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Seguimiento" htmlFor="followup" hint="Opcional">
          <Textarea id="followup" name="followup" rows={2} />
        </FormField>
        <FormField label="Fecha próxima revisión" htmlFor="next_review_date" hint="Opcional">
          <Input id="next_review_date" name="next_review_date" type="date" />
        </FormField>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="save_action" value="borrador" variant="ghost" disabled={loading !== null}>
          {loading === "borrador" ? "Guardando…" : "Guardar borrador"}
        </Button>
        <Button type="submit" name="save_action" value="finalizada" disabled={loading !== null}>
          <Save className="h-4 w-4" /> {loading === "finalizada" ? "Finalizando…" : "Finalizar informe"}
        </Button>
      </div>
    </form>
  );
}
