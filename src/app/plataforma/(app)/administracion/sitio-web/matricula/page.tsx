import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardSignature, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EnrollmentContentForm } from "@/features/content/EnrollmentContentForm";
import { getEnrollmentContent } from "@/services/school-config";
import { bannerStatus, type BannerStatus } from "@/config/enrollment";

export const metadata: Metadata = { title: "Matrícula — Sitio Web" };

const STATUS: Record<BannerStatus, { label: string; tone: "success" | "warning" | "neutral" }> = {
  visible: { label: "El banner está visible hoy en la portada", tone: "success" },
  programado: { label: "Banner programado: aún no llega la fecha de inicio", tone: "warning" },
  finalizado: { label: "Banner oculto: terminó el período de publicación", tone: "neutral" },
  desactivado: { label: "Banner desactivado", tone: "neutral" },
};

export default async function SitioWebMatriculaPage() {
  const content = await getEnrollmentContent();
  const status = STATUS[bannerStatus(content)];

  return (
    <div>
      <div className="flex items-center gap-3">
        <ClipboardSignature className="h-6 w-6 text-brand-700" />
        <h1 className="text-2xl font-semibold text-slate-900">Proceso de matrícula</h1>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Badge tone={status.tone}>{status.label}</Badge>
        <Link href="/matricula" target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          Ver el informativo publicado <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-6">
        {/* Se vuelve a montar al guardar, para mostrar exactamente lo que quedó publicado. */}
        <EnrollmentContentForm key={JSON.stringify(content)} content={content} />
      </div>
    </div>
  );
}
