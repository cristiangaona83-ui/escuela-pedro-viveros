import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Download, FolderOpen, Megaphone, Eye, ScrollText, ClipboardSignature } from "lucide-react";
import { PageHeader } from "@/components/public/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import { formatBulletinDate } from "@/lib/bulletin-content";
import { getPublicDocuments, getPublishedBulletins, getPublicCircularesInformativas } from "@/services/public-content";
import { getEnrollmentContent, getVacanciesContent } from "@/services/school-config";
import { bannerStatus } from "@/config/enrollment";

export const metadata: Metadata = { title: "Documentos Institucionales" };

export default async function DocumentosPage() {
  const [documents, bulletins, circulares, enrollment, vacancies] = await Promise.all([
    getPublicDocuments(),
    getPublishedBulletins(),
    getPublicCircularesInformativas(),
    getEnrollmentContent(),
    getVacanciesContent(),
  ]);

  // Igual que la portada: cerrada la matrícula, se destaca el comunicado con los cupos.
  const highlight =
    vacancies.published && bannerStatus(enrollment) !== "visible"
      ? {
          title: vacancies.title,
          text: vacancies.showTable ? "Comunicado oficial y cupos disponibles por curso." : "Comunicado oficial.",
          href: "/vacantes",
          button: vacancies.showTable ? "Ver comunicado y cupos" : "Ver comunicado",
        }
      : { title: enrollment.title, text: enrollment.bannerSubtitle, href: "/matricula", button: "Ver informativo" };

  return (
    <>
      <PageHeader
        eyebrow="Transparencia"
        title="Documentos Institucionales"
        description="PEI, Reglamento Interno, protocolos, circulares y calendario escolar."
      />

      <section className="mx-auto max-w-4xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50 p-5">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700">
              <ClipboardSignature className="h-5 w-5" />
            </span>
            <div>
              <p className="font-medium text-slate-900">{highlight.title}</p>
              <p className="mt-1 text-sm text-slate-600">{highlight.text}</p>
            </div>
          </div>
          <Link
            href={highlight.href}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-100"
          >
            <Eye className="h-4 w-4" /> {highlight.button}
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Megaphone className="h-4.5 w-4.5" />
          </span>
          <h2 className="font-heading text-xl font-medium tracking-tight text-slate-900">Informativos Semanales</h2>
        </div>

        {bulletins.length > 0 ? (
          <ul className="mt-5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {bulletins.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-medium text-slate-900">Informativo Semanal N.º {b.number}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {b.week_label} · {formatBulletinDate(b.publish_date)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/documentos/informativos/${b.number}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
                  >
                    <Eye className="h-4 w-4" /> Ver informativo
                  </Link>
                  {b.pdf_url && (
                    <a
                      href={`/api/informativos/${b.number}/pdf`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4" /> Descargar PDF
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-5">
            <EmptyState
              icon={Megaphone}
              title="Aún no hay informativos publicados"
              description="El Informativo Semanal se publicará aquí cada semana desde la plataforma."
            />
          </div>
        )}
      </section>

      <section className="mx-auto max-w-4xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <ScrollText className="h-4.5 w-4.5" />
          </span>
          <h2 className="font-heading text-xl font-medium tracking-tight text-slate-900">Circulares Informativas</h2>
        </div>

        {circulares.length > 0 ? (
          <ul className="mt-5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {circulares.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <ScrollText className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-900">{c.title}</p>
                      {c.document_number && <Badge tone="brand">N.º {c.document_number}</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{formatDate(c.circular_date)}</p>
                    {c.description && <p className="mt-1 text-sm text-slate-500">{c.description}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={c.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
                  >
                    <Eye className="h-4 w-4" /> Ver
                  </a>
                  <a
                    href={`/api/circulares-informativas/${c.id}/pdf`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" /> Descargar
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-5">
            <EmptyState
              icon={ScrollText}
              title="No hay circulares informativas publicadas actualmente."
              description="Las circulares emitidas por el establecimiento se publicarán aquí."
            />
          </div>
        )}
      </section>

      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <FolderOpen className="h-4.5 w-4.5" />
          </span>
          <h2 className="font-heading text-xl font-medium tracking-tight text-slate-900">Documentos</h2>
        </div>
        <div className="mt-5">
        {documents.length > 0 ? (
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-900">{doc.title}</p>
                      <Badge tone="neutral">{doc.category}</Badge>
                      {doc.year && <Badge tone="brand">{doc.year}</Badge>}
                    </div>
                    {doc.description && <p className="mt-1 text-sm text-slate-500">{doc.description}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={doc.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
                  >
                    <Eye className="h-4 w-4" /> Ver documento
                  </a>
                  <a
                    href={`/api/documentos/${doc.id}/pdf`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" /> Descargar PDF
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={FolderOpen}
            title="Documentos en publicación"
            description="El PEI, Reglamento Interno, protocolos y demás documentos institucionales se publicarán aquí desde la plataforma."
          />
        )}
        </div>
      </section>
    </>
  );
}
