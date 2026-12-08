import { AlertTriangle, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getContinuity } from "@/services/continuity";
import { requestAlerts, runKey } from "@/lib/continuity";
import type { PrematriculaRequestRow } from "@/types/database";

/** Antes de matricular una solicitud: curso actual, curso proyectado y avisos. No cambia nada. */
export async function RequestContinuity({ request }: { request: PrematriculaRequestRow }) {
  if (request.status === "matriculada") return null;

  const supabase = await createClient();
  const [{ data: campaign }, { data: sameRun }] = await Promise.all([
    supabase.from("prematricula_campaigns").select("academic_year_id").eq("id", request.campaign_id).maybeSingle(),
    supabase.from("prematricula_requests").select("student_run").neq("status", "rechazada"),
  ]);
  if (!campaign) return null;

  const key = runKey(request.student_run);
  const { byRun, previousYear } = await getContinuity(campaign.academic_year_id);
  const student = byRun.get(key) ?? null;
  const alerts = requestAlerts({
    levelRequested: request.level_requested,
    admissionType: request.admission_type,
    student,
    sameRunRequests: key ? (sameRun ?? []).filter((r) => runKey(r.student_run) === key).length : 1,
  });

  return (
    <div className="mt-4 space-y-2">
      {student?.previousCourse && (
        <p className="flex items-start gap-2 rounded-lg bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            En {previousYear}: <strong>{student.previousCourse}</strong>.{" "}
            {student.projectedLevel ? <>Curso proyectado: <strong>{student.projectedLevel}</strong></> : "Egresa del establecimiento"}
            {student.basis === "provisional" ? " (provisional: sin situación final registrada)." : ` (${student.basis}).`}
          </span>
        </p>
      )}
      {alerts.map((a) => (
        <p key={a} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {a}
        </p>
      ))}
    </div>
  );
}
