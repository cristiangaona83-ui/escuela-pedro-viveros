import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { ContactAgendaDocument } from "@/lib/pdf/ContactAgendaDocument";
import { getContactAgenda } from "@/services/contact-agenda";
import { listAcademicYears } from "@/services/courses";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { AGENDA_FROM_YEAR } from "@/lib/contact-agenda";
import { formatDate, slugify } from "@/lib/utils";
import { santiagoToday } from "@/config/enrollment";
import { ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

export const runtime = "nodejs";

/**
 * Agenda de contactos en PDF.
 *  - GET ?year=<id>               todos los cursos, con portada.
 *  - GET ?year=<id>&curso=<id>    solo ese curso.
 *  - &descargar=1                 baja el archivo en vez de abrirlo para imprimir.
 */
export async function GET(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, ENROLLMENT_ROLES)) return NextResponse.json({ error: "No tienes permiso para ver la agenda" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const yearId = searchParams.get("year");
  const courseId = searchParams.get("curso");
  const year = (await listAcademicYears()).find((y) => y.id === yearId);
  if (!year || year.year < AGENDA_FROM_YEAR) return NextResponse.json({ error: "Año no válido" }, { status: 400 });

  const all = await getContactAgenda(year.id);
  if (!all) return NextResponse.json({ error: "No se pudo generar la agenda" }, { status: 500 });
  const courses = courseId ? all.filter((c) => c.id === courseId) : all;
  if (courseId && !courses.some((c) => c.students.length > 0)) {
    return NextResponse.json({ error: "Ese curso todavía no tiene estudiantes matriculados" }, { status: 404 });
  }

  const supabase = await createClient();
  await supabase.rpc("log_audit", {
    p_action: "generar_agenda_contactos",
    p_module: "matricula",
    p_entity: "academic_years",
    p_entity_id: year.id,
    p_details: { year: year.year, course: courseId ? courses[0]?.label : "todos" },
  });

  const buffer = await renderToBuffer(ContactAgendaDocument({ courses, year: String(year.year), issued: formatDate(santiagoToday()), cover: !courseId }));
  const name = `agenda-contactos-${year.year}${courseId ? `-${slugify(courses[0].label)}` : ""}.pdf`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${searchParams.get("descargar") ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
