import { createClient } from "@/lib/supabase/server";
import { COURSE_SPACE_YEAR, sortCourses } from "@/config/course-resources";
import type { CourseResourceRow } from "@/types/database";

export interface PublicCourseSpace {
  id: string;
  level: string;
  letter: string;
  homeroom: string | null;
}

/** Cursos del año con su jefatura y el material visible para quien consulta (RLS). null = aún no disponible. */
export async function getCourseSpace(): Promise<{ courses: PublicCourseSpace[]; resources: CourseResourceRow[] } | null> {
  try {
    const supabase = await createClient();
    const { data: courses, error } = await supabase.rpc("public_courses", { p_year: COURSE_SPACE_YEAR });
    if (error || !courses?.length) return null;
    const { data: resources } = await supabase
      .from("course_resources")
      .select("*")
      .in("course_id", (courses as PublicCourseSpace[]).map((c) => c.id))
      .order("created_at", { ascending: true });
    return { courses: sortCourses(courses as PublicCourseSpace[]), resources: (resources ?? []) as CourseResourceRow[] };
  } catch {
    return null;
  }
}
