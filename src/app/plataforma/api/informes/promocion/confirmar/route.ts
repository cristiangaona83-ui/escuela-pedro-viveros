import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getStudentPromotion, snapshotOf } from "@/services/promotion";
import { getHomeroomTeacherName } from "@/services/students";
import { PROMOTION_CONFIRM_ROLES } from "@/lib/promotion";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const runtime = "nodejs";

/**
 * Registro de la resolución (Dirección o UTP). Los antecedentes académicos que
 * quedan fijados los calcula el servidor, no el navegador; la base de datos
 * vuelve a validar el permiso y que el procedimiento esté completo.
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, PROMOTION_CONFIRM_ROLES)) {
    return NextResponse.json({ error: "Solo Dirección o UTP pueden registrar la resolución" }, { status: 403 });
  }
  const supabase = await createClient();

  const { student_id, academic_year_id, resolution } = await request.json();
  if (!student_id || !academic_year_id) return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
  const { data: year } = await supabase.from("academic_years").select("year").eq("id", academic_year_id).maybeSingle();
  if (!year) return NextResponse.json({ error: "Año no encontrado" }, { status: 404 });

  const row = await getStudentPromotion(student_id, academic_year_id, year.year);
  if (!row?.case) return NextResponse.json({ error: "Primero abre el análisis de este estudiante" }, { status: 400 });
  const snapshot = snapshotOf(row, await getHomeroomTeacherName(row.courseId));
  const p_snapshot = snapshot as unknown as Record<string, unknown>;

  // Con `resolution` es el registro directo; sin ella, la confirmación del análisis detallado.
  const { error } = resolution
    ? await supabase.rpc("register_promotion_resolution", { p_case_id: row.case.id, p: resolution, p_snapshot })
    : await supabase.rpc("confirm_promotion_case", { p_case_id: row.case.id, p_snapshot });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
