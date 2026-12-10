import { Children, cloneElement, isValidElement } from "react";
import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import { getLogoDataUri } from "@/lib/pdf/DocumentHeader";
import { SITE } from "@/config/site";
import { ENROLLMENT_CHECKLIST, IMAGE_AUTH_OPTIONS, SUPPORT_OPTIONS, TRANSPORT_OPTIONS, ADMISSION_TYPES } from "@/lib/matricula";
import { displayId } from "@/lib/run";
import { MEALS_DISCLAIMER, MEALS_NEED_OPTIONS, MEALS_SECTION_TITLE, MEALS_YES_NO, mealsNeedsDetail } from "@/lib/meals";
import { NOT_CONDITIONING, OTHER_SUPPORT_EXAMPLES, OTHER_SUPPORT_QUESTION, PIE_OPTIONS, SUPPORT_SECTION_TITLE, pieApplies, pieBackgroundText, pieQuestion } from "@/lib/pie";
import type { MatriculaFichaData } from "@/services/matricula-ficha";

const GREEN = "#0b5540";
const BAR = "#e7f3ee";
const LINE = "#c9d9d2";
const LABEL = "#5f6f6a";

function dateText(value: string): string {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return y && m && d ? `${d}-${m}-${y}` : value;
}

// Márgenes laterales iguales; el contenido queda centrado en la hoja.
const MARGIN = 40;
const PAGE = { paddingTop: 26, paddingHorizontal: MARGIN, paddingBottom: 46, fontFamily: "Helvetica", color: "#1c2624" } as const;

/**
 * Encabezado institucional: insignia oficial a la izquierda, establecimiento al
 * centro y año / número de matrícula a la derecha. Los dos costados miden lo
 * mismo para que el centro quede realmente centrado. `compact`: páginas 2 y 3.
 */
function Header({ data, compact }: { data: MatriculaFichaData; compact?: boolean }) {
  const crest = data.crest ?? getLogoDataUri();
  // La imagen es cuadrada: 76 pt ≈ 27 mm (insignia ≈ 26 mm de alto); compacta ≈ 15 mm.
  const size = compact ? 44 : 76;
  const side = 94;
  const sideLabel = { fontSize: 6.5, fontFamily: "Helvetica-Bold", color: LABEL, letterSpacing: 0.4 } as const;
  const sideValue = { fontSize: compact ? 9 : 10.5, fontFamily: "Times-Bold", color: "#1c2624", marginTop: 1 } as const;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: side }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
          {crest && <Image src={crest} style={{ width: size, height: size }} />}
        </View>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={{ fontSize: compact ? 10.5 : 12.5, fontFamily: "Times-Bold", color: GREEN, textAlign: "center" }}>{SITE.name.toUpperCase()}</Text>
          <Text style={{ fontSize: compact ? 8 : 9, fontFamily: "Times-Roman", marginTop: 3 }}>RBD {SITE.rbd} · San Antonio</Text>
          <Text style={{ fontSize: compact ? 7 : 8, fontFamily: "Helvetica-Bold", color: LABEL, letterSpacing: 1.2, marginTop: 3 }}>INSPECTORÍA GENERAL</Text>
        </View>
        <View style={{ width: side, alignItems: "flex-end" }}>
          <Text style={sideLabel}>AÑO ESCOLAR</Text>
          <Text style={sideValue}>{data.yearLabel || "________"}</Text>
          <Text style={[sideLabel, { marginTop: compact ? 3 : 7 }]}>N° DE MATRÍCULA</Text>
          <Text style={sideValue}>{data.folio || "________"}</Text>
        </View>
      </View>
      <View style={{ borderBottomWidth: 1, borderBottomColor: GREEN, marginTop: compact ? 4 : 6 }} />
    </View>
  );
}

function DocumentTitle({ year }: { year: string }) {
  return (
    <View style={{ alignItems: "center", marginTop: 8 }}>
      <Text style={{ fontSize: 15, fontFamily: "Times-Bold", letterSpacing: 1.5 }}>FICHA DE MATRÍCULA</Text>
      <Text style={{ fontSize: 9.5, fontFamily: "Times-Roman", letterSpacing: 1, marginTop: 2 }}>AÑO ESCOLAR {year || "________"}</Text>
    </View>
  );
}

/** Título de cada página; la indicación de llenado solo va en la ficha en blanco. */
function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <View style={{ marginTop: 9 }}>
      <Text style={{ fontSize: 11.5, fontFamily: "Times-Bold", color: GREEN }}>{title}</Text>
      {note && <Text style={{ fontSize: 7.5, color: LABEL, marginTop: 2 }}>{note}</Text>}
    </View>
  );
}

function Footer({ page, blank }: { page: number; blank: boolean }) {
  return (
    <View style={{ position: "absolute", bottom: 18, left: MARGIN, right: MARGIN, borderTopWidth: 0.75, borderTopColor: LINE, paddingTop: 5, flexDirection: "row", justifyContent: "space-between" }} fixed>
      <Text style={{ fontSize: 7, color: LABEL }}>
        {blank ? "Ficha para registro manual y posterior digitalización · Resguardo institucional" : "Registro institucional de matrícula · Documento de uso reservado"}
      </Text>
      <Text style={{ fontSize: 7, color: LABEL }}>Página {page} de 3</Text>
    </View>
  );
}

function Bar({ children }: { children: string }) {
  return (
    <View style={{ backgroundColor: BAR, borderRadius: 2, paddingVertical: 3.5, paddingHorizontal: 7, marginTop: 8, marginBottom: 4 }}>
      <Text style={{ fontSize: 8.8, fontFamily: "Helvetica-Bold", color: GREEN, letterSpacing: 0.3 }}>{children}</Text>
    </View>
  );
}

/** `roomy`: en la ficha en blanco los campos son más altos, para poder escribir a mano. */
function Field({ label, value, flex = 1, tall, solo, roomy }: { label: string; value?: string; flex?: number; tall?: boolean; solo?: boolean; roomy?: boolean }) {
  // `solo`: campo suelto (fuera de una fila) -- sin flex, para que no se estire hacia abajo.
  return (
    <View style={{ flex: solo ? undefined : flex, marginBottom: 4 }}>
      <Text style={{ fontSize: 7.6, fontFamily: "Helvetica-Bold", color: LABEL }}>{label}</Text>
      <View style={{ borderBottomWidth: 0.75, borderBottomColor: LINE, minHeight: tall ? (roomy ? 46 : 34) : roomy ? 24 : 16, justifyContent: "flex-end", paddingBottom: 1.5 }}>
        <Text style={{ fontSize: 10, color: "#1c2624" }}>{value && value.trim() ? value : " "}</Text>
      </View>
    </View>
  );
}

function Row({ children, roomy }: { children: React.ReactNode; roomy?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      {Children.map(children, (child) => (isValidElement<{ roomy?: boolean }>(child) ? cloneElement(child, { roomy }) : child))}
    </View>
  );
}

function Check({ label, checked }: { label: string; checked: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 16, marginBottom: 3 }}>
      <View style={{ width: 9, height: 9, borderWidth: 0.9, borderColor: GREEN, alignItems: "center", justifyContent: "center", marginRight: 4 }}>
        {checked && <View style={{ width: 5, height: 5, backgroundColor: GREEN }} />}
      </View>
      <Text style={{ fontSize: 9.3, color: "#1c2624" }}>{label}</Text>
    </View>
  );
}

function Checks({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 2, marginBottom: 4 }}>{children}</View>;
}

function Label({ children }: { children: string }) {
  return <Text style={{ fontSize: 7.6, fontFamily: "Helvetica-Bold", color: LABEL, marginTop: 3 }}>{children}</Text>;
}

/** Pregunta del apartado de apoyos: más marcada que la etiqueta de un campo. */
function Question({ children }: { children: string }) {
  return <Text style={{ fontSize: 9.3, fontFamily: "Helvetica-Bold", color: "#1c2624", marginTop: 3, marginBottom: 2 }}>{children}</Text>;
}

/** Casillas en columnas iguales, para que las de ambas preguntas queden alineadas. */
function Columns({ options, value }: { options: readonly { value: string; label: string }[]; value: string }) {
  return (
    <View style={{ flexDirection: "row", marginTop: 1, marginBottom: 2 }}>
      {options.map((o) => (
        <View key={o.value} style={{ flex: 1 }}>
          <Check label={o.label} checked={value === o.value} />
        </View>
      ))}
    </View>
  );
}

const HINT = { fontSize: 7.8, color: LABEL, lineHeight: 1.3, textAlign: "justify" } as const;

/**
 * Ficha de matrícula de Inspectoría General -- mismo formato de la ficha impresa
 * (3 páginas: 1. Matrícula e identificación, 2. Responsables y antecedentes,
 * 3. Constancias y cierre). En blanco sirve para completar a mano; con datos,
 * es el comprobante de lo registrado en la plataforma.
 */
export function MatriculaFichaDocument({ data }: { data: MatriculaFichaData }) {
  const f = data.form;
  const pickup = [...f.pickup, { full_name: "", relationship: "", phone: "" }, { full_name: "", relationship: "", phone: "" }].slice(0, Math.max(2, f.pickup.length));
  const sexText = f.sex === "F" ? "Femenino" : f.sex === "M" ? "Masculino" : "";

  const roomy = !f.first_names && !f.run;
  // Desde 2027, apoyos y PIE forman un apartado propio; las fichas anteriores no cambian.
  const supportSection = pieApplies(data.yearLabel);

  const control = (
    <>
      <Bar>CONTROL DE ANTECEDENTES</Bar>
      <Label>Documentos recibidos / verificados</Label>
      <Checks>
        {ENROLLMENT_CHECKLIST.map((d) => (
          <Check key={d.code} label={d.label} checked={Boolean(f.documents[d.code])} />
        ))}
      </Checks>
      <Text style={{ fontSize: 7.8, color: LABEL, marginTop: 2 }}>*Según corresponda al caso. La documentación solicitada debe ajustarse a los requisitos legales vigentes.</Text>
    </>
  );

  return (
    <Document title={`Ficha de matrícula${f.run ? ` - ${f.first_names} ${f.paternal_last_name}` : ""}`}>
      <Page size="A4" style={PAGE}>
        <Header data={data} />
        <DocumentTitle year={data.yearLabel} />
        <SectionTitle title="1. Matrícula e identificación" note={roomy ? "Complete con letra clara. Los campos se validarán en el registro digital." : undefined} />
        <Bar>DATOS DE MATRÍCULA</Bar>
        <Row roomy={roomy}>
          <Field label="Año escolar" value={data.yearLabel} />
          <Field label="Fecha de matrícula" value={dateText(f.enrolled_at)} />
          <Field label="Curso de ingreso" value={data.courseLabel} />
          <Field label="Folio (uso interno)" value={data.folio} />
        </Row>
        <Label>Tipo de matrícula</Label>
        <Checks>
          {ADMISSION_TYPES.map((t) => (
            <Check key={t} label={t} checked={f.admission_type === t} />
          ))}
        </Checks>
        <Field label="Establecimiento de procedencia (si corresponde)" value={f.origin_school} solo roomy={roomy} />

        <Bar>IDENTIFICACIÓN DEL ESTUDIANTE</Bar>
        <Row roomy={roomy}>
          <Field label="Nombres" value={f.first_names} flex={2} />
          <Field label="Apellido paterno" value={f.paternal_last_name} />
          <Field label="Apellido materno" value={f.maternal_last_name} />
        </Row>
        <Row roomy={roomy}>
          <Field label="RUN / RUT" value={displayId(f.run)} />
          <Field label="IPE (si corresponde)" value={f.ipe} />
          <Field label="Fecha de nacimiento" value={dateText(f.birth_date)} />
        </Row>
        <Row roomy={roomy}>
          <Field label="Nacionalidad" value={f.nationality} />
          <Field label="Sexo registral (si consta)" value={sexText} />
          <Field label="Nombre social / preferido" value={f.social_name} />
        </Row>
        <Field label="Domicilio completo" value={f.address_street} solo roomy={roomy} />
        <Row roomy={roomy}>
          <Field label="Comuna" value={f.address_commune} />
          <Field label="Sector / localidad" value={f.address_sector} />
        </Row>

        <Bar>APODERADO/A TITULAR</Bar>
        <Row roomy={roomy}>
          <Field label="Nombre completo" value={f.guardian.full_name} flex={2} />
          <Field label="RUN / RUT" value={displayId(f.guardian.run)} />
        </Row>
        <Row roomy={roomy}>
          <Field label="Vínculo con estudiante" value={f.guardian.relationship} />
          <Field label="Teléfono principal" value={f.guardian.phone} />
          <Field label="Teléfono alternativo" value={f.guardian.phone_alt} />
        </Row>
        <Row roomy={roomy}>
          <Field label="Correo electrónico" value={f.guardian.email} />
          <Field label="Domicilio si es distinto" value={f.guardian.address} />
        </Row>
        <Footer page={1} blank={roomy} />
      </Page>

      <Page size="A4" style={PAGE}>
        <Header data={data} compact />
        <SectionTitle title="2. Responsables y antecedentes esenciales" note={roomy ? "Solo registre datos necesarios para el funcionamiento y seguridad escolar." : undefined} />
        <Bar>APODERADO/A SUPLENTE</Bar>
        <Row roomy={roomy}>
          <Field label="Nombre completo" value={f.substitute.full_name} flex={2} />
          <Field label="RUN / RUT" value={displayId(f.substitute.run)} />
        </Row>
        <Row roomy={roomy}>
          <Field label="Vínculo con estudiante" value={f.substitute.relationship} />
          <Field label="Teléfono de contacto" value={f.substitute.phone} />
        </Row>

        <Bar>PERSONAS AUTORIZADAS PARA RETIRO</Bar>
        {pickup.map((p, i) => (
          <Row key={i} roomy={roomy}>
            <Field label="Nombre completo / vínculo" value={[p.full_name, p.relationship].filter(Boolean).join(" — ")} flex={2} />
            <Field label="Documento / teléfono" value={p.phone} />
          </Row>
        ))}
        <Field label="Restricciones de retiro formalmente acreditadas (solo lo indispensable)" value={f.pickup_restriction} tall solo roomy={roomy} />

        <Bar>CONTACTO DE EMERGENCIA Y BIENESTAR</Bar>
        <Row roomy={roomy}>
          <Field label="Contacto de emergencia (si es diferente)" value={f.emergency.full_name} flex={2} />
          <Field label="Teléfono" value={f.emergency.phone} />
        </Row>
        <Field label="Alertas indispensables para respuesta de emergencia (sin diagnósticos extensos)" value={f.emergency_alerts} tall solo roomy={roomy} />
        {!supportSection && (
          <>
            <Label>¿Requiere coordinación de apoyos escolares?</Label>
            <Checks>
              {SUPPORT_OPTIONS.map((o) => (
                <Check key={o.value} label={o.label} checked={f.support_coordination === o.value} />
              ))}
            </Checks>
          </>
        )}
        <Label>Forma habitual de traslado</Label>
        <Checks>
          {TRANSPORT_OPTIONS.map((o) => (
            <Check key={o.value} label={o.label} checked={f.transport_mode === o.value} />
          ))}
        </Checks>

        {supportSection && (
          <>
            {/* Sin permiso para ver la situación PIE, la ficha muestra solo los otros apoyos. */}
            <Bar>{data.pie ? SUPPORT_SECTION_TITLE.toUpperCase() : "APOYOS EDUCATIVOS"}</Bar>
            {data.pie && (
              <>
                <Question>{pieQuestion(data.yearLabel)}</Question>
                <Columns options={PIE_OPTIONS} value={f.pie_status} />
                {data.pie.background && (
                  <Text style={HINT}>{`${pieBackgroundText(data.pie.background, data.yearLabel)} No confirma por sí solo la situación ${data.yearLabel}.`}</Text>
                )}
              </>
            )}
            <Question>{OTHER_SUPPORT_QUESTION}</Question>
            <Columns options={SUPPORT_OPTIONS.map((o) => ({ value: o.value, label: `${o.label}.` }))} value={f.support_coordination} />
            <Text style={HINT}>{OTHER_SUPPORT_EXAMPLES}</Text>
            <Text style={{ fontSize: 8.3, fontFamily: "Helvetica-Oblique", color: "#1c2624", marginTop: 4 }}>{NOT_CONDITIONING}</Text>
          </>
        )}

        {data.showMeals && (
          <>
            <Bar>{MEALS_SECTION_TITLE.toUpperCase()}</Bar>
            <View style={{ flexDirection: "row" }}>
              <View style={{ flex: 1 }}>
                <Question>¿Desayuna en la escuela?</Question>
                <Checks>
                  {MEALS_YES_NO.map((o) => (
                    <Check key={o.value} label={o.label} checked={f.meals.breakfast === o.value} />
                  ))}
                </Checks>
              </View>
              <View style={{ flex: 1 }}>
                <Question>¿Almuerza en la escuela?</Question>
                <Checks>
                  {MEALS_YES_NO.map((o) => (
                    <Check key={o.value} label={o.label} checked={f.meals.lunch === o.value} />
                  ))}
                </Checks>
              </View>
            </View>
            <Question>¿Presenta alguna necesidad alimentaria especial?</Question>
            <Checks>
              {MEALS_NEED_OPTIONS.map((o) => (
                <Check key={o.value} label={o.label} checked={f.meals.special_need === o.value} />
              ))}
            </Checks>
            <Field label="Especificar necesidad alimentaria" value={mealsNeedsDetail(f.meals.special_need) || roomy ? f.meals.special_need_detail : ""} solo />
            <Text style={HINT}>{MEALS_DISCLAIMER}</Text>
          </>
        )}

        {!data.showMeals && control}
        <Footer page={2} blank={roomy} />
      </Page>

      <Page size="A4" style={PAGE}>
        <Header data={data} compact />
        <SectionTitle title="3. Constancias y cierre administrativo" note={data.hasCommitmentsDoc ? undefined : "Las autorizaciones opcionales son independientes de la matrícula."} />
        {/* Con el apartado de alimentación la página 2 no tiene espacio: el control de antecedentes pasa aquí. */}
        {data.showMeals && control}
        <Bar>CONSTANCIAS DE INFORMACIÓN</Bar>
        <Label>Marque cuando corresponda:</Label>
        <Checks>
          <Check label="Reglamento interno informado" checked={f.rules_informed} />
          <Check label="Reglamento de evaluación informado" checked={f.evaluation_rules_informed} />
          <Check label="Información de privacidad entregada" checked={f.privacy_informed} />
        </Checks>

        <Bar>{data.hasCommitmentsDoc ? "AUTORIZACIONES Y PREFERENCIAS" : "AUTORIZACIONES OPCIONALES"}</Bar>
        {data.hasCommitmentsDoc ? (
          <Text style={{ fontSize: 9.3, color: "#1c2624", marginBottom: 4, textAlign: "justify", lineHeight: 1.35 }}>
            Las autorizaciones de imágenes y salidas educativas, la preferencia sobre clases de Religión y la entrega del Reglamento Interno se registran en el documento
            «Compromisos y autorizaciones» del año {data.yearLabel}.
          </Text>
        ) : (
          <>
            <Label>Uso institucional de imágenes del estudiante:</Label>
            <Checks>
              {IMAGE_AUTH_OPTIONS.map((o) => (
                <Check key={o.value} label={o.label} checked={f.image_authorization === o.value} />
              ))}
            </Checks>
            <Text style={{ fontSize: 7, color: LABEL }}>
              La autorización de imágenes es voluntaria y no condiciona la matrícula. Su alcance y revocación se gestionarán según la política institucional.
            </Text>
          </>
        )}
        <Label>Información sobre actividades y salidas:</Label>
        <Checks>
          <Check label="Información entregada" checked={f.outings_informed} />
        </Checks>
        <Text style={{ fontSize: 7.8, color: LABEL }}>Esta constancia no reemplaza la autorización específica que pueda requerirse para cada salida educativa.</Text>

        <Bar>OBSERVACIONES ADMINISTRATIVAS</Bar>
        <Field label="Pendientes, documentos por revisar o datos que requieren verificación (no incluir antecedentes sensibles)" value={f.notes} tall solo roomy={roomy} />

        <Bar>CIERRE Y FIRMAS</Bar>
        <Row roomy={roomy}>
          <Field label="Responsable del proceso de matrícula" value={data.responsible ? `${data.responsible.name}\n${data.responsible.title}` : f.received_by} flex={2} />
          <Field label="Fecha / hora de registro" value={data.registeredAt || dateText(f.enrolled_at)} />
        </Row>
        <View style={{ height: 8 }} />
        <Row roomy={roomy}>
          <Field label="Nombre del apoderado/a que declara" value={data.signerName || f.guardian.full_name} flex={2} />
          <Field label="Firma del apoderado/a" tall />
        </Row>
        <Row roomy={roomy}>
          <Field label="Firma y timbre del responsable del proceso" tall flex={2} />
          <Field label="Estado / folio posterior al ingreso" value={data.folio} tall />
        </Row>

        {roomy && (
          <Text style={{ fontSize: 7.5, color: LABEL, marginTop: 14 }}>
            IMPORTANTE: Esta ficha de contingencia no confirma cupo ni formaliza por sí sola la matrícula; sus datos deben ingresarse y validarse posteriormente en el sistema.
          </Text>
        )}
        <Footer page={3} blank={roomy} />
      </Page>
    </Document>
  );
}
