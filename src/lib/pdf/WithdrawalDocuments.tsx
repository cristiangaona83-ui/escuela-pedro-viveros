import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { pdfStyles } from "./styles";
import { getLogoDataUri } from "./DocumentHeader";
import { DirectorSignatureImage } from "./OfficialCertificateShared";
import { SITE } from "@/config/site";
import { formatDate, formatRun } from "@/lib/utils";
import type { InstitutionalProfile } from "@/services/school-config";

/**
 * Documentos que se emiten automáticamente al registrar un retiro
 * (ver supabase/migrations/0078_documentos_de_retiro.sql):
 *   - Constancia de retiro
 *   - Certificado de traslado
 * Mismo formato institucional que el Certificado de Alumno Regular y el de
 * Matrícula: encabezado con RBD, firma y timbre del Director, folio y QR de
 * verificación pública.
 */

export type WithdrawalDocumentType = "constancia_retiro" | "certificado_traslado";

export interface WithdrawalDocumentProps {
  type: WithdrawalDocumentType;
  folio: string;
  studentName: string;
  studentRun: string;
  courseLabel: string;
  year: number;
  /** Fecha efectiva del retiro (YYYY-MM-DD), tomada del registro de retiro. */
  effectiveDate: string;
  /** Solo para el Certificado de traslado; si no se registró, no se menciona. */
  destinationSchool?: string | null;
  issuedAt: string;
  signatureName: string;
  signatureTitle: string;
  qrDataUrl: string;
  verificationCode: string;
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}

export const WITHDRAWAL_DOCUMENT_TITLES: Record<WithdrawalDocumentType, string> = {
  constancia_retiro: "CONSTANCIA DE RETIRO",
  certificado_traslado: "CERTIFICADO DE TRASLADO",
};

const longDate = (value: string) => formatDate(value, { day: "numeric", month: "long", year: "numeric" });

export function WithdrawalDocument(props: WithdrawalDocumentProps) {
  const { type, studentName, studentRun, courseLabel, year, effectiveDate, profile } = props;
  const locality = profile.address.city.split(",")[0].trim();
  const destination = type === "certificado_traslado" ? props.destinationSchool?.trim() || null : null;

  const school = (
    <>
      La {profile.name}, RBD {profile.rbd}, ubicada en {profile.address.street}, {profile.address.neighborhood}, {locality}, comuna de{" "}
      {profile.officialRecognition.commune}, {profile.address.region}, certifica que{" "}
      <Text style={pdfStyles.bold}>{studentName}</Text>, RUN <Text style={pdfStyles.bold}>{formatRun(studentRun)}</Text>,
    </>
  );

  const body: ReactNode =
    type === "constancia_retiro" ? (
      <>
        {school} estuvo matriculado(a) en este establecimiento en <Text style={pdfStyles.bold}>{courseLabel}</Text> durante el año escolar{" "}
        <Text style={pdfStyles.bold}>{year}</Text>, y fue retirado(a) con fecha <Text style={pdfStyles.bold}>{longDate(effectiveDate)}</Text>.
      </>
    ) : (
      <>
        {school} alumno(a) de <Text style={pdfStyles.bold}>{courseLabel}</Text> durante el año escolar <Text style={pdfStyles.bold}>{year}</Text>,
        se retiró de este establecimiento con fecha <Text style={pdfStyles.bold}>{longDate(effectiveDate)}</Text>
        {destination ? (
          <>
            {" "}para continuar sus estudios en <Text style={pdfStyles.bold}>{destination}</Text>.
          </>
        ) : (
          <> para continuar sus estudios en otro establecimiento educacional.</>
        )}
      </>
    );

  return (
    <InstitutionalLetter {...props} title={WITHDRAWAL_DOCUMENT_TITLES[type]}>
      <Text style={pdfStyles.paragraph}>{body}</Text>
    </InstitutionalLetter>
  );
}

/** Diseño común (el mismo del Certificado de Alumno Regular / de Matrícula). */
function InstitutionalLetter({
  title,
  children,
  folio,
  issuedAt,
  signatureName,
  signatureTitle,
  qrDataUrl,
  verificationCode,
  directorSignatureDataUri,
  stampDataUri,
  profile,
  studentName,
}: WithdrawalDocumentProps & { title: string; children: ReactNode }) {
  const logoDataUri = getLogoDataUri();
  const resolvedSignatureName = signatureName || profile.director;
  // La firma escaneada es la del Director: si el firmante configurado es otra persona, no se le atribuye.
  const showDirectorSignatureImage = Boolean(directorSignatureDataUri) && resolvedSignatureName === profile.director;
  const documentTitle = title.charAt(0) + title.slice(1).toLowerCase();

  return (
    <Document title={`${documentTitle} - ${studentName}`}>
      <Page size="A4" style={pdfStyles.page}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 28 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {logoDataUri ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML
              <Image src={logoDataUri} style={{ width: 56, height: 56, borderRadius: 8 }} />
            ) : (
              <View style={[pdfStyles.logoBox, { width: 56, height: 56 }]}>
                <Text style={pdfStyles.logoText}>PV</Text>
              </View>
            )}
            <View>
              <Text style={{ fontSize: 11.5, fontFamily: "Helvetica-Bold", color: "#213c30" }}>{profile.name.toUpperCase()}</Text>
              <Text style={{ fontSize: 8.5, color: "#5c6b66", marginTop: 3 }}>RBD {profile.rbd}</Text>
              <Text style={{ fontSize: 8.5, color: "#5c6b66", marginTop: 1 }}>
                {profile.address.street}, {profile.address.neighborhood}, {profile.address.city}
              </Text>
              <Text style={{ fontSize: 8.5, color: "#5c6b66", marginTop: 1 }}>{profile.address.region}</Text>
            </View>
          </View>
          <Text style={pdfStyles.folio}>Folio {folio}</Text>
        </View>

        <Text style={pdfStyles.title}>{title}</Text>

        {children}

        <Text style={pdfStyles.paragraph}>
          Se extiende el presente documento a petición de la persona interesada, para los fines que estime pertinentes.
        </Text>

        <Text style={pdfStyles.paragraph}>San Antonio, {longDate(issuedAt)}.</Text>

        <View style={pdfStyles.footerRow}>
          <View style={pdfStyles.signatureBlock}>
            <View style={{ marginTop: 4 }}>
              <DirectorSignatureImage
                directorSignatureDataUri={showDirectorSignatureImage ? directorSignatureDataUri : null}
                stampDataUri={showDirectorSignatureImage ? stampDataUri : null}
              />
            </View>
            <Text style={pdfStyles.signatureName}>{resolvedSignatureName}</Text>
            <Text style={pdfStyles.signatureTitle}>{signatureTitle || profile.directorTitle}</Text>
            <Text style={pdfStyles.signatureTitle}>{profile.name}</Text>
          </View>
          <View style={{ alignItems: "center" }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
            {qrDataUrl && <Image src={qrDataUrl} style={pdfStyles.qr} />}
            <Text style={{ fontSize: 7, color: "#8a938f", marginTop: 4 }}>Verificar autenticidad</Text>
          </View>
        </View>

        <Text style={pdfStyles.disclaimer}>
          Folio: {folio} · Documento emitido por la plataforma pedagógica del establecimiento. Verifique su autenticidad en{" "}
          {SITE.domains.public}/verificar con el código:
        </Text>
        <Text style={pdfStyles.verificationCode}>{verificationCode}</Text>
      </Page>
    </Document>
  );
}
