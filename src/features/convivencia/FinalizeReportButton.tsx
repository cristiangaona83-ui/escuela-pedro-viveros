"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";

/** Pasa un informe de borrador a finalizada. Una vez finalizado, el
 * profesional ya no puede volver a editarlo (RLS) -- solo director/
 * superadmin conservan esa facultad correctiva. */
export function FinalizeReportButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleFinalize() {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    await supabase
      .from("psychologist_reports")
      .update({ status: "finalizada", finalized_at: new Date().toISOString(), finalized_by: user.id })
      .eq("id", reportId);

    await supabase.rpc("log_audit", {
      p_action: "finalizar_informe_psicologo",
      p_module: "convivencia",
      p_entity: "psychologist_reports",
      p_entity_id: reportId,
      p_details: {},
    });

    setLoading(false);
    router.refresh();
  }

  return (
    <Button type="button" size="sm" onClick={handleFinalize} disabled={loading}>
      <CheckCircle2 className="h-4 w-4" /> {loading ? "Finalizando…" : "Finalizar informe"}
    </Button>
  );
}
