import type { LucideIcon } from "lucide-react";
import { SchoolLogo } from "@/components/ui/SchoolLogo";
import { cn } from "@/lib/utils";

/**
 * Piezas comunes de las publicaciones oficiales del sitio (Matrícula y
 * Admisión): mismo encabezado, jerarquía, espaciado y texto corrido.
 */

/**
 * Texto corrido: justificado desde tablet, con guiones para no abrir espacios
 * grandes; en el teléfono va alineado a la izquierda.
 */
export const PROSE = "text-[0.95rem] leading-7 text-slate-700 hyphens-auto sm:text-base sm:text-justify";
export const LIST = cn(PROSE, "list-disc space-y-2 pl-5 marker:text-brand-600 [&>li]:pl-1");

export function PublicationHeader({
  schoolName,
  eyebrow,
  title,
  subtitle,
  children,
}: {
  schoolName: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="border-b-4 border-accent-500 bg-brand-900">
      <div className="mx-auto flex max-w-4xl flex-col items-center px-4 py-10 text-center sm:px-6 sm:py-12 lg:px-8">
        <span className="flex rounded-2xl bg-white p-2">
          <SchoolLogo size={64} className="block" />
        </span>
        <p className="mt-4 text-sm font-medium text-brand-100">{schoolName}</p>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent-300">{eyebrow}</p>
        <h1 className="mt-2 text-balance font-heading text-3xl font-medium tracking-tight text-white sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-3 text-balance text-base text-brand-100 sm:text-lg">{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}

/** Sección con divisor superior y título alineado a la izquierda. */
export function PublicationSection({ id, icon: Icon, title, children }: { id: string; icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-slate-200 py-10">
      <h2 id={id} className="flex scroll-mt-28 items-center gap-3 font-heading text-xl font-medium tracking-tight text-brand-900 sm:text-2xl">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <Icon className="h-4.5 w-4.5" aria-hidden />
        </span>
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}
