import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { PageHeader } from "@/components/public/PageHeader";
import { COURSE_SPACE_YEAR, RESOURCE_CATEGORIES, SUPPLY_LISTS, supplyListsFor, type SupplyList } from "@/config/course-resources";
import { getCourseSpace } from "@/services/course-resources";

export const metadata: Metadata = {
  title: `Listas de útiles ${COURSE_SPACE_YEAR}`,
  description: `Listas de útiles ${COURSE_SPACE_YEAR} de cada curso, desde Prekínder hasta 8° Básico, para ver o descargar en PDF.`,
};

/** Enlace a una lista de útiles. Con `title`, muestra el nombre (lista general); dentro de la tarjeta del curso basta el botón. */
function SupplyListLink({ list, title, className }: { list: SupplyList; title?: string; className?: string }) {
  return (
    <li className={className}>
      {title && <p className="text-sm font-medium text-slate-900">{title}</p>}
      <a
        href={list.file}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden /> Ver o descargar la lista (PDF)
        <span className="sr-only"> de útiles {list.label}</span>
      </a>
    </li>
  );
}

export default async function CursosAulaPage() {
  const space = await getCourseSpace();

  return (
    <>
      <PageHeader eyebrow={`Año escolar ${COURSE_SPACE_YEAR}`} title={`Listas de útiles ${COURSE_SPACE_YEAR}`} />

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <p className="max-w-3xl text-slate-600">
          Elige el curso para ver o descargar su lista de útiles. ¿Quieres conocer a quienes acompañan a cada curso?{" "}
          <Link href="/cursos" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-800">
            Nuestros Equipos de Aula {COURSE_SPACE_YEAR} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>

        {!space ? (
          <>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SUPPLY_LISTS.map((list) => (
                <SupplyListLink key={list.file} list={list} title={list.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {space.courses.map((course) => {
              const items = space.resources.filter((r) => course.ids.includes(r.course_id) && r.published);
              const supplies = supplyListsFor(course.levels);
              return (
                <article key={course.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-semibold text-slate-900">{course.name}</h2>

                  <ul className="mt-2 space-y-3">
                    {supplies.map((list) => (
                      <SupplyListLink key={list.file} list={list} />
                    ))}
                    {items.length === 0 && supplies.length === 0 && <li className="text-sm text-slate-400">La lista de útiles se publicará próximamente.</li>}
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
