import type { Metadata } from "next";
import Link from "next/link";
import { Plus, School, Briefcase, UserCog } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { listCourses, levelSortIndex } from "@/services/courses";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";

export const metadata: Metadata = { title: "Cursos" };

const WRITE_ROLES = ["director", "utp", "superadmin"] as const;

export default async function CursosPlataformaPage() {
  const [rows, session] = await Promise.all([listCourses(), getSessionContext()]);
  const courses = rows.slice().sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"));
  const allowedToWrite = canWrite(session?.roles ?? [], [...WRITE_ROLES]);

  return (
    <div>
      <Breadcrumbs items={[{ label: "Gestión Pedagógica", href: "/plataforma/areas/utp" }, { label: "Cursos" }]} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Cursos</h1>
          <p className="mt-1 text-sm text-slate-500">Gestión de niveles, jefaturas y asignaciones docentes.</p>
        </div>
        {allowedToWrite && (
          <div className="flex flex-wrap gap-2">
            <LinkButton href="/plataforma/cursos/material" variant="secondary">
              Material por curso (web)
            </LinkButton>
            <LinkButton href="/plataforma/cursos/jefaturas" variant="secondary">
              <UserCog className="h-4 w-4" /> Jefaturas
            </LinkButton>
            <LinkButton href="/plataforma/cursos/carga-docente" variant="secondary">
              <Briefcase className="h-4 w-4" /> Carga docente
            </LinkButton>
            <LinkButton href="/plataforma/cursos/nuevo">
              <Plus className="h-4 w-4" /> Nuevo curso
            </LinkButton>
          </div>
        )}
      </div>

      <div className="mt-6">
        {courses.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => {
              const year = (c as unknown as { academic_years: { year: number } | null }).academic_years?.year;
              const teacher = (c as unknown as { profiles: { full_name: string } | null }).profiles?.full_name ?? c.homeroom_name;
              return (
                <Link key={c.id} href={`/plataforma/cursos/${c.id}`}>
                  <Card className="h-full transition-shadow hover:shadow-md">
                    <CardBody>
                      <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                          <School className="h-5 w-5" />
                        </span>
                        {year && <Badge tone="neutral">{year}</Badge>}
                      </div>
                      <h3 className="mt-3 font-semibold text-slate-900">
                        {c.level} {c.letter}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">{teacher ?? "Sin profesor jefe asignado"}</p>
                      {c.combined_group && <Badge tone="accent" className="mt-2">Curso combinado</Badge>}
                    </CardBody>
                  </Card>
                </Link>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={School} title="Sin cursos creados" description="Crea el primer curso para comenzar a matricular estudiantes y asignar docentes." />
        )}
      </div>
    </div>
  );
}
