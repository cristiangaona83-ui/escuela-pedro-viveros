import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  ClipboardCheck,
  ClipboardSignature,
  ExternalLink,
  LifeBuoy,
  ListChecks,
  ListOrdered,
  LogIn,
  Phone,
  School,
  Search,
  Send,
  Signpost,
  UserRoundCheck,
} from "lucide-react";
import { LIST, PROSE, PublicationHeader, PublicationSection } from "@/components/public/publication";
import { EnrollmentContactCard } from "@/components/public/EnrollmentContactCard";
import { buttonClassName } from "@/components/ui/Button";
import { getAdmissionContent, getEnrollmentContent, getInstitutionalProfile } from "@/services/school-config";
import { admissionStageLabel, safeHttpsUrl, withYear } from "@/config/admission";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const content = await getAdmissionContent();
  return { title: withYear(content.title, content.year), description: withYear(content.subtitle, content.year) };
}

const STEP_ICONS = [LogIn, Search, Send, ListOrdered, Bell, ClipboardCheck];

/** Enlace a un sitio oficial externo: pestaña nueva y sin acceso a la página de origen. */
function ExternalButton({ href, children, className }: { href: string; children: React.ReactNode; className: string }) {
  const url = safeHttpsUrl(href);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">(se abre en una pestaña nueva)</span>
    </a>
  );
}

export default async function AdmisionPage() {
  const [content, enrollment, profile] = await Promise.all([getAdmissionContent(), getEnrollmentContent(), getInstitutionalProfile()]);
  if (!content.published) notFound();

  const t = (text: string) => withYear(text, content.year);
  const stages = [...content.stages].sort((a, b) => a.date.localeCompare(b.date));

  const processes = [
    {
      icon: School,
      title: "Sistema de Admisión Escolar (SAE)",
      text: "Sistema oficial del Ministerio de Educación para postular a establecimientos.",
      action: (
        <ExternalButton href={content.saeUrl} className={buttonClassName("secondary", "sm")}>
          Portal SAE
        </ExternalButton>
      ),
    },
    {
      icon: ListChecks,
      title: `Regularización: Anótate en la Lista ${content.year}`,
      text: "Para solicitar una vacante si no participaste, no obtuviste asignación o necesitas cambiar de establecimiento.",
      action: (
        <a href="#calendario" className={buttonClassName("secondary", "sm")}>
          Ver fechas
        </a>
      ),
    },
    {
      icon: ClipboardSignature,
      title: enrollment.title,
      text: `Formalización presencial en la escuela de quienes ya tienen cupo. ${enrollment.bannerSubtitle}.`,
      action: (
        <Link href="/matricula" className={buttonClassName("secondary", "sm")}>
          Ver matrícula
        </Link>
      ),
    },
  ];

  const resources = [
    { href: content.applyUrl, title: `Solicitar vacantes`, detail: `Anótate en la Lista ${content.year} · Registro Público Digital` },
    { href: content.vacanciesUrl, title: "Consultar vacantes disponibles", detail: "Vacantes referenciales del Mineduc" },
    { href: content.saeUrl, title: "Sistema de Admisión Escolar", detail: "Portal oficial SAE" },
    { href: content.infoUrl, title: `Regularización ${content.year}`, detail: "Ficha oficial de Ayuda Mineduc" },
    { href: content.supportUrl, title: "Consultas y soporte", detail: "Ayuda Mineduc" },
  ];

  const phones = [
    { label: "Ayuda Mineduc", number: content.supportPhone },
    { label: "Desde teléfonos celulares", number: content.supportMobile },
  ].filter((p) => p.number.trim());

  const heroButton = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg px-6 text-[0.95rem] font-medium transition-colors sm:w-auto";

  return (
    <article>
      <PublicationHeader schoolName={profile.name} eyebrow="Admisión escolar" title={t(content.title)} subtitle={t(content.subtitle)}>
        <div className="mt-7 flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
          <ExternalButton href={content.applyUrl} className={cn(heroButton, "bg-white text-brand-900 hover:bg-brand-50")}>
            Solicitar una vacante
          </ExternalButton>
          <ExternalButton href={content.vacanciesUrl} className={cn(heroButton, "border border-white/50 text-white hover:bg-white/10")}>
            Consultar vacantes disponibles
          </ExternalButton>
        </div>
      </PublicationHeader>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="space-y-4 py-10">
          {t(content.intro)
            .split("\n")
            .filter((p) => p.trim())
            .map((p) => (
              <p key={p} className={PROSE}>
                {p}
              </p>
            ))}
        </div>

        <PublicationSection id="procesos" icon={Signpost} title="Tres procesos distintos">
          <ul className="grid gap-4 md:grid-cols-3">
            {processes.map((p) => (
              <li key={p.title} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
                <p.icon className="h-6 w-6 text-brand-700" strokeWidth={1.75} aria-hidden />
                <h3 className="mt-3 font-semibold leading-snug text-slate-900">{p.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{p.text}</p>
                <div className="mt-4">{p.action}</div>
              </li>
            ))}
          </ul>
        </PublicationSection>

        <PublicationSection id="calendario" icon={CalendarDays} title={`Calendario de regularización ${content.year}`}>
          <ol className="relative space-y-5 border-l-2 border-brand-200 pl-6 sm:pl-8">
            {stages.map((s) => (
              <li key={`${s.date}-${s.title}`} className="relative">
                <span
                  aria-hidden
                  className={cn(
                    "absolute -left-[31px] top-5 h-3.5 w-3.5 rounded-full border-2 sm:-left-[39px]",
                    s.featured ? "border-brand-800 bg-brand-800" : "border-brand-500 bg-white"
                  )}
                />
                <div className={cn("rounded-xl border p-5", s.featured ? "border-2 border-brand-700 bg-brand-50" : "border-slate-200 bg-white")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-3 py-1 text-xs font-semibold",
                        s.featured ? "bg-brand-800 text-white" : "bg-brand-100 text-brand-900"
                      )}
                    >
                      {admissionStageLabel(s)}
                    </span>
                    {s.featured && (
                      <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Fecha clave en San Antonio</span>
                    )}
                  </div>
                  <h3 className="mt-3 font-semibold leading-snug text-slate-900">{t(s.title)}</h3>
                  <p className={cn(PROSE, "mt-2")}>{t(s.text)}</p>
                </div>
              </li>
            ))}
          </ol>
          {content.source && <p className={cn(PROSE, "mt-5 text-sm leading-6 text-slate-500 sm:text-sm")}>{content.source}</p>}
        </PublicationSection>

        <PublicationSection id="pasos" icon={ListChecks} title="¿Cómo funciona Anótate en la Lista?">
          <ol className="grid gap-4 md:grid-cols-2">
            {content.steps.map((step, i) => {
              const Icon = STEP_ICONS[i % STEP_ICONS.length];
              return (
                <li key={step.title} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex shrink-0 flex-col items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-800 text-sm font-semibold text-white">{i + 1}</span>
                    <Icon className="h-5 w-5 text-brand-600" strokeWidth={1.75} aria-hidden />
                  </div>
                  <div>
                    <h3 className="font-semibold leading-snug text-slate-900">
                      <span className="sr-only">Paso {i + 1}. </span>
                      {t(step.title)}
                    </h3>
                    {/* En dos columnas no se justifica: la columna es muy angosta. */}
                    <p className="mt-1.5 text-sm leading-6 text-slate-600">{t(step.text)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </PublicationSection>

        {content.showImportant && content.important.length > 0 && (
          <PublicationSection id="consideraciones" icon={AlertTriangle} title="Consideraciones importantes">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 sm:p-6">
              <ul className={cn(LIST, "text-amber-950 marker:text-amber-700")}>
                {content.important.map((item) => (
                  <li key={item}>{t(item)}</li>
                ))}
              </ul>
            </div>
          </PublicationSection>
        )}

        {enrollment.contactName && (
          <PublicationSection id="encargado" icon={UserRoundCheck} title={content.contactTitle || "Responsable de matrícula"}>
            <EnrollmentContactCard
              content={{ ...enrollment, contactDescription: t(content.contactDescription) }}
              textClassName={PROSE}
            />
            <Link href="/matricula" className={cn(buttonClassName("primary", "md"), "mt-5 w-full sm:w-auto")}>
              Ver proceso de matrícula {content.year} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </PublicationSection>
        )}

        <PublicationSection id="enlaces" icon={LifeBuoy} title="Enlaces oficiales y orientación">
          <ul className="grid gap-3 sm:grid-cols-2">
            {resources.map((r) => {
              const url = safeHttpsUrl(r.href);
              if (!url) return null;
              return (
                <li key={r.title}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50"
                  >
                    <span>
                      <span className="block font-semibold text-brand-800">{r.title}</span>
                      <span className="mt-0.5 block text-sm text-slate-600">{r.detail}</span>
                    </span>
                    <ExternalLink className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                    <span className="sr-only">(se abre en una pestaña nueva)</span>
                  </a>
                </li>
              );
            })}
          </ul>
          {phones.length > 0 && (
            <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:gap-10">
                {phones.map((p) => (
                  <p key={p.label} className="flex items-center gap-3">
                    <Phone className="h-5 w-5 shrink-0 text-brand-700" aria-hidden />
                    <span>
                      <span className="block text-sm text-slate-600">{p.label}</span>
                      <a href={`tel:${p.number.replace(/[^\d+]/g, "")}`} className="text-lg font-semibold text-brand-900 hover:underline">
                        {p.number}
                      </a>
                    </span>
                  </p>
                ))}
              </div>
              {content.supportHours && <p className="mt-3 text-sm text-slate-600">{content.supportHours}</p>}
            </div>
          )}
        </PublicationSection>
      </div>
    </article>
  );
}
