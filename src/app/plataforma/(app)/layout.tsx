import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/platform/AppShell";
import { getSessionContext } from "@/features/auth/session";
import { listAcademicYears, getActiveAcademicYear, getCurrentAcademicYear } from "@/services/courses";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function PlatformAppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionContext();
  if (!session) redirect("/plataforma/login");

  const [allYears, working, current] = await Promise.all([listAcademicYears(), getActiveAcademicYear(), getCurrentAcademicYear()]);
  // En noviembre y diciembre el año vigente está en cierre; el siguiente, en matrícula.
  const closing = new Date().getMonth() >= 10;
  const stageOf = (year: number) =>
    !current ? "" : year === current.year ? (closing ? "Cierre académico" : "En curso") : year === current.year + 1 ? "Proceso de matrícula" : "";
  // Del más antiguo al más nuevo (2026 → 2050): se elige hacia adelante.
  const years = allYears
    .slice()
    .sort((a, b) => a.year - b.year)
    .map((y) => ({ id: y.id, year: y.year, current: y.id === current?.id, stage: stageOf(y.year) }));

  return (
    <AppShell roles={session.roles} userName={session.profile?.full_name ?? "Usuario"} years={years} selectedYearId={working?.id ?? ""}>
      {children}
    </AppShell>
  );
}
