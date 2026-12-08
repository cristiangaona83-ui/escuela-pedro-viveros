import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarDays, Download, Eye, FileCheck2, FileText, Info, MapPin, UserRoundCheck } from "lucide-react";
import { COMMITMENTS_TEMPLATES } from "@/config/enrollment-documents";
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
  // El documento en blanco del año de matrícula más reciente (nunca contiene datos personales).
  const template = Object.values(COMMITMENTS_TEMPLATES).sort((a, b) => b.year - a.year)[0];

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

        <PublicationSection id="compromisos" icon={FileText} title={`Documentación del proceso de matrícula ${template.year}`}>
          <p className={PROSE}>
            Ponemos a disposición de nuestros padres, madres y apoderados los documentos institucionales correspondientes a los compromisos de responsabilidad, buen trato y
            convivencia educativa, autorizaciones, preferencias y constancias del año escolar {template.year}.
          </p>
          <p className={cn(PROSE, "mt-4")}>Estos documentos podrán ser completados y firmados durante el proceso de matrícula presencial en nuestro establecimiento.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={template.publicPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-brand-700 px-5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <Eye className="h-4 w-4 shrink-0" aria-hidden /> Visualizar documento
            </a>
            <a
              href={template.publicPath}
              download={template.downloadName}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-800"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden /> Descargar compromisos y autorizaciones {template.year}
            </a>
          </div>
          <p className="mt-4 text-sm text-slate-500">Formato PDF · Dos páginas · Tamaño A4 · Disponible para impresión</p>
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
