import { ArrowRight } from "lucide-react";
import { SchoolLogo } from "@/components/ui/SchoolLogo";
import { LinkButton } from "@/components/ui/Button";
import type { VacanciesContent } from "@/config/vacancies";

/** Aviso de la portada tras el cierre de matrículas. */
export function VacanciesBanner({ content }: { content: VacanciesContent }) {
  return (
    <section aria-labelledby="cupos-banner" className="border-b-4 border-accent-500 bg-brand-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-4 py-7 text-center sm:px-6 lg:flex-row lg:gap-8 lg:px-8 lg:text-left">
        <span className="flex shrink-0 rounded-2xl bg-white p-2 shadow-sm">
          <SchoolLogo size={72} className="block" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-300">Comunicado oficial</p>
          <h2 id="cupos-banner" className="mt-2 font-heading text-2xl font-medium tracking-tight text-white sm:text-3xl">
            {content.title}
          </h2>
        </div>
        <LinkButton href="/vacantes" variant="secondary" size="lg" className="w-full shrink-0 sm:w-auto">
          {content.showTable ? "Ver cupos disponibles" : "Leer comunicado"} <ArrowRight className="h-4 w-4" aria-hidden />
        </LinkButton>
      </div>
    </section>
  );
}
