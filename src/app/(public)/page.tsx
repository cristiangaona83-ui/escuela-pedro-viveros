import Link from "next/link";
import { ArrowRight, Backpack, Newspaper, Clock, Quote } from "lucide-react";
import { Hero } from "@/components/public/Hero";
import { EnrollmentBanner } from "@/components/public/EnrollmentBanner";
import { VacanciesBanner } from "@/components/public/VacanciesBanner";
import { AdmissionAccess } from "@/components/public/AdmissionAccess";
import { bannerStatus } from "@/config/enrollment";
import { NewsCard } from "@/components/public/NewsCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/Button";
import { getPublishedNews, getContentCards, getApprovedTestimonials } from "@/services/public-content";
import { getInstitutionalProfile, getAdmissionContent, getHomeScheduleContent, getEnrollmentContent, getVacanciesContent } from "@/services/school-config";
import { resolveContentCardIcon } from "@/config/content-icons";
import { SITE } from "@/config/site";
import { COURSE_SPACE_YEAR, SUPPLY_LISTS } from "@/config/course-resources";

function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  const first = words[0]?.[0] ?? "";
  const last = words[words.length - 1]?.[0] ?? "";
  return (first + last).toUpperCase();
}

export default async function HomePage() {
  const [news, profile, admission, schedule, highlights, testimonials, enrollment, vacancies] = await Promise.all([
    getPublishedNews(3),
    getInstitutionalProfile(),
    getAdmissionContent(),
    getHomeScheduleContent(),
    getContentCards("inicio_destacados"),
    getApprovedTestimonials(3),
    getEnrollmentContent(),
    getVacanciesContent(),
  ]);

  return (
    <>
      {bannerStatus(enrollment) === "visible" && <EnrollmentBanner content={enrollment} />}
      {vacancies.published && bannerStatus(enrollment) !== "visible" && <VacanciesBanner content={vacancies} />}

      <Hero name={profile.name} slogan={profile.slogan} />

      {admission.published && admission.showHomeAccess && <AdmissionAccess content={admission} />}

      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8" aria-labelledby="listas-utiles">
        <div className="flex flex-col gap-5 rounded-2xl border border-accent-200 bg-accent-50 px-5 py-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-500 text-white">
              <Backpack className="h-6 w-6" strokeWidth={1.75} aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-accent-700">Apoderados y apoderadas</p>
              <h2 id="listas-utiles" className="font-heading text-xl font-medium tracking-tight text-slate-900">
                Listas de útiles {COURSE_SPACE_YEAR}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Revisa los materiales de cada curso y descárgalos en PDF.
                {SUPPLY_LISTS.length > 0 && (
                  <> {SUPPLY_LISTS.length > 1 ? "Ya disponibles" : "Ya disponible"}: <span className="font-medium text-slate-900">{SUPPLY_LISTS.map((list) => list.label).join(", ")}</span>.</>
                )}
              </p>
            </div>
          </div>
          <Link
            href="/cursos/aula"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent-500 px-5 text-sm font-medium text-white transition-colors hover:bg-accent-600"
          >
            Ver listas de útiles <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 rounded-2xl border border-brand-100 bg-white px-5 py-5 shadow-sm sm:flex-row sm:items-center sm:gap-6 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Clock className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <h2 className="font-heading text-lg font-medium tracking-tight text-slate-900">Horario de estudiantes</h2>
          </div>
          <div className="grid flex-1 grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            {schedule.blocks.map((block) => (
              <div key={block.label}>
                <p className="text-sm font-semibold text-brand-700">{block.label}</p>
                <p className="mt-1 text-sm text-slate-600">
                  Entrada: <span className="font-medium text-slate-900">{block.entrada}</span>
                </p>
                <p className="text-sm text-slate-600">
                  Salida: <span className="font-medium text-slate-900">{block.salida}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {highlights.map((item) => {
            const Icon = resolveContentCardIcon(item.icon);
            return (
              <Link
                key={item.id}
                href={item.href ?? "#"}
                className="group rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-brand-200"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-500">{item.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                  Ver más <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-heading text-2xl font-medium tracking-tight text-slate-900 sm:text-3xl">Noticias y actividades</h2>
              <p className="mt-2 text-slate-500">Lo último de la vida escolar en la comunidad educativa.</p>
            </div>
            <LinkButton href="/noticias" variant="secondary">
              Ver todas las noticias
            </LinkButton>
          </div>

          <div className="mt-8">
            {news.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-3">
                {news.map((item) => (
                  <NewsCard key={item.id} news={item} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Newspaper}
                title="Aún no hay noticias publicadas"
                description="Las novedades de la escuela aparecerán aquí en cuanto el equipo directivo publique la primera noticia desde la plataforma."
              />
            )}
          </div>
        </div>
      </section>

      <section className="bg-brand-900 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-brand-100">
                Comunidad escolar
              </span>
              <h2 className="mt-3 font-heading text-2xl font-medium tracking-tight text-white sm:text-3xl">
                Experiencias de nuestras familias
              </h2>
              <p className="mt-2 max-w-2xl text-brand-100/90">
                Lo que madres, padres y apoderados nos cuentan sobre su experiencia en la Escuela Profesor Pedro Viveros Ormeño.
              </p>
            </div>
            <LinkButton href="/testimonios" variant="outline">
              Comparte tu experiencia
            </LinkButton>
          </div>

          {testimonials.length > 0 ? (
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {testimonials.map((t) => (
                <div key={t.id} className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-lg">
                  <Quote className="h-8 w-8 shrink-0 fill-accent-500 text-accent-500" />
                  <p className="mt-3 flex-1 text-justify text-sm leading-relaxed text-slate-700">{t.message}</p>
                  <div className="mt-5 flex items-center gap-3 border-t border-brand-50 pt-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">
                      {initials(t.full_name)}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t.full_name}</p>
                      {t.relationship && <p className="text-xs font-medium text-brand-700">{t.relationship}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 px-6 py-14 text-center">
              <Quote className="mx-auto h-8 w-8 text-brand-200" />
              <p className="mt-3 font-medium text-white">Aún no hay testimonios publicados</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-brand-100/80">
                ¿Eres apoderado o apoderada? Cuéntanos tu experiencia con el botón de arriba — se publicará aquí una vez revisada.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-xl bg-brand-900 px-6 py-14 text-center sm:px-12">
          <h2 className="font-heading text-2xl font-medium tracking-tight text-white sm:text-3xl">¿Formas parte de nuestra comunidad?</h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-100/90">
            Docentes, equipo directivo y profesionales PIE acceden a la gestión académica desde la Plataforma
            Pedagógica {profile.name}.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <LinkButton href="/contacto" variant="outline" size="lg">
              Contáctanos
            </LinkButton>
            <a
              href={SITE.domains.platform}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-accent-500 px-6 text-[0.95rem] font-medium text-white transition-colors hover:bg-accent-600"
            >
              Ir a la Plataforma Pedagógica
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
