"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import type { CaseMinuteModule } from "@/types/database";

/** Pasa un acta de borrador a finalizada. Una vez finalizada, solo
 * director/superadmin conservan la facultad de seguir editándola (RLS). */
export function FinalizeMinuteButton({ minuteId, module: minuteModule }: { minuteId: string; module: CaseMinuteModule }) {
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
      .from("case_minutes")
      .update({ status: "finalizada", finalized_at: new Date().toISOString(), finalized_by: user.id })
      .eq("id", minuteId);

    await supabase.rpc("log_audit", {
      p_action: "finalizar_acta_caso",
      p_module: minuteModule,
      p_entity: "case_minutes",
      p_entity_id: minuteId,
      p_details: {},
    });

    setLoading(false);
    router.refresh();
  }

  return (
    <Button type="button" size="sm" onClick={handleFinalize} disabled={loading}>
      <CheckCircle2 className="h-4 w-4" /> {loading ? "Finalizando…" : "Finalizar acta"}
    </Button>
  );
}
