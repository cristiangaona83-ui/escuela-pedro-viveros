import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, School } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CourseResourceForm } from "@/features/course-resources/CourseResourceForm";
import { CourseResourceActions } from "@/features/course-resources/CourseResourceActions";
import { COURSE_SPACE_YEAR, RESOURCE_CATEGORIES, courseName } from "@/config/course-resources";
import { getCourseSpace } from "@/services/course-resources";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const metadata: Metadata = { title: "Material por curso" };

const ALLOWED_ROLES = ["director", "utp", "superadmin"] as const;

export default async function MaterialCursoPage() {
  const session = await getSessionContext();
  if (!canWrite(session?.roles ?? [], [...ALLOWED_ROLES])) redirect("/plataforma/cursos");
  const space = await getCourseSpace();

  return (
    <div>
      <Breadcrumbs items={[{ label: "Cursos", href: "/plataforma/cursos" }, { label: "Material por curso" }]} />
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">Material por curso {COURSE_SPACE_YEAR}</h1>
      <p className="mt-1 text-sm text-slate-500">Listas de útiles, horarios y avisos que las familias ven en la página web.</p>
      <Link href="/cursos/aula" target="_blank" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
        Ver la página publicada <ExternalLink className="h-3.5 w-3.5" />
      </Link>

      {!space ? (
        <div className="mt-6">
          <EmptyState icon={School} title="Todavía no está disponible" description="Falta ejecutar la migración 0084 o no hay cursos del año publicados." />
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="order-2 lg:order-1">
            <CardBody>
              <ul className="divide-y divide-slate-100">
                {space.courses.map((course) => {
                  const items = space.resources.filter((r) => r.course_id === course.id);
                  return (
                    <li key={course.id} className="py-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {courseName(course, space.courses)} <span className="font-normal text-slate-500">· {course.homeroom ?? "Sin jefatura"}</span>
                      </p>
                      {items.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-400">Sin material.</p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {items.map((item) => (
                            <li key={item.id} className="flex items-center justify-between gap-2">
                              <p className="min-w-0 text-sm text-slate-700">
                                <span className="text-slate-400">{RESOURCE_CATEGORIES[item.category]}: </span>
                                {item.file_url ? (
                                  <a href={item.file_url} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
                                    {item.title}
                                  </a>
                                ) : (
                                  item.title
                                )}{" "}
                                {!item.published && <Badge tone="neutral">Oculto</Badge>}
                              </p>
                              <CourseResourceActions resource={item} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
          <Card className="order-1 h-fit lg:order-2">
            <CardBody>
              <CourseResourceForm courses={space.courses.map((c) => ({ id: c.id, name: courseName(c, space.courses) }))} />
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
