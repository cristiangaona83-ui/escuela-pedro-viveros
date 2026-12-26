import { createClient } from "@/lib/supabase/server";
import { DEFAULT_VACANCIES, vacancyRows, type CourseEnrollment, type VacanciesContent, type VacancyRow } from "@/config/vacancies";
import { DEFAULT_GRADING_CONFIG, type GradingConfig } from "@/config/grading";
import { SITE } from "@/config/site";
import { DEFAULT_ENROLLMENT, type EnrollmentContent } from "@/config/enrollment";
import { DEFAULT_RESPONSIBLES, type EnrollmentResponsible } from "@/config/enrollment-documents";
import { DEFAULT_ADMISSION, type AdmissionContent } from "@/config/admission";
import { HISTORY, MISSION, VISION, PEI_INTRO } from "@/config/institutional-content";
import { normalizeAlign, normalizeParagraphs, type Align, type AlignedText } from "@/lib/content-align";
import type { PromotionTexts } from "@/lib/promotion";

/**
 * Valores por defecto = los ya hardcodeados en `SITE` -- si `school_config`
 * no tiene la key `institutional_profile` (o falla la consulta), el sitio y
 * los PDF siguen funcionando exactamente igual que hoy. `recofiNumber` y
 * `recofiDate` se separan de `SITE.officialRecognition.recofi` (que hoy es
 * un solo string "N° 1594, de fecha 31 de marzo de 1982") solo para que el
 * formulario de administración tenga dos campos editables; el resto del
 * código sigue leyendo `officialRecognition.recofi` como un único string,
 * recompuesto acá.
 */
const DEFAULT_INSTITUTIONAL_PROFILE = {
  name: SITE.name,
  slogan: SITE.slogan,
  rbd: SITE.rbd,
  director: SITE.director,
  directorTitle: "Director",
  phone: SITE.phone,
  email: SITE.email,
  schedule: SITE.schedule ?? "",
  mapsQuery: SITE.mapsQuery,
  socials: { ...SITE.socials },
  address: { ...SITE.address },
  officialRecognition: {
    region: SITE.officialRecognition.region,
    province: SITE.officialRecognition.province,
    commune: SITE.officialRecognition.commune,
    recofiNumber: "1594",
    recofiDate: "31 de marzo de 1982",
    planDecree: SITE.officialRecognition.planDecree,
    evaluationDecree: SITE.officialRecognition.evaluationDecree,
  },
};

export type InstitutionalProfile = typeof DEFAULT_INSTITUTIONAL_PROFILE & {
  officialRecognition: typeof DEFAULT_INSTITUTIONAL_PROFILE.officialRecognition & { recofi: string };
};

/** Responsables del proceso de matrícula por año (lo configurado reemplaza al valor inicial). */
export async function getEnrollmentResponsibles(): Promise<Record<string, EnrollmentResponsible>> {
  const supabase = await createClient();
  const { data } = await supabase.from("school_config").select("value").eq("key", "enrollment_responsible").maybeSingle();
  return { ...DEFAULT_RESPONSIBLES, ...((data?.value as Record<string, EnrollmentResponsible> | undefined) ?? {}) };
}

export async function getInstitutionalProfile(): Promise<InstitutionalProfile> {
  let stored: Partial<typeof DEFAULT_INSTITUTIONAL_PROFILE> = {};
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("school_config").select("value").eq("key", "institutional_profile").maybeSingle();
    stored = (data?.value as Partial<typeof DEFAULT_INSTITUTIONAL_PROFILE>) ?? {};
  } catch {
    stored = {};
  }

  const merged = {
    ...DEFAULT_INSTITUTIONAL_PROFILE,
    ...stored,
    address: { ...DEFAULT_INSTITUTIONAL_PROFILE.address, ...stored.address },
    socials: { ...DEFAULT_INSTITUTIONAL_PROFILE.socials, ...stored.socials },
    officialRecognition: { ...DEFAULT_INSTITUTIONAL_PROFILE.officialRecognition, ...stored.officialRecognition },
  };

  return {
    ...merged,
    officialRecognition: {
      ...merged.officialRecognition,
      recofi: `N° ${merged.officialRecognition.recofiNumber}, de fecha ${merged.officialRecognition.recofiDate}`,
    },
  };
}

export async function getGradingConfig(): Promise<GradingConfig> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("school_config").select("value").eq("key", "grading_scale").maybeSingle();
    if (!data) return DEFAULT_GRADING_CONFIG;
    return { ...DEFAULT_GRADING_CONFIG, ...(data.value as Partial<GradingConfig>) };
  } catch {
    return DEFAULT_GRADING_CONFIG;
  }
}

export async function getCertificateSignature() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("school_config").select("value").eq("key", "certificate_signature").maybeSingle();
    return (data?.value as { name: string; title: string } | undefined) ?? { name: "", title: "" };
  } catch {
    return { name: "", title: "" };
  }
}

export interface InstitutionalStampConfig {
  storagePath: string | null;
  bucket: string;
  uploadedAt: string | null;
}

/**
 * Timbre institucional -- a diferencia de las firmas (institutional_signatures,
 * una fila por persona/cargo), es uno solo para toda la escuela, así que se
 * guarda como una fila más de `school_config` (mismo patrón que
 * certificate_signature/institutional_profile) en vez de agregar una tabla o
 * columna nueva. El archivo en sí vive en el mismo bucket privado y la misma
 * carpeta `firmas/` que ya usan las firmas -- reutiliza sus políticas de
 * Storage tal cual, sin política nueva.
 */
export async function getInstitutionalStampConfig(): Promise<InstitutionalStampConfig> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("school_config").select("value").eq("key", "institutional_stamp").maybeSingle();
    const value = data?.value as { storage_path?: string; bucket?: string; uploaded_at?: string } | undefined;
    return {
      storagePath: value?.storage_path ?? null,
      bucket: value?.bucket ?? "archivos-internos",
      uploadedAt: value?.uploaded_at ?? null,
    };
  } catch {
    return { storagePath: null, bucket: "archivos-internos", uploadedAt: null };
  }
}

async function getConfigValue<T>(key: string, fallback: T): Promise<T> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("school_config").select("value").eq("key", key).maybeSingle();
    if (!data) return fallback;
    return { ...fallback, ...(data.value as Partial<T>) };
  } catch {
    return fallback;
  }
}

/** Textos del Informe de Cierre cambiados por Dirección (vacío = textos originales). */
export async function getPromotionTexts(): Promise<PromotionTexts> {
  return getConfigValue<PromotionTexts>("promotion_texts", {});
}

/** Banner, informativo y calendario de matrícula (editable en Sitio web → Matrícula). */
export async function getEnrollmentContent(): Promise<EnrollmentContent> {
  const stored = await getConfigValue<Partial<EnrollmentContent>>("matricula_proceso", {});
  return { ...DEFAULT_ENROLLMENT, ...stored };
}

/** Comunicado y cupos 2027 (editable en Sitio web → Cupos y comunicado). */
export async function getVacanciesContent(): Promise<VacanciesContent> {
  const stored = await getConfigValue<Partial<VacanciesContent>>("cupos_publicos", {});
  return { ...DEFAULT_VACANCIES, ...stored };
}

/**
 * Cupos por sala, calculados desde la matrícula registrada (migración 0083:
 * solo entrega cantidades). null = todavía no se puede calcular.
 */
export async function getVacancyRows(content: VacanciesContent): Promise<VacancyRow[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("public_course_enrollment", { p_year: content.year });
    if (error || !data) return null;
    const rows = vacancyRows(data as CourseEnrollment[], content.capacity);
    return rows.length ? rows : null;
  } catch {
    return null;
  }
}

/** Sección de Admisión (SAE / Anótate en la Lista), editable en Sitio web → Admisión SAE. */
export async function getAdmissionContent(): Promise<AdmissionContent> {
  const stored = await getConfigValue<Partial<AdmissionContent>>("admision_sae", {});
  return { ...DEFAULT_ADMISSION, ...stored };
}

export interface ScheduleBlock {
  label: string;
  entrada: string;
  salida: string;
}

const DEFAULT_HOME_SCHEDULE: { blocks: ScheduleBlock[] } = {
  blocks: [
    { label: "Lunes a jueves", entrada: "08:15 hrs.", salida: "15:30 hrs." },
    { label: "Viernes", entrada: "08:15 hrs.", salida: "13:15 hrs." },
  ],
};

export async function getHomeScheduleContent(): Promise<{ blocks: ScheduleBlock[] }> {
  return getConfigValue("home_schedule", DEFAULT_HOME_SCHEDULE);
}

// Alineación por defecto = la apariencia actual del sitio: la historia ya
// se mostraba con `text-justify` por párrafo, misión/visión sin clase (=
// izquierda).
const DEFAULT_NUESTRA_ESCUELA_CONTENT = {
  historyParagraphs: HISTORY.paragraphs.map((text) => ({ text, align: "justify" as const })),
  mission: MISSION ?? "",
  missionAlign: "left" as const,
  vision: VISION ?? "",
  visionAlign: "left" as const,
};

export type NuestraEscuelaContent = {
  historyParagraphs: AlignedText[];
  mission: string;
  missionAlign: Align;
  vision: string;
  visionAlign: Align;
};

export async function getNuestraEscuelaContent(): Promise<NuestraEscuelaContent> {
  const stored = await getConfigValue<Partial<NuestraEscuelaContent>>("nuestra_escuela_content", {});
  return {
    ...DEFAULT_NUESTRA_ESCUELA_CONTENT,
    ...stored,
    historyParagraphs: stored.historyParagraphs
      ? normalizeParagraphs(stored.historyParagraphs, "justify")
      : DEFAULT_NUESTRA_ESCUELA_CONTENT.historyParagraphs,
    missionAlign: normalizeAlign(stored.missionAlign, "left"),
    visionAlign: normalizeAlign(stored.visionAlign, "left"),
  };
}

// La introducción del PEI ya se mostraba con `text-justify` por párrafo.
const DEFAULT_PROYECTO_EDUCATIVO_CONTENT = {
  introParagraphs: PEI_INTRO.paragraphs.map((text) => ({ text, align: "justify" as const })),
};

export type ProyectoEducativoContent = {
  introParagraphs: AlignedText[];
};

export async function getProyectoEducativoContent(): Promise<ProyectoEducativoContent> {
  const stored = await getConfigValue<Partial<ProyectoEducativoContent>>("proyecto_educativo_content", {});
  return {
    introParagraphs: stored.introParagraphs
      ? normalizeParagraphs(stored.introParagraphs, "justify")
      : DEFAULT_PROYECTO_EDUCATIVO_CONTENT.introParagraphs,
  };
}
