"use client";

import { useState } from "react";
import { requestPdf } from "@/lib/download-pdf";

/** Emite y abre el Certificado de Matrícula (PDF con folio y QR) de una matrícula vigente. */
export function EnrollmentCertificateButton({ enrollmentId }: { enrollmentId: string }) {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    const result = await requestPdf("/plataforma/api/certificados/matricula", { enrollment_id: enrollmentId });
    setLoading(false);
    if (!result.ok) window.alert(result.error ?? "No se pudo generar el certificado.");
  }

  return (
    <button type="button" onClick={handleClick} disabled={loading} className="hover:underline disabled:opacity-50">
      {loading ? "Generando…" : "Certificado"}
    </button>
  );
}
