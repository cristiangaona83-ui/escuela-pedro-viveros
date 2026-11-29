import type { EarlyPersonalityGroupRow, EarlyPersonalityIndicatorRow, EarlyPersonalityValue, ParvulariaLevel } from "@/types/database";

export interface EarlyGroupView {
  group: EarlyPersonalityGroupRow;
  indicators: EarlyPersonalityIndicatorRow[];
  showObservations: boolean;
}

export interface EarlySectionView {
  section: string;
  groups: EarlyGroupView[];
}

/** Agrupa por sección respetando `sort_order`: las secciones quedan en el orden de su primer grupo. */
export function bySection<T>(items: T[], groupOf: (item: T) => EarlyPersonalityGroupRow): { section: string; items: T[] }[] {
  const sections = new Map<string, T[]>();
  for (const item of items.slice().sort((a, b) => groupOf(a).sort_order - groupOf(b).sort_order)) {
    const name = groupOf(item).section;
    sections.set(name, [...(sections.get(name) ?? []), item]);
  }
  return [...sections].map(([section, list]) => ({ section, items: list }));
}

/**
 * Lo que muestra el informe de un niño(a): los indicadores activos de su nivel,
 * más cualquiera que ya tenga un valor registrado aunque después se haya
 * desactivado (un informe ya hecho no pierde información al editar el catálogo).
 */
export function earlyReportSections(
  groups: EarlyPersonalityGroupRow[],
  indicators: EarlyPersonalityIndicatorRow[],
  level: ParvulariaLevel,
  ratings: Record<string, EarlyPersonalityValue>,
  observations: Record<string, string>
): EarlySectionView[] {
  const views: EarlyGroupView[] = [];
  for (const group of groups) {
    const visible = indicators
      .filter((i) => i.group_id === group.id)
      .filter((i) => ratings[i.id] || (group.active && i.active && (i.level === "Ambos" || i.level === level)))
      .sort((a, b) => a.sort_order - b.sort_order);
    const note = Boolean(observations[group.id]?.trim());
    if (visible.length === 0 && !note) continue;
    views.push({ group, indicators: visible, showObservations: note || group.has_observations });
  }
  return bySection(views, (v) => v.group).map((s) => ({ section: s.section, groups: s.items }));
}

export function earlyIndicatorIds(sections: EarlySectionView[]): string[] {
  return sections.flatMap((s) => s.groups.flatMap((g) => g.indicators.map((i) => i.id)));
}
