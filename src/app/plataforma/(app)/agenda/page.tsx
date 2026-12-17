import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookUser, Download, Printer } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { buttonClassName } from "@/components/ui/Button";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, listAcademicYears } from "@/services/courses";
import { getContactAgenda } from "@/services/contact-agenda";
import { AgendaView } from "@/features/agenda/AgendaView";
import { AGENDA_FROM_YEAR } from "@/lib/contact-agenda";
import { ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

export const metadata: Metadata = { title: "Agenda de contactos" };

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const session = await getSessionContext();
  if (!canWrite(session?.roles ?? [], ENROLLMENT_ROLES)) redirect("/plataforma/dashboard");

  const [{ anio }, allYears, working] = await Promise.all([searchParams, listAcademicYears(), getActiveAcademicYear()]);
  const years = allYears.filter((y) => y.year >= AGENDA_FROM_YEAR).sort((a, b) => a.year - b.year);
  // Parte en el año que se está matriculando, aunque la barra superior siga en el anterior.
  const year = years.find((y) => String(y.year) === anio) ?? years.find((y) => y.id === working?.id) ?? years[0];
  const courses = year ? await getContactAgenda(year.id) : [];
  const total = (courses ?? []).reduce((sum, c) => sum + c.students.length, 0);

  return (
    <div>
      <Breadcrumbs items={[{ label: "Inspectoría General" }, { label: "Agenda de contactos" }]} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BookUser className="h-6 w-6 text-brand-700" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Agenda de contactos {year?.year ?? ""}</h1>
            <p className="text-sm text-slate-500">Teléfonos de apoderados titulares y suplentes, por curso. Se actualiza sola con cada matrícula.</p>
          </div>
        </div>
        {year && total > 0 && (
          <div className="flex flex-wrap gap-2">
            <a href={`/plataforma/api/agenda?year=${year.id}`} target="_blank" rel="noopener noreferrer" className={buttonClassName("primary", "sm")}>
              <Printer className="h-4 w-4" /> Imprimir agenda
            </a>
            <a href={`/plataforma/api/agenda?year=${year.id}&descargar=1`} className={buttonClassName("secondary", "sm")}>
              <Download className="h-4 w-4" /> Descargar PDF
            </a>
          </div>
        )}
      </div>

      {years.length > 1 && (
        <form className="mt-4 flex flex-wrap items-center gap-2">
          <Select name="anio" aria-label="Año escolar" className="w-auto" defaultValue={year ? String(year.year) : ""}>
            {years.map((y) => (
              <option key={y.id} value={y.year}>Año escolar {y.year}</option>
            ))}
          </Select>
          <button type="submit" className={buttonClassName("secondary", "sm")}>Ver</button>
        </form>
      )}

      <div className="mt-6">
        {!year ? (
          <EmptyState icon={BookUser} title="Sin año académico" description="La agenda parte con las matrículas 2027." />
        ) : courses === null ? (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">No se pudo cargar la agenda. Vuelve a intentarlo.</p>
        ) : (
          <AgendaView courses={courses} yearId={year.id} />
        )}
      </div>
    </div>
  );
}
