"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Save, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import type { StudentName } from "@/services/convivencia";
import type { GuardianOption } from "@/features/convivencia/InterviewForm";
import type { CaseMinuteModule, CaseMinuteType } from "@/types/database";

/** Redacción de un Acta de Caso (Convivencia Educativa o Inspectoría
 * General, según `module`). Se guarda como borrador o finalizada; una vez
 * finalizada, solo director/superadmin pueden seguir editándola (RLS). */
export function CaseMinuteForm({
  caseId,
  module: minuteModule,
  students,
  guardians,
}: {
  caseId: string;
  module: CaseMinuteModule;
  students: StudentName[];
  guardians: GuardianOption[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<"borrador" | "finalizada" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [minuteType, setMinuteType] = useState<CaseMinuteType>("entrevista");

  function toggleStudent(id: string) {
    setSelectedStudents((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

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
      case_id: caseId,
      module: minuteModule,
      minute_type: minuteType,
      status,
      occurred_on: String(form.get("occurred_on") || ""),
      occurred_time: String(form.get("occurred_time") || "") || null,
      location: String(form.get("location") || "").trim() || null,
      guardian_id: String(form.get("guardian_id") || "") || null,
      staff_present: String(form.get("staff_present") || "").trim() || null,
      reason: String(form.get("reason") || "").trim() || null,
      background: String(form.get("background") || "").trim() || null,
      facts_description: String(form.get("facts_description") || "").trim() || null,
      guardian_version: String(form.get("guardian_version") || "").trim() || null,
      agreements: String(form.get("agreements") || "").trim() || null,
      school_commitments: String(form.get("school_commitments") || "").trim() || null,
      guardian_commitments: String(form.get("guardian_commitments") || "").trim() || null,
      measures: String(form.get("measures") || "").trim() || null,
      followup_date: String(form.get("followup_date") || "") || null,
      observations: String(form.get("observations") || "").trim() || null,
      responsible_id: user.id,
      finalized_at: status === "finalizada" ? new Date().toISOString() : null,
      finalized_by: status === "finalizada" ? user.id : null,
      created_by: user.id,
    };
    if (!payload.occurred_on) {
      setLoading(null);
      setError("Ingresa la fecha.");
      return;
    }

    const { data: minute, error: insertError } = await supabase.from("case_minutes").insert(payload).select("id").single();
    if (insertError || !minute) {
      setLoading(null);
      setError("No pudimos guardar el acta.");
      return;
    }

    if (selectedStudents.length > 0) {
      await supabase
        .from("case_minute_students")
        .insert(selectedStudents.map((studentId) => ({ minute_id: minute.id, student_id: studentId })));
    }

    await supabase.rpc("log_audit", {
      p_action: status === "finalizada" ? "finalizar_acta_caso" : "crear_acta_caso",
      p_module: minuteModule,
      p_entity: "case_minutes",
      p_entity_id: minute.id,
      p_details: { case_id: caseId, minute_type: minuteType, status },
    });

    setLoading(null);
    router.push(`/plataforma/convivencia/casos/${caseId}/actas/${minute.id}`);
    router.refresh();
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Tipo de acta" htmlFor="minute_type" required>
          <Select id="minute_type" name="minute_type" value={minuteType} onChange={(e) => setMinuteType(e.target.value as CaseMinuteType)}>
            <option value="entrevista">Entrevista</option>
            <option value="reunion">Reunión</option>
          </Select>
        </FormField>
        <FormField label="Fecha" htmlFor="occurred_on" required>
          <Input id="occurred_on" name="occurred_on" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        </FormField>
        <FormField label="Hora" htmlFor="occurred_time" hint="Opcional">
          <Input id="occurred_time" name="occurred_time" type="time" />
        </FormField>
      </div>

      <FormField label="Lugar" htmlFor="location" hint="Opcional">
        <Input id="location" name="location" />
      </FormField>

      {students.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Estudiante(s) involucrado(s)</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {students.map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={selectedStudents.includes(s.id)} onChange={() => toggleStudent(s.id)} className="h-3.5 w-3.5 rounded border-slate-300" />
                {s.last_names}, {s.first_names}
              </label>
            ))}
          </div>
        </div>
      )}

      {guardians.length > 0 && (
        <FormField label="Apoderado/a" htmlFor="guardian_id" hint="Opcional">
          <Select id="guardian_id" name="guardian_id" defaultValue="">
            <option value="">Sin especificar</option>
            {guardians.map((g) => (
              <option key={g.id} value={g.id}>
                {g.full_name} ({g.studentLabel})
              </option>
            ))}
          </Select>
        </FormField>
      )}

      <FormField label="Funcionario(s) presentes" htmlFor="staff_present" hint="Opcional">
        <Textarea id="staff_present" name="staff_present" rows={2} />
      </FormField>

      <FormField label="Motivo de la entrevista o reunión" htmlFor="reason">
        <Textarea id="reason" name="reason" rows={2} />
      </FormField>
      <FormField label="Antecedentes expuestos" htmlFor="background">
        <Textarea id="background" name="background" rows={2} />
      </FormField>
      <FormField label="Descripción objetiva de los hechos" htmlFor="facts_description">
        <Textarea id="facts_description" name="facts_description" rows={3} />
      </FormField>
      <FormField label="Versión o antecedentes aportados por el apoderado/a" htmlFor="guardian_version">
        <Textarea id="guardian_version" name="guardian_version" rows={2} />
      </FormField>
      <FormField label="Acuerdos adoptados" htmlFor="agreements">
        <Textarea id="agreements" name="agreements" rows={2} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Compromisos del establecimiento" htmlFor="school_commitments">
          <Textarea id="school_commitments" name="school_commitments" rows={2} />
        </FormField>
        <FormField label="Compromisos del apoderado/a" htmlFor="guardian_commitments">
          <Textarea id="guardian_commitments" name="guardian_commitments" rows={2} />
        </FormField>
      </div>
      <FormField label="Medidas o acciones a realizar" htmlFor="measures">
        <Textarea id="measures" name="measures" rows={2} />
      </FormField>
      <FormField label="Fecha de seguimiento" htmlFor="followup_date" hint="Opcional">
        <Input id="followup_date" name="followup_date" type="date" />
      </FormField>
      <FormField label="Observaciones" htmlFor="observations" hint="Opcional">
        <Textarea id="observations" name="observations" rows={2} />
      </FormField>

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
          <Save className="h-4 w-4" /> {loading === "finalizada" ? "Finalizando…" : "Finalizar acta"}
        </Button>
      </div>
    </form>
  );
}
