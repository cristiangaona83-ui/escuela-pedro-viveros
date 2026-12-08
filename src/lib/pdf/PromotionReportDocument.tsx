import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { getLogoDataUri } from "./DocumentHeader";
import { formatDate, formatRun } from "@/lib/utils";
import {
  ACCOMPANIMENT_COORDINATION,
  ACCOMPANIMENT_FIELDS,
  AREA_LABEL,
  ATTENDANCE_CAUSES,
  AUTHORIZATION_LABEL,
  CASE_SECTIONS,
  REASON_LABEL,
  SIMPLE_FIELDS,
  SITUATION_LABEL,
  formatAttendance,
  type Authorization,
  type ContributionArea,
  type FinalSituation,
  type RegulationRefs,
} from "@/lib/promotion";
import type { CaseSnapshot } from "@/services/promotion";
import type { InstitutionalProfile } from "@/services/school-config";

export interface PromotionReportProps {
  /** null: borrador sin validez. */
  folio: string | null;
  /** Código de control interno (no se publica en la verificación pública). */
  controlCode: string | null;
  year: number;
  issuedAt: string;
  profile: InstitutionalProfile;
  utpHead: { name: string; title: string };
  snapshot: CaseSnapshot;
  /** Informe breve: solo los apartados de la resolución directa. */
  simplified?: boolean;
  causes: string[];
  fields: Record<string, string>;
  /** Solo se pasa cuando la resolución está confirmada. */
  resolution: { decision: FinalSituation; confirmedAt: string } | null;
  proposed: FinalSituation | null;
  foundations: string | null;
  accompaniment: Record<string, string>;
  authorization: Authorization;
  authorizationDate: string | null;
  contributions: { area: ContributionArea; content: string; author: string; createdAt: string }[];
  attachments: string[];
  regulation: { versionLabel: string; refs: RegulationRefs } | null;
}

const GREEN = "#274a3a";
const LINE = "#cfded6";
const HEAD_FILL = "#e8f1ed";
const text = { fontSize: 9.5, lineHeight: 1.4 };
const justified = { ...text, textAlign: "justify" as const };
const label = { fontSize: 9, fontFamily: "Helvetica-Bold", color: GREEN };
const date = (value: string) => formatDate(value.length === 10 ? `${value}T12:00:00` : value, { day: "numeric", month: "long", year: "numeric" });
const grade = (value: number | null) => (value === null ? "—" : value.toFixed(1).replace(".", ","));

function Section({ letter, title, children, keep }: { letter: string; title: string; children: React.ReactNode; keep?: boolean }) {
  return (
    <View style={{ marginTop: 10 }} wrap={!keep}>
      <Text
        style={{ fontSize: 10, fontFamily: "Helvetica-Bold", color: GREEN, backgroundColor: HEAD_FILL, paddingVertical: 3, paddingHorizontal: 5, marginBottom: 4 }}
        minPresenceAhead={40}
      >
        {letter}. {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function Entry({ title, value }: { title: string; value: string | null | undefined }) {
  return (
    <View style={{ marginBottom: 4 }}>
      <Text style={label} minPresenceAhead={20}>
        {title}
      </Text>
      <Text style={justified}>{value?.trim() || "Sin registro."}</Text>
    </View>
  );
}

function Table({ rows }: { rows: [string, string][] }) {
  return (
    <View style={{ borderWidth: 1, borderColor: LINE }}>
      {rows.map(([key, value], i) => (
        <View key={key} style={{ flexDirection: "row", borderTopWidth: i === 0 ? 0 : 1, borderTopColor: LINE }} wrap={false}>
          <Text style={{ ...label, fontSize: 8.5, width: "34%", backgroundColor: HEAD_FILL, padding: 3 }}>{key}</Text>
          <Text style={{ fontSize: 9, width: "66%", padding: 3 }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function PromotionReportDocument(props: PromotionReportProps) {
  const { snapshot, fields, profile, utpHead, resolution, folio } = props;
  const logo = getLogoDataUri();
  const attendanceReason = snapshot.reasons.includes("asistencia");
  const byArea = (...areas: ContributionArea[]) => props.contributions.filter((c) => areas.includes(c.area));
  const contributions = (...areas: ContributionArea[]) =>
    byArea(...areas).map((c) => (
      <Entry key={`${c.area}-${c.createdAt}`} title={`Aporte de ${AREA_LABEL[c.area]} — ${c.author}, ${date(c.createdAt)}`} value={c.content} />
    ));
  const section = (id: string) => CASE_SECTIONS.find((s) => s.id === id)!;
  const entries = (id: string) =>
    section(id).fields.map((f) => <Entry key={f.key} title={f.label} value={fields[f.key] && f.type === "date" ? date(fields[f.key]) : fields[f.key]} />);
  const causes = ATTENDANCE_CAUSES.filter((c) => props.causes.includes(c.value)).map((c) => c.label);

  // Informe breve: solo se imprime lo que efectivamente se registró.
  const briefAreas: Record<string, ContributionArea[]> = { progreso: ["pedagogico", "pie", "asistencia"], socioemocional: ["convivencia"] };
  const brief = SIMPLE_FIELDS.filter((f) => fields[f.key]?.trim() || byArea(...(briefAreas[f.key] ?? [])).length > 0);
  const council: [string, string][] = [
    ...(attendanceReason && fields.confirmacion === "si" ? [["Consulta", "Realizada (confirmada al registrar la resolución)"] as [string, string]] : []),
    ...(fields.consejo_fecha ? [["Fecha", date(fields.consejo_fecha)] as [string, string]] : []),
    ...(fields.consejo_acta?.trim() ? [["Constancia", fields.consejo_acta.trim()] as [string, string]] : []),
  ];
  const briefCouncil = council.length > 0 || props.attachments.length > 0;
  const letterAfter = (offset: number) => "DEFGHIJKL"[brief.length + (briefCouncil ? 1 : 0) + offset];

  return (
    <Document title={`Análisis de promoción - ${snapshot.studentName}`}>
      <Page size="A4" style={[pdfStyles.page, { paddingTop: 36, paddingHorizontal: 40, paddingBottom: 46, fontSize: 9.5 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1.5, borderBottomColor: GREEN, paddingBottom: 6 }}>
          {logo && (
            // eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML
            <Image src={logo} style={{ width: 48, height: 48, borderRadius: 8 }} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, fontFamily: "Helvetica-Bold", color: "#213c30" }}>{profile.name.toUpperCase()}</Text>
            <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 2 }}>
              RBD {profile.rbd} · {profile.officialRecognition.commune} · Año escolar {props.year}
            </Text>
          </View>
          <Text style={{ fontSize: 8, color: GREEN, fontFamily: "Helvetica-Bold" }}>DOCUMENTO RESERVADO</Text>
        </View>

        <Text style={{ fontSize: 12.5, fontFamily: "Helvetica-Bold", textAlign: "center", marginTop: 8, color: "#1c3229" }}>
          INFORME INDIVIDUAL DE ANÁLISIS Y RESOLUCIÓN DE PROMOCIÓN ESCOLAR
        </Text>
        <Text style={{ fontSize: 9, textAlign: "center", color: "#325a38", marginTop: 2 }}>Decreto N.º 67/2018 – Artículos 10, 11 y 12</Text>
        {!folio && (
          <Text style={{ marginTop: 6, padding: 4, borderWidth: 1.5, borderColor: "#8a1c1c", color: "#8a1c1c", textAlign: "center", fontFamily: "Helvetica-Bold" }}>
            BORRADOR — SIN RESOLUCIÓN CONFIRMADA, SIN VALIDEZ
          </Text>
        )}

        <Section letter="A" title="Identificación">
          <Table
            rows={[
              ["Estudiante", snapshot.studentName],
              ["RUN / IPE", formatRun(snapshot.studentRun)],
              ["Curso", snapshot.course],
              ["Año académico", String(props.year)],
              ["Profesor(a) jefe", snapshot.homeroom ?? "Sin registro"],
              [profile.directorTitle, profile.director],
              [utpHead.title, utpHead.name],
              ["Fecha del informe", date(props.issuedAt)],
            ]}
          />
        </Section>

        <Section letter="B" title="Antecedentes académicos">
          <Table
            rows={[
              ...snapshot.rows.map((r): [string, string] => [r.subject, r.concept ? "Se informa con concepto (no incide en la promoción)" : grade(r.average)]),
              ["Promedio general anual", grade(snapshot.average)],
              ["Asignaturas reprobadas", snapshot.failed.length ? `${snapshot.failed.length}: ${snapshot.failed.join(", ")}` : "Ninguna"],
              ["Asistencia anual", formatAttendance(snapshot.attendance.rate)],
              [
                "Registros de asistencia",
                snapshot.attendance.recorded
                  ? `${snapshot.attendance.recorded - snapshot.attendance.absent} asistencias y ${snapshot.attendance.absent} inasistencias en ${snapshot.attendance.recorded} jornadas registradas`
                  : "Sin registros",
              ],
            ]}
          />
        </Section>

        <Section letter="C" title="Motivo del análisis">
          {snapshot.reasons.map((r) => (
            <Text key={r} style={text}>
              • {REASON_LABEL[r]}
            </Text>
          ))}
          {props.regulation && (
            <Text style={{ ...justified, marginTop: 3 }}>
              Marco aplicado: artículos 10, 11 y 12 del Decreto N.º 67/2018 y artículos {props.regulation.refs.requisitos}, {props.regulation.refs.analisis},{" "}
              {props.regulation.refs.acompanamiento}
              {attendanceReason ? ` y ${props.regulation.refs.asistencia}` : ""} del Reglamento de Evaluación y Promoción Escolar (
              {props.regulation.versionLabel}).
            </Text>
          )}
        </Section>

        {props.simplified ? (
          <>
            {brief.map((f, i) => (
              <Section key={f.key} letter={"DEFG"[i]} title={f.label}>
                {fields[f.key]?.trim() ? <Text style={justified}>{fields[f.key]}</Text> : null}
                {contributions(...(briefAreas[f.key] ?? []))}
              </Section>
            ))}
            {briefCouncil && (
              <Section letter={"DEFGH"[brief.length]} title="Consulta al Consejo de Profesores">
                {council.length > 0 && <Table rows={council} />}
                {props.attachments.length > 0 && <Entry title="Documentos de respaldo archivados" value={props.attachments.join("; ")} />}
              </Section>
            )}
          </>
        ) : (
          <>
        <Section letter="D" title="Antecedentes de asistencia">
          <Entry title="Causas informadas" value={causes.join(" ")} />
          {entries("asistencia")}
          {contributions("asistencia")}
          <Entry title="Documentos de respaldo archivados" value={props.attachments.join("; ")} />
          <Text style={{ fontSize: 8, color: "#5c6b66" }}>Las justificaciones y certificados no modifican el porcentaje real de asistencia.</Text>
        </Section>

        <Section letter="E" title="Progreso de los aprendizajes">
          {entries("progreso")}
          {contributions("pedagogico", "pie")}
        </Section>

        <Section letter="F" title="Brechas de aprendizaje">
          {entries("brechas")}
        </Section>

        <Section letter="G" title="Consideraciones socioemocionales (reservado)">
          {entries("socioemocional")}
          {contributions("convivencia")}
        </Section>

        <Section letter="H" title="Perspectiva del estudiante y del apoderado/a">
          {entries("perspectivas")}
          {entries("apoyos")}
        </Section>

        <Section letter="I" title="Consulta al Consejo de Profesores">
          {entries("consejo")}
          <Text style={{ fontSize: 8, color: "#5c6b66" }}>La opinión del Consejo de Profesores es consultiva.</Text>
        </Section>
          </>
        )}

        <Section letter={props.simplified ? letterAfter(0) : "J"} title="Resolución fundada">
          <View style={{ borderWidth: 1.5, borderColor: GREEN, padding: 6, marginBottom: 5 }} wrap={false}>
            <Text style={{ fontSize: 11, fontFamily: "Helvetica-Bold" }}>
              {resolution
                ? resolution.decision === "promovido"
                  ? "SE AUTORIZA LA PROMOCIÓN (Promovido/a)"
                  : "SE RESUELVE LA REPITENCIA (Reprobado/a)"
                : "PENDIENTE DE RESOLUCIÓN"}
            </Text>
            <Text style={{ fontSize: 8.5, color: "#5c6b66", marginTop: 2 }}>
              {resolution
                ? `Resolución registrada el ${date(resolution.confirmedAt)}.`
                : props.proposed
                  ? `Propuesta en estudio: ${SITUATION_LABEL[props.proposed]}. Requiere confirmación de Dirección.`
                  : "Aún no se registra una decisión."}
            </Text>
          </View>
          {!props.simplified || props.foundations?.trim() ? (
            <Entry title="Fundamentos pedagógicos de la decisión adoptada" value={props.foundations} />
          ) : (
            <Text style={justified}>Los fundamentos y antecedentes del caso se consignan en los registros del establecimiento.</Text>
          )}
        </Section>

        <Section letter={props.simplified ? letterAfter(1) : "K"} title="Plan de acompañamiento (artículo 12)" keep={props.simplified}>
          {ACCOMPANIMENT_FIELDS.filter((f) => !props.simplified || props.accompaniment[f.key]?.trim()).map((f) => (
            <Entry
              key={f.key}
              title={f.label}
              value={props.accompaniment[f.key] && f.type === "date" ? date(props.accompaniment[f.key]) : props.accompaniment[f.key]}
            />
          ))}
          <Entry
            title="Autorización del padre, madre o apoderado/a"
            value={`${AUTHORIZATION_LABEL[props.authorization]}${props.authorizationDate ? ` (${date(props.authorizationDate)})` : ""}.`}
          />
          <Text style={justified}>{ACCOMPANIMENT_COORDINATION}</Text>
        </Section>

        <View wrap={false} style={{ marginTop: 10 }}>
          <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold", color: GREEN, backgroundColor: HEAD_FILL, paddingVertical: 3, paddingHorizontal: 5 }}>
            {props.simplified ? letterAfter(2) : "L"}. FIRMAS
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 46 }}>
            {(
              [
                [snapshot.homeroom ?? "", "Profesor(a) Jefe"],
                [utpHead.name, utpHead.title],
                [profile.director, profile.directorTitle],
              ] as const
            ).map(([name, title]) => (
              <View key={title} style={{ width: "30%", borderTopWidth: 1, borderTopColor: "#1c2624", paddingTop: 3, alignItems: "center" }}>
                <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold", textAlign: "center" }}>{name}</Text>
                <Text style={{ fontSize: 8.5, color: "#5c6b66", textAlign: "center" }}>{title}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text
          fixed
          style={{ position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 7.5, color: "#5c6b66", textAlign: "center" }}
          render={({ pageNumber, totalPages }) =>
            `${folio ? `Folio ${folio} · Código de control ${props.controlCode}` : "Borrador"} · Emitido el ${date(props.issuedAt)} · Confidencial: uso interno · Página ${pageNumber} de ${totalPages}`
          }
        />
      </Page>
    </Document>
  );
}
