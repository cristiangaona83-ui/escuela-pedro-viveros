import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarDays, FileCheck2, Info, MapPin } from "lucide-react";
import { PageHeader } from "@/components/public/PageHeader";
import { EnrollmentCalendar } from "@/components/public/EnrollmentCalendar";
import { EnrollmentContactCard } from "@/components/public/EnrollmentContactCard";
import { getEnrollmentContent, getInstitutionalProfile } from "@/services/school-config";
import { santiagoToday } from "@/config/enrollment";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getEnrollmentContent();
  return { title: content.title, description: content.intro };
}

function SectionTitle({ icon: Icon, children }: { icon: typeof Info; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 font-heading text-xl font-medium tracking-tight text-slate-900 sm:text-2xl">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
        <Icon className="h-4.5 w-4.5" aria-hidden />
      </span>
      {children}
    </h2>
  );
}

/** Informativo del proceso de matrícula. Queda disponible como registro después de finalizado. */
export default async function MatriculaPage() {
  const [content, profile] = await Promise.all([getEnrollmentContent(), getInstitutionalProfile()]);
  const finished = Boolean(content.publishUntil) && santiagoToday() > content.publishUntil;

  return (
    <>
      <PageHeader eyebrow="Informativo" title={content.title} description={content.bannerSubtitle} />

      <div className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
        <div>
          <Link href="/documentos" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a Informativos y documentos
          </Link>
          {finished && (
            <p className="mt-4 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">
              Este proceso de matrícula ya finalizó. La información se mantiene publicada como registro.
            </p>
          )}
          <p className="mt-4 text-base leading-relaxed text-slate-700">{content.intro}</p>
        </div>

        <section>
          <SectionTitle icon={CalendarDays}>Calendario de matrícula</SectionTitle>
          <div className="mt-5">
            <EnrollmentCalendar days={content.calendar} />
          </div>
        </section>

        {content.contactName && <EnrollmentContactCard content={content} />}

        <section>
          <SectionTitle icon={FileCheck2}>Documentación requerida</SectionTitle>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {content.documentGroups.map((group) => (
              <div key={group.title} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold text-brand-800">{group.title}</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700 marker:text-brand-600">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle icon={Info}>Indicaciones importantes</SectionTitle>
          <ul className="mt-5 list-disc space-y-2.5 pl-5 leading-relaxed text-slate-700 marker:text-brand-600">
            {content.indications.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {content.notice && (
            <p className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium leading-relaxed text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              {content.notice}
            </p>
          )}
        </section>

        <section>
          <SectionTitle icon={MapPin}>Lugar de matrícula</SectionTitle>
          <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 p-5">
            <p className="font-semibold text-slate-900">{content.placeName}</p>
            <p className="mt-1 text-slate-700">{content.placeAddress}</p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(profile.mapsQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline underline-offset-4 hover:text-brand-900"
            >
              <MapPin className="h-4 w-4" aria-hidden /> Cómo llegar
            </a>
          </div>
        </section>
      </div>
    </>
  );
}
