import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, ListChecks } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { AdmissionContentForm } from "@/features/content/AdmissionContentForm";
import { getAdmissionContent } from "@/services/school-config";

export const metadata: Metadata = { title: "Admisión SAE — Sitio Web" };

export default async function SitioWebAdmisionPage() {
  const content = await getAdmissionContent();

  return (
    <div>
      <div className="flex items-center gap-3">
        <ListChecks className="h-6 w-6 text-brand-700" />
        <h1 className="text-2xl font-semibold text-slate-900">Admisión escolar (SAE)</h1>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Badge tone={content.published ? "success" : "neutral"}>{content.published ? "Sección publicada" : "Sección no publicada"}</Badge>
        {content.published && (
          <Link href="/admision" target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            Ver la sección publicada <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      <div className="mt-6">
        <AdmissionContentForm key={JSON.stringify(content)} content={content} />
      </div>
    </div>
  );
}
