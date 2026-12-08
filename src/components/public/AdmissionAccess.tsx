import { ArrowRight, CalendarDays, SearchCheck } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { withYear, type AdmissionContent } from "@/config/admission";

/** Acceso de la portada a la regularización. Claro, para distinguirse del banner verde de matrícula. */
export function AdmissionAccess({ content }: { content: AdmissionContent }) {
  const t = (text: string) => withYear(text, content.year);
  return (
    <section aria-labelledby="admision-acceso" className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-5 rounded-2xl border border-brand-200 bg-brand-50 p-6 sm:p-8 lg:flex-row lg:items-center lg:gap-8">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm">
          <SearchCheck className="h-7 w-7" strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="admision-acceso" className="font-heading text-2xl font-medium tracking-tight text-brand-900">
            {t(content.homeTitle)}
          </h2>
          <p className="mt-2 max-w-2xl leading-relaxed text-slate-700">{t(content.homeText)}</p>
          {content.homeHighlight && (
            <p className="mt-3 inline-flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-brand-900 ring-1 ring-brand-200">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              {t(content.homeHighlight)}
            </p>
          )}
        </div>
        <LinkButton href="/admision" size="lg" className="w-full shrink-0 sm:w-auto sm:self-start lg:self-center">
          {content.homeButton} <ArrowRight className="h-4 w-4" aria-hidden />
        </LinkButton>
      </div>
    </section>
  );
}
