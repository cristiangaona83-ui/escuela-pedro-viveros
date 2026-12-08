import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarDays, FileCheck2, Info, MapPin, UserRoundCheck } from "lucide-react";
import { LIST, PROSE, PublicationHeader, PublicationSection } from "@/components/public/publication";
import { EnrollmentCalendar } from "@/components/public/EnrollmentCalendar";
import { EnrollmentContactCard } from "@/components/public/EnrollmentContactCard";
import { getEnrollmentContent, getInstitutionalProfile } from "@/services/school-config";
import { santiagoToday } from "@/config/enrollment";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getEnrollmentContent();
  return { title: content.title, description: content.intro };
}

/** Informativo del proceso de matrícula. Queda disponible como registro después de finalizado. */
export default async function MatriculaPage() {
  const [content, profile] = await Promise.all([getEnrollmentContent(), getInstitutionalProfile()]);
  const finished = Boolean(content.publishUntil) && santiagoToday() > content.publishUntil;

  return (
    <article>
      <PublicationHeader schoolName={profile.name} eyebrow="Informativo" title={content.title} subtitle={content.bannerSubtitle} />

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="py-8">
          <Link href="/documentos" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a Informativos y documentos
          </Link>
          {finished && (
            <p className="mt-4 rounded-xl bg-slate-100 px-4 py-3 text-sm leading-6 text-slate-700">
              Este proceso de matrícula ya finalizó. La información se mantiene publicada como registro.
            </p>
          )}
          <p className={cn(PROSE, "mt-6")}>{content.intro}</p>
        </div>

        <PublicationSection id="calendario" icon={CalendarDays} title="Calendario de matrícula">
          <EnrollmentCalendar days={content.calendar} />
        </PublicationSection>

        {content.contactName && (
          <PublicationSection id="encargado" icon={UserRoundCheck} title={content.contactHeading || "Responsable del proceso"}>
            <EnrollmentContactCard content={content} textClassName={PROSE} />
          </PublicationSection>
        )}

        <PublicationSection id="documentacion" icon={FileCheck2} title="Documentación requerida">
          <div className="grid gap-4 md:grid-cols-2">
            {content.documentGroups.map((group) => (
              <div key={group.title} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="border-b border-slate-100 pb-3 font-semibold text-brand-800">{group.title}</h3>
                {/* En dos columnas el ancho es muy angosto para justificar sin huecos. */}
                <ul className={cn(LIST, "mt-3 md:text-left lg:text-left")}>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </PublicationSection>

        <PublicationSection id="indicaciones" icon={Info} title="Indicaciones importantes">
          <ul className={LIST}>
            {content.indications.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {content.notice && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 sm:p-5">
              <AlertTriangle className="mt-1 h-5 w-5 shrink-0" aria-hidden />
              <p className="leading-7 hyphens-auto sm:text-justify">
                <strong>Importante:</strong> {content.notice}
              </p>
            </div>
          )}
        </PublicationSection>

        <PublicationSection id="lugar" icon={MapPin} title="Lugar de matrícula">
          <p className={cn(PROSE, "sm:text-left")}>
            <strong className="text-slate-900">{content.placeName}</strong>
            <br />
            {content.placeAddress}
          </p>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(profile.mapsQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline underline-offset-4 hover:text-brand-900"
          >
            <MapPin className="h-4 w-4" aria-hidden /> Cómo llegar
          </a>
        </PublicationSection>
      </div>
    </article>
  );
}
