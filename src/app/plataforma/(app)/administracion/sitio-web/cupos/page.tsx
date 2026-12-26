import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, School } from "lucide-react";
import { VacanciesContentForm } from "@/features/content/VacanciesContentForm";
import { getVacanciesContent } from "@/services/school-config";

export const metadata: Metadata = { title: "Cupos y comunicado — Sitio Web" };

export default async function SitioWebCuposPage() {
  const content = await getVacanciesContent();

  return (
    <div>
      <div className="flex items-center gap-3">
        <School className="h-6 w-6 text-brand-700" />
        <h1 className="text-2xl font-semibold text-slate-900">Cupos y comunicado</h1>
      </div>
      <Link href="/vacantes" target="_blank" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
        Ver la página publicada <ExternalLink className="h-3.5 w-3.5" />
      </Link>

      <div className="mt-6">
        <VacanciesContentForm key={JSON.stringify(content)} content={content} />
      </div>
    </div>
  );
}
