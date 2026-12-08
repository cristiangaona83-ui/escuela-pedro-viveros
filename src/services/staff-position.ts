import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/features/auth/role-labels";
import type { RoleCode } from "@/types/database";

const words = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean);

/** "Elizabeth Acevedo Silva" corresponde a "Elizabeth del Pilar Acevedo Silva". */
function samePerson(a: string, b: string): boolean {
  const [short, long] = [words(a), words(b)].sort((x, y) => x.length - y.length);
  return short.length >= 2 && short.every((w) => long.includes(w));
}

/**
 * Cargo de quien está atendiendo: el del equipo institucional (por cuenta
 * vinculada o por nombre, solo si es inequívoco) y, si no figura, su rol.
 */
export async function getStaffPosition(profileId: string, fullName: string, roles: RoleCode[]): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_section_memberships").select("role_title, section, staff_members(full_name, profile_id)").eq("active", true);
  const rows = (data ?? []) as unknown as { role_title: string; section: string; staff_members: { full_name: string; profile_id: string | null } | null }[];

  const linked = rows.filter((r) => r.staff_members?.profile_id === profileId);
  const matches = linked.length > 0 ? linked : rows.filter((r) => r.staff_members && samePerson(r.staff_members.full_name, fullName));
  const sameName = new Set(matches.map((r) => r.staff_members!.full_name));
  if (sameName.size === 1) return (matches.find((r) => r.section === "directivo") ?? matches[0]).role_title;

  const role = (["inspectoria_general", "director", "utp", "administrativo", "superadmin"] as const).find((r) => roles.includes(r));
  return role ? ROLE_LABELS[role] : "";
}
