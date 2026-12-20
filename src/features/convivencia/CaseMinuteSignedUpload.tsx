"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateFile, FileValidationError } from "@/lib/supabase/storage";

const ALLOWED_TYPES: Record<string, "application/pdf" | "image/jpeg" | "image/png"> = {
  "application/pdf": "application/pdf",
  "image/jpeg": "image/jpeg",
  "image/png": "image/png",
};

/** Carga del acta firmada (escaneada) tras la firma física. No reemplaza
 * versiones anteriores: cada carga queda como una fila nueva. */
export function CaseMinuteSignedUpload({ minuteId }: { minuteId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);

    const contentType = ALLOWED_TYPES[file.type];
    if (!contentType) {
      setLoading(false);
      setError("Solo se aceptan archivos PDF, JPG o PNG.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setError("Sesión no válida.");
      return;
    }

    try {
      const path = await uploadPrivateFile(`actas-caso/${minuteId}`, file, contentType === "application/pdf" ? "document" : "image");
      const { error: insertError } = await supabase.from("case_minute_attachments").insert({
        minute_id: minuteId,
        storage_path: path,
        file_name: file.name,
        content_type: contentType,
        uploaded_by: user.id,
      });
      if (insertError) {
        setError("No pudimos registrar el acta firmada.");
        setLoading(false);
        return;
      }

      await supabase.rpc("log_audit", {
        p_action: "subir_acta_firmada",
        p_module: "convivencia",
        p_entity: "case_minute_attachments",
        p_entity_id: minuteId,
        p_details: { file_name: file.name },
      });

      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch (err) {
      setLoading(false);
      setError(err instanceof FileValidationError ? err.message : "No pudimos subir el archivo.");
    }
  }

  return (
    <div>
      <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={handleFileChange} />
      <Button type="button" size="sm" variant="secondary" disabled={loading} onClick={() => inputRef.current?.click()}>
        <Upload className="h-4 w-4" /> {loading ? "Subiendo…" : "Subir acta firmada"}
      </Button>
      {error && (
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
    </div>
  );
}
