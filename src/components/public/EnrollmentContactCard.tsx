import { MapPin, UserRoundCheck } from "lucide-react";
import type { EnrollmentContent } from "@/config/enrollment";

/** Tarjeta destacada de la persona responsable del proceso de matrícula. */
export function EnrollmentContactCard({ content }: { content: EnrollmentContent }) {
  return (
    <section aria-labelledby="matricula-encargado" className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
      <div className="flex flex-col items-center gap-4 bg-brand-900 px-6 py-6 text-center sm:flex-row sm:gap-5 sm:text-left">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-brand-700">
          <UserRoundCheck className="h-8 w-8" strokeWidth={1.75} aria-hidden />
        </span>
        <div>
          {content.contactHeading && (
            <h2 id="matricula-encargado" className="text-xs font-semibold uppercase tracking-wider text-accent-300">
              {content.contactHeading}
            </h2>
          )}
          <p className="mt-1 font-heading text-2xl font-medium tracking-tight text-white">{content.contactName}</p>
          {content.contactRole && <p className="mt-1 text-sm font-medium text-brand-100">{content.contactRole}</p>}
        </div>
      </div>

      <div className="space-y-4 px-6 py-5">
        {content.contactDescription && <p className="leading-relaxed text-slate-700">{content.contactDescription}</p>}
        {content.contactPlace && (
          <p className="flex items-start gap-2.5 border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
            <span>
              <strong className="text-slate-900">Lugar de atención:</strong> {content.contactPlace}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
