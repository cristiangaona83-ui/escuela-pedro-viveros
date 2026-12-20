"use client";

import { createClient } from "@/lib/supabase/client";
import type { GradeChangeReason } from "@/types/database";

export type { GradeChangeReason };

export const GRADE_CHANGE_REASON_LABEL: Record<GradeChangeReason, string> = {
  error_digitacion: "Error de digitación",
  correccion_docente: "Corrección docente",
  evaluacion_recuperativa: "Evaluación recuperativa",
  autorizacion_utp: "Autorización UTP",
  otro: "Otro",
};

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Deja el error completo de PostgREST/Postgres (code, details, hint) en
 * consola -- un mensaje "No se pudo guardar" no basta para diagnosticar si
 * falta la migración, un permiso RLS o un trigger que revirtió la operación.
 */
function logRpcError(rpcName: string, error: { message: string; code?: string; details?: string; hint?: string }) {
  console.error(`[grade-admin] ${rpcName} falló:`, {
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint,
  });
}

// TEMPORAL -- diagnóstico de la migración 0039 en producción. Esta página
// solo es alcanzable por director/utp/superadmin (ver ALLOWED_ROLES en
// evaluaciones/[evaluationId]/page.tsx), así que es seguro mostrarles el
// detalle técnico en el toast mientras se confirma la causa. Revertir a un
// mensaje genérico (quitar formatRpcError, volver a `error.message` a secas)
// una vez que guardar notas funcione correctamente en producción.
function formatRpcError(error: { message: string; code?: string; details?: string; hint?: string }, fallback: string): string {
  const parts = [error.message || fallback];
  if (error.code) parts.push(`código: ${error.code}`);
  if (error.details) parts.push(`detalle: ${error.details}`);
  if (error.hint) parts.push(`sugerencia: ${error.hint}`);
  return parts.join(" — ");
}

/**
 * Wrappers de las RPC administrativas de notas (ver migración 0039) --
 * siempre exigen motivo, y el registro en `grade_change_history` queda a
 * cargo del trigger de base de datos, no de este código.
 */
export async function setGradeAdministrative(params: {
  evaluationId: string;
  studentId: string;
  score: number;
  reason: GradeChangeReason;
  reasonNote?: string;
}): Promise<ActionResult> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_grade_administrative", {
    p_evaluation_id: params.evaluationId,
    p_student_id: params.studentId,
    p_score: params.score,
    p_reason: params.reason,
    p_reason_note: params.reasonNote,
  });
  if (error) {
    logRpcError("set_grade_administrative", error);
    return { ok: false, error: formatRpcError(error, "No se pudo guardar la nota.") };
  }
  return { ok: true };
}

export async function deleteGradeAdministrative(params: {
  evaluationId: string;
  studentId: string;
  reason: GradeChangeReason;
  reasonNote?: string;
}): Promise<ActionResult> {
  const supabase = createClient();
  const { error } = await supabase.rpc("delete_grade_administrative", {
    p_evaluation_id: params.evaluationId,
    p_student_id: params.studentId,
    p_reason: params.reason,
    p_reason_note: params.reasonNote,
  });
  if (error) {
    logRpcError("delete_grade_administrative", error);
    return { ok: false, error: formatRpcError(error, "No se pudo eliminar la nota.") };
  }
  return { ok: true };
}
