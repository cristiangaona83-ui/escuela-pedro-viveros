import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import { getLogoDataUri } from "./DocumentHeader";
import { SITE } from "@/config/site";
import type { AgendaContact, AgendaCourse } from "@/lib/contact-agenda";

const GREEN = "#1f4d3a";
const GOLD = "#c9a227";
const SOFT = "#eef5f1";
const INK = "#1c2624";
const MUTED = "#5c6b66";

const s = StyleSheet.create({
  cover: { padding: 36, fontFamily: "Helvetica", color: INK },
  frame: { flex: 1, borderWidth: 2, borderColor: GREEN, borderRadius: 10, padding: 6 },
  inner: { flex: 1, borderWidth: 0.75, borderColor: GOLD, borderRadius: 7, alignItems: "center", paddingVertical: 22, paddingHorizontal: 30 },
  page: { paddingTop: 30, paddingBottom: 40, paddingHorizontal: 30, fontFamily: "Helvetica", color: INK },
  band: { flexDirection: "row", alignItems: "center", backgroundColor: GREEN, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  goldLine: { height: 2.5, backgroundColor: GOLD, marginTop: 3, marginBottom: 8, borderRadius: 2 },
  head: { flexDirection: "row", backgroundColor: SOFT, borderBottomWidth: 1.2, borderBottomColor: GREEN, paddingVertical: 5 },
  headText: { fontSize: 8, fontFamily: "Helvetica-Bold", color: GREEN, letterSpacing: 0.6 },
  row: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: "#cfe0d7", paddingVertical: 6 },
  num: { width: 28, paddingLeft: 8 },
  student: { flex: 1.45, paddingRight: 8 },
  contact: { flex: 1.3, paddingRight: 8, paddingLeft: 8, borderLeftWidth: 0.6, borderLeftColor: "#cfe0d7" },
  footer: { position: "absolute", bottom: 18, left: 30, right: 30, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: MUTED },
});

function Contact({ contact }: { contact: AgendaContact | null }) {
  return (
    <View style={s.contact}>
      {contact ? (
        <>
          <Text style={{ fontSize: 9.5 }}>
            {contact.name}
            {contact.relationship ? <Text style={{ color: MUTED, fontSize: 8 }}>{`  (${contact.relationship})`}</Text> : null}
          </Text>
          <Text style={{ fontSize: 11.5, fontFamily: "Helvetica-Bold", color: contact.phone ? GREEN : MUTED, marginTop: 2 }}>
            {contact.phone || "Sin teléfono"}
            {contact.phoneAlt ? <Text style={{ fontSize: 10, fontFamily: "Helvetica" }}>{`  ·  ${contact.phoneAlt}`}</Text> : null}
          </Text>
        </>
      ) : (
        <Text style={{ fontSize: 9, color: "#9aa6a1" }}>Sin registrar</Text>
      )}
    </View>
  );
}

function Footer({ issued }: { issued: string }) {
  return (
    <View style={s.footer} fixed>
      <Text>Uso interno y reservado: contiene datos personales de las familias. · Emitida el {issued}</Text>
      <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
    </View>
  );
}

function Crest({ size }: { size: number }) {
  const crest = getLogoDataUri();
  // eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML
  return crest ? <Image src={crest} style={{ width: size, height: size }} /> : null;
}

const countLabel = (n: number) => (n === 0 ? "Sin matriculados" : `${n} ${n === 1 ? "estudiante" : "estudiantes"}`);

/**
 * Agenda telefónica de apoderados (titular y suplente) ordenada por curso, para
 * imprimir: portada con la insignia e índice, y cada curso en su propia hoja.
 * `cover: false` imprime solo las hojas de curso (al pedir un curso suelto).
 */
export function ContactAgendaDocument({ courses, year, issued, cover = true }: { courses: AgendaCourse[]; year: string; issued: string; cover?: boolean }) {
  const withStudents = courses.filter((c) => c.students.length > 0);
  const total = courses.reduce((sum, c) => sum + c.students.length, 0);
  // El índice va en dos columnas para que la portada quepa en una hoja.
  const half = Math.ceil(courses.length / 2);
  const columns = [courses.slice(0, half), courses.slice(half)];
  return (
    <Document title={`Agenda de contactos ${year}`}>
      {(cover || withStudents.length === 0) && (
        <Page size="LETTER" orientation="landscape" style={s.cover}>
          <View style={s.frame}>
            <View style={s.inner}>
              <Crest size={104} />
              <Text style={{ fontSize: 17, fontFamily: "Times-Bold", color: GREEN, marginTop: 8 }}>{SITE.name.toUpperCase()}</Text>
              <Text style={{ fontSize: 9, fontFamily: "Times-Roman", color: MUTED, marginTop: 3 }}>RBD {SITE.rbd} · San Antonio · Inspectoría General</Text>
              <Text style={{ fontSize: 30, fontFamily: "Times-Bold", color: INK, letterSpacing: 2, marginTop: 16 }}>AGENDA DE CONTACTOS</Text>
              <View style={{ width: 170, height: 3, backgroundColor: GOLD, borderRadius: 2, marginTop: 8 }} />
              <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold", color: GREEN, letterSpacing: 3, marginTop: 9 }}>MATRÍCULA {year}</Text>
              <Text style={{ fontSize: 10, color: MUTED, marginTop: 5 }}>Apoderados titulares y suplentes, ordenados por curso</Text>
              <View style={{ flexDirection: "row", gap: 28, marginTop: 18, width: "100%", justifyContent: "center" }}>
                {columns.map((column, i) => (
                  <View key={i} style={{ width: 250 }}>
                    {column.map((c) => (
                      <View key={c.id} style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 0.6, borderBottomColor: "#cfe0d7", paddingVertical: 3 }}>
                        <Text style={{ fontSize: 9.5, fontFamily: "Helvetica-Bold" }}>{c.label}</Text>
                        <Text style={{ fontSize: 9, color: c.students.length ? GREEN : "#9aa6a1" }}>{countLabel(c.students.length)}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold", color: GREEN, marginTop: 10 }}>Total: {countLabel(total)}</Text>
              <Text style={{ fontSize: 7.5, color: MUTED, marginTop: "auto" }}>Uso interno y reservado: contiene datos personales de las familias. · Emitida el {issued}</Text>
            </View>
          </View>
        </Page>
      )}

      {withStudents.map((course) => (
        <Page key={course.id} size="LETTER" orientation="landscape" style={s.page}>
          <View fixed>
            <View style={s.band}>
              <View style={{ backgroundColor: "#ffffff", borderRadius: 6, padding: 2 }}>
                <Crest size={34} />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ fontSize: 12, fontFamily: "Times-Bold", color: "#ffffff" }}>Agenda de contactos {year}</Text>
                <Text style={{ fontSize: 8, color: "#d5e6de", marginTop: 2 }}>{SITE.name}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 17, fontFamily: "Helvetica-Bold", color: "#ffffff" }}>{course.label}</Text>
                <Text style={{ fontSize: 8, color: "#f2df9d", marginTop: 2 }}>{countLabel(course.students.length)}</Text>
              </View>
            </View>
            <View style={s.goldLine} />
            <View style={s.head}>
              <Text style={[s.num, s.headText]}>N°</Text>
              <Text style={[s.student, s.headText]}>ESTUDIANTE</Text>
              <Text style={[s.contact, s.headText]}>APODERADO/A TITULAR</Text>
              <Text style={[s.contact, s.headText]}>APODERADO/A SUPLENTE</Text>
            </View>
          </View>
          {course.students.map((student, i) => (
            <View key={student.studentId} style={[s.row, i % 2 === 1 ? { backgroundColor: "#f7faf8" } : {}]} wrap={false}>
              <Text style={[s.num, { fontSize: 9, color: MUTED }]}>{i + 1}</Text>
              <View style={s.student}>
                <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold" }}>{student.name}</Text>
                <Text style={{ fontSize: 8.5, color: MUTED, marginTop: 2 }}>RUT {student.run || "sin registrar"}</Text>
                <Text style={{ fontSize: 8.5, marginTop: 2 }}>{student.address || "Dirección sin registrar"}</Text>
              </View>
              <Contact contact={student.guardian} />
              <Contact contact={student.substitute} />
            </View>
          ))}
          <Footer issued={issued} />
        </Page>
      ))}
    </Document>
  );
}
