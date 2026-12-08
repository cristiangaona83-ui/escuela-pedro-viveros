import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getRolloverPlan } from "@/services/year-rollover";

export const runtime = "nodejs";

const ALLOWED_ROLES = ["director", "utp", "superadmin"] as const;

/**
 * Traspaso de ESTRUCTURA de un año al siguiente: crea los cursos que falten en
 * el año destino (con sus cursos combinados) y, si se pide, les copia la
 * jefatura. No matricula, no egresa, no copia carga docente ni toca el año de
 * origen. Es una sola transacción y repetirlo no duplica nada.
 *
 * Body: { fromYearId, toYearId, copyHomeroom }
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "No tienes permiso para traspasar el año" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const fromYearId = typeof body?.fromYearId === "string" ? body.fromYearId : null;
  const toYearId = typeof body?.toYearId === "string" ? body.toYearId : null;
  if (!fromYearId || !toYearId || fromYearId === toYearId) {
    return NextResponse.json({ error: "Elige un año de origen y uno de destino distintos" }, { status: 400 });
  }

  const plan = await getRolloverPlan(fromYearId, toYearId);
  if (plan.courses.length === 0) {
    return NextResponse.json({ error: "El año de origen no tiene cursos activos" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rollover_academic_year", {
    p_from_year: fromYearId,
    p_to_year: toYearId,
    p_courses: plan.courses.map((c) => ({ level: c.level, letter: c.letter })),
    p_enrollments: [],
    p_graduates: [],
    p_copy_homeroom: body?.copyHomeroom === true,
    p_copy_assignments: false,
  });
  if (error) {
    console.error("[traspaso-anio] error", { message: error.message, details: error.details, hint: error.hint });
    return NextResponse.json({ error: "No se pudo realizar el traspaso. No se aplicó ningún cambio." }, { status: 500 });
  }

  return NextResponse.json({ summary: data });
}
