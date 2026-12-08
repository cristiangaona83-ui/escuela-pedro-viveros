import { MapPin, UserRound } from "lucide-react";
import type { EnrollmentContent } from "@/config/enrollment";

/** Tarjeta institucional de la persona responsable del proceso de matrícula. */
export function EnrollmentContactCard({
  content,
  textClassName,
}: {
  content: Pick<EnrollmentContent, "contactName" | "contactRole" | "contactDescription" | "contactPlace">;
  textClassName: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-sm">
      <div className="flex flex-col items-center gap-3 bg-brand-900 px-5 py-5 text-center sm:flex-row sm:gap-4 sm:px-6 sm:text-left">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-brand-700">
          <UserRound className="h-7 w-7" strokeWidth={1.75} aria-hidden />
        </span>
        <div>
          <p className="font-heading text-xl font-medium tracking-tight text-white sm:text-2xl">{content.contactName}</p>
          {content.contactRole && <p className="mt-0.5 text-sm text-brand-100">{content.contactRole}</p>}
        </div>
      </div>

      {(content.contactDescription || content.contactPlace) && (
        <div className="px-5 py-5 sm:px-6">
          {content.contactDescription && <p className={textClassName}>{content.contactDescription}</p>}
          {content.contactPlace && (
            <p className="mt-4 flex items-start gap-2.5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-700">
              <MapPin className="mt-1 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span>
                <strong className="text-slate-900">Lugar de atención:</strong> {content.contactPlace}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
