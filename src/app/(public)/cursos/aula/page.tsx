import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download, UserRound, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/public/PageHeader";
import { COURSE_SPACE_YEAR, RESOURCE_CATEGORIES, SUPPLY_LISTS, assistantsFor, supplyListsFor, type SupplyList } from "@/config/course-resources";
import { getCourseSpace } from "@/services/course-resources";

export const metadata: Metadata = {
  title: `Cursos ${COURSE_SPACE_YEAR}: profesores jefes y listas de útiles`,
  description: `Profesor o profesora jefe de cada curso ${COURSE_SPACE_YEAR}, listas de útiles y avisos.`,
};

function SupplyListLink({ list, className }: { list: SupplyList; className?: string }) {
  return (
    <li className={className}>
      <p className="text-sm font-medium text-slate-900">Lista de útiles {list.label}</p>
      <a
        href={list.file}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden /> Ver o descargar (PDF)
        <span className="sr-only"> lista de útiles {list.label}</span>
      </a>
    </li>
  );
}

export default async function CursosAulaPage() {
  const space = await getCourseSpace();

  return (
    <>
      <PageHeader eyebrow={`Año escolar ${COURSE_SPACE_YEAR}`} title="Cursos, jefaturas y listas de útiles" />

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <Link href="/cursos" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a Docentes y Asistentes
        </Link>

        {!space ? (
          <>
            <p className="mt-6 text-slate-600">La información de jefaturas de los cursos {COURSE_SPACE_YEAR} se publicará próximamente.</p>
            <h2 className="mt-10 text-xl font-semibold text-slate-900">Listas de útiles</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SUPPLY_LISTS.map((list) => (
                <SupplyListLink key={list.file} list={list} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {space.courses.map((course) => {
              const items = space.resources.filter((r) => course.ids.includes(r.course_id) && r.published);
              const supplies = supplyListsFor(course.levels);
              const assistants = assistantsFor(course.levels);
              return (
                <article key={course.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-semibold text-slate-900">{course.name}</h2>
                  <p className="mt-2 flex items-start gap-2 text-sm text-slate-600">
                    <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                    <span>
                      <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">Jefatura</span>
                      {course.homeroom ?? "Por confirmar"}
                    </span>
                  </p>
                  {assistants.map((a) => (
                    <p key={a.name} className="mt-2 flex items-start gap-2 text-sm text-slate-600">
                      <UsersRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                      <span>
                        <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">{a.role}</span>
                        {a.name}
                      </span>
                    </p>
                  ))}

                  <ul className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    {supplies.map((list) => (
                      <SupplyListLink key={list.file} list={list} />
                    ))}
                    {items.length === 0 && supplies.length === 0 && <li className="text-sm text-slate-400">Aún no hay material publicado.</li>}
                    {items.map((item) => (
                      <li key={item.id}>
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{RESOURCE_CATEGORIES[item.category]}</p>
                        <p className="text-sm font-medium text-slate-900">{item.title}</p>
                        {item.description && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{item.description}</p>}
                        {item.file_url && (
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                          >
                            <Download className="h-4 w-4 shrink-0" aria-hidden /> Ver o descargar
                            <span className="sr-only"> {item.title}</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
