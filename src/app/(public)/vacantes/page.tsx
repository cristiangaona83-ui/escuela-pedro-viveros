import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Megaphone, School } from "lucide-react";
import { LIST, PROSE, PublicationHeader, PublicationSection } from "@/components/public/publication";
import { buttonClassName } from "@/components/ui/Button";
import { getAdmissionContent, getInstitutionalProfile, getVacanciesContent, getVacancyRows } from "@/services/school-config";
import { safeHttpsUrl } from "@/config/admission";
import { parseBody } from "@/config/vacancies";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getVacanciesContent();
  return { title: content.title, description: `Comunicado oficial y cupos disponibles ${content.year}.` };
}

export default async function VacantesPage() {
  const [content, admission, profile] = await Promise.all([getVacanciesContent(), getAdmissionContent(), getInstitutionalProfile()]);
  if (!content.published) notFound();

  const rows = content.showTable ? await getVacancyRows(content) : null;
  const applyUrl = safeHttpsUrl(admission.applyUrl);
  const today = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  const applyButton = applyUrl && (
    <a href={applyUrl} target="_blank" rel="noopener noreferrer" className={buttonClassName("primary", "lg")}>
      Inscribirme en Anótate en la Lista
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">(se abre en una pestaña nueva)</span>
    </a>
  );

  return (
    <article>
      <PublicationHeader schoolName={profile.name} eyebrow="Comunicado oficial" title={content.title} />

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        {rows && (
          <PublicationSection id="cupos" icon={School} title={`Cupos disponibles ${content.year}`}>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm sm:text-base">
                <thead className="bg-brand-50 text-brand-900">
                  <tr className="align-bottom text-xs sm:text-sm">
                    <th scope="col" className="px-3 py-3 text-left font-semibold sm:px-4">Curso</th>
                    <th scope="col" className="px-1.5 py-3 text-center font-semibold sm:px-4">Cupos por sala</th>
                    <th scope="col" className="px-1.5 py-3 text-center font-semibold sm:px-4">Matri&shy;culados</th>
                    <th scope="col" className="px-2 py-3 text-center font-semibold sm:px-4">Dispo&shy;nibles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.course}>
                      <th scope="row" className="px-3 py-3 text-left font-medium text-slate-800 sm:px-4">{row.course}</th>
                      <td className="px-1.5 py-3 text-center text-slate-600 sm:px-4">{content.capacity}</td>
                      <td className="px-1.5 py-3 text-center text-slate-600 sm:px-4">{row.enrolled}</td>
                      <td className="px-2 py-3 text-center sm:px-4">
                        <span
                          className={cn(
                            "inline-flex min-w-10 justify-center whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-semibold sm:min-w-24",
                            row.available > 0 ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-600"
                          )}
                        >
                          {row.available > 0 ? row.available : "Sin cupos"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-brand-700 bg-brand-50 font-semibold text-brand-900">
                  <tr>
                    <th scope="row" className="px-3 py-3 text-left font-semibold sm:px-4">Total</th>
                    <td className="px-1.5 py-3 text-center sm:px-4">{rows.length * content.capacity}</td>
                    <td className="px-1.5 py-3 text-center sm:px-4">{rows.reduce((sum, row) => sum + row.enrolled, 0)}</td>
                    <td className="px-2 py-3 text-center sm:px-4">{rows.reduce((sum, row) => sum + row.available, 0)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Cifras al {today}, según la matrícula registrada por el establecimiento, con un máximo de {content.capacity} estudiantes por sala. Son referenciales:
              la vacante se solicita únicamente en la plataforma Anótate en la Lista.
            </p>
            <div className="mt-5">{applyButton}</div>
          </PublicationSection>
        )}

        <PublicationSection id="comunicado" icon={Megaphone} title="Comunicado">
          <div className="space-y-4">
            {parseBody(content.body).map((block, i) => {
              if (block.type === "heading") {
                return (
                  <h3 key={i} className="pt-2 text-lg font-semibold text-brand-800">
                    {block.text}
                  </h3>
                );
              }
              if (block.type === "list") {
                return (
                  <ul key={i} className={LIST}>
                    {block.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={i} className={cn(PROSE, "whitespace-pre-line")}>
                  {block.text}
                </p>
              );
            })}
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            {!rows && applyButton}
            <Link href="/admision" className="text-sm font-semibold text-brand-700 hover:underline">
              Cómo funciona Anótate en la Lista
            </Link>
          </div>
        </PublicationSection>
      </div>
    </article>
  );
}
