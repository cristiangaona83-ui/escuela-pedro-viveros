import { ArrowRight, CalendarDays, CheckCircle2 } from "lucide-react";
import { SchoolLogo } from "@/components/ui/SchoolLogo";
import { LinkButton } from "@/components/ui/Button";
import type { EnrollmentContent } from "@/config/enrollment";

/** Banner de matrícula de la portada: fijo en la página, sin ventanas emergentes ni animaciones. */
export function EnrollmentBanner({ content }: { content: EnrollmentContent }) {
  return (
    <section aria-labelledby="matricula-banner" className="border-b-4 border-accent-500 bg-brand-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-4 py-7 text-center sm:px-6 lg:flex-row lg:gap-8 lg:px-8 lg:text-left">
        <span className="flex shrink-0 rounded-2xl bg-white p-2 shadow-sm">
          <SchoolLogo size={72} className="block" />
        </span>

        <div className="min-w-0 flex-1">
          <h2 id="matricula-banner" className="font-heading text-3xl font-medium tracking-tight text-white sm:text-4xl">
            {content.bannerTitle}
          </h2>
          {content.bannerSubtitle && (
            <p className="mt-2 inline-flex items-center gap-2 text-lg font-semibold text-accent-300 sm:text-xl">
              <CalendarDays className="h-5 w-5 shrink-0" aria-hidden />
              {content.bannerSubtitle}
            </p>
          )}
          {content.bannerHighlights.length > 0 && (
            <ul className="mt-3 flex flex-col items-center gap-x-6 gap-y-1.5 text-sm text-white sm:flex-row sm:flex-wrap sm:justify-center lg:justify-start">
              {content.bannerHighlights.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-300" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>

        <LinkButton href="/matricula" variant="secondary" size="lg" className="w-full shrink-0 sm:w-auto">
          {content.bannerButton} <ArrowRight className="h-4 w-4" aria-hidden />
        </LinkButton>
      </div>
    </section>
  );
}
