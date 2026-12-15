import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { getLogoDataUri } from "./DocumentHeader";
import { DirectorSignatureImage } from "./OfficialCertificateShared";
import { SITE } from "@/config/site";
import { formatDate, formatRun } from "@/lib/utils";
import type { InstitutionalProfile } from "@/services/school-config";

/**
 * Certificado de Matrícula -- acredita la matrícula vigente del estudiante
 * para un año escolar (curso, número y fecha de matrícula). Mismo formato
 * oficial que el Certificado de Alumno Regular (encabezado con RBD, firma,
 * timbre, folio y QR de verificación).
 */
export function CertificateMatricula({
  folio,
  studentName,
  studentRun,
  courseLabel,
  year,
  enrollmentNumber,
  enrolledAt,
  issuedAt,
  signatureName,
  signatureTitle,
  qrDataUrl,
  verificationCode,
  directorSignatureDataUri,
  stampDataUri,
  profile,
}: {
  folio: string;
  studentName: string;
  studentRun: string;
  courseLabel: string;
  year: number;
  /** Número (folio) de la matrícula, si tiene. */
  enrollmentNumber: string | null;
  /** Fecha en que se registró la matrícula (YYYY-MM-DD). */
  enrolledAt: string | null;
  issuedAt: string;
  signatureName: string;
  signatureTitle: string;
  qrDataUrl: string;
  verificationCode: string;
  /** Data URI de la firma escaneada del Director (ver getDirectorSignatureDataUri). Si es null, se muestra solo la línea de firma en blanco. */
  directorSignatureDataUri?: string | null;
  /** Data URI del timbre institucional (ver getInstitutionalStampDataUri). Si es null, se ve exactamente igual que antes. */
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}) {
  const logoDataUri = getLogoDataUri();
  // profile.address.city ya viene como "Llolleo, San Antonio" (para el
  // encabezado y el resto del sitio); el cuerpo del certificado nombra la
  // comuna aparte ("comuna de {commune}"), así que aquí solo se usa la
  // localidad.
  const locality = profile.address.city.split(",")[0].trim();
  const resolvedSignatureName = signatureName || profile.director;
  // La firma escaneada es la del Director -- si school_config tiene configurado un firmante distinto, se omite la imagen para no atribuirle una firma que no es la suya.
  const showDirectorSignatureImage = Boolean(directorSignatureDataUri) && resolvedSignatureName === profile.director;

  return (
    <Document title={`Certificado de Matrícula - ${studentName}`}>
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

        <Text style={pdfStyles.title}>CERTIFICADO DE MATRÍCULA</Text>

        <Text style={pdfStyles.paragraph}>
          La {profile.name}, RBD {profile.rbd}, ubicada en {profile.address.street}, {profile.address.neighborhood}, {locality}, comuna de{" "}
          {profile.officialRecognition.commune}, {profile.address.region}, certifica que{" "}
          <Text style={pdfStyles.bold}>{studentName}</Text>, RUN <Text style={pdfStyles.bold}>{formatRun(studentRun)}</Text>, se
          encuentra matriculado(a) en este establecimiento para el año escolar <Text style={pdfStyles.bold}>{year}</Text>, en{" "}
          <Text style={pdfStyles.bold}>{courseLabel}</Text>
          {enrollmentNumber ? `, con número de matrícula ${enrollmentNumber}` : ""}
          {enrolledAt ? `, registrada el ${formatDate(enrolledAt, { day: "numeric", month: "long", year: "numeric" })}` : ""}.
        </Text>

        <Text style={pdfStyles.paragraph}>
          Se extiende el presente certificado a petición de la persona interesada, para los fines que estime pertinentes.
        </Text>

        <Text style={pdfStyles.paragraph}>San Antonio, {formatDate(issuedAt, { day: "numeric", month: "long", year: "numeric" })}.</Text>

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
