import { createClient } from "@/lib/supabase/server";
import { COURSE_SPACE_YEAR, courseRooms, type CourseRoom } from "@/config/course-resources";
import type { CourseResourceRow } from "@/types/database";

/** Cursos del año con su jefatura y el material visible para quien consulta (RLS). null = aún no disponible. */
export async function getCourseSpace(): Promise<{ courses: CourseRoom[]; resources: CourseResourceRow[] } | null> {
  try {
    const supabase = await createClient();
    const { data: courses, error } = await supabase.rpc("public_courses", { p_year: COURSE_SPACE_YEAR });
    if (error || !courses?.length) return null;
    const { data: resources } = await supabase
      .from("course_resources")
      .select("*")
      .in("course_id", courses.map((c) => c.id))
      .order("created_at", { ascending: true });
    return { courses: courseRooms(courses), resources: (resources ?? []) as CourseResourceRow[] };
  } catch {
    return null;
  }
}
