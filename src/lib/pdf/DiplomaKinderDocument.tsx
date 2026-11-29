import { Document, Page, View, Text, Image, Svg, Path } from "@react-pdf/renderer";
import { CREST_RATIO, getCrestDataUri, MONTHS, PAPER_SIZE, type LicenseCommonProps, type LicenseStudent } from "./LicenciaBasicaDocument";
import { fitSignature, SIGNATURE_STANDARD } from "./signature-image";

/**
 * Diploma de Egreso de Educación Parvularia (Kínder), según el diseño entregado
 * por el establecimiento. Las medidas están escritas en las coordenadas de ese
 * diseño (1536 x 1024) y se llevan a la hoja elegida.
 */

const NAVY = "#0f2557";
const GOLD = "#c4981f";

/** Margen de la hoja hasta el marco exterior (las impresoras no llegan al borde). */
const MARGIN = 20;
/** Marco exterior del diseño original: posición y tamaño. */
const FRAME = { x: 12, y: 12, width: 1512, height: 1000 };

const BODY_LINES = [
  { y: 698, text: "por haber culminado con esfuerzo, alegría y entusiasmo el nivel de Transición 2 (Kínder)," },
  { y: 739, text: "demostrando curiosidad, buenos sentimientos y deseos de aprender." },
  { y: 781, text: "Felicitaciones por este gran paso hacia la Educación Básica." },
];

/** La hoja de un niño(a) -- la misma para la impresión individual y la de todo el curso. */
export function DiplomaKinderPage({
  studentName,
  school,
  issueDate,
  paper,
  signatureDataUri,
  stampDataUri,
}: LicenseStudent & LicenseCommonProps) {
  const [width, height] = PAPER_SIZE[paper];
  /** Escala vertical, y escala de letra y adornos (la menor de las dos, para que en carta no se desborde). */
  const sy = (height - MARGIN * 2) / FRAME.height;
  const sx = (width - MARGIN * 2) / FRAME.width;
  const f = Math.min(sx, sy);
  const X = (x: number) => MARGIN + (x - FRAME.x) * sx;
  const Y = (y: number) => MARGIN + (y - FRAME.y) * sy;
  /** Posición horizontal de un elemento centrado: conserva sus proporciones respecto del centro. */
  const C = (x: number) => width / 2 + (x - 768) * f;
  const n = (value: number) => value.toFixed(2);

  const crest = getCrestDataUri();
  const crestHeight = 214 * sy;
  const crestWidth = crestHeight * CREST_RATIO;
  const [issueYear, issueMonth, issueDay] = issueDate.split("-").map(Number);
  // Un nombre largo se achica lo necesario para quedar en una sola línea.
  const nameSize = Math.min(46 * f, (1130 * f) / (studentName.length * 0.62));

  // Tamaño estándar, acotado al espacio libre entre el texto y la línea de firma.
  const signatureRoom = 96 * sy;
  const signatureSize = signatureDataUri
    ? fitSignature(signatureDataUri, SIGNATURE_STANDARD.maxWidth, Math.min(SIGNATURE_STANDARD.maxHeight, signatureRoom))
    : null;
  const stampSize = Math.min(SIGNATURE_STANDARD.stamp, signatureRoom);
  const signatureHeight = Math.max(signatureSize?.height ?? 0, stampDataUri ? stampSize : 0);

  /** Texto de una línea centrado en la altura `y` del diseño. */
  function line(y: number, size: number, text: string, style: object = {}, spacing = 0) {
    const fontSize = size * f;
    return (
      <View style={{ position: "absolute", top: Y(y) - fontSize * 0.6, left: 0, width }}>
        <Text
          hyphenationCallback={(word) => [word]}
          // El espaciado también se agrega tras la última letra: se compensa a la izquierda para que quede centrado.
          style={{ fontSize, textAlign: "center", lineHeight: 1.1, letterSpacing: spacing * f, paddingLeft: spacing * f, ...style }}
        >
          {text}
        </Text>
      </View>
    );
  }

  /** Línea y rótulo de una firma. */
  function signatureLabel(center: number, label: string) {
    return (
      <View style={{ position: "absolute", top: Y(922) - 13 * f, left: center - 200 * f, width: 400 * f }}>
        <Text style={{ fontSize: 22 * f, textAlign: "center", letterSpacing: 4 * f, paddingLeft: 4 * f, fontFamily: "Times-Bold" }}>{label}</Text>
      </View>
    );
  }

  // Marco exterior azul y marco interior dorado (abierto arriba, donde va el escudo).
  const outer = `M ${n(X(FRAME.x))} ${n(Y(FRAME.y))} H ${n(X(FRAME.x + FRAME.width))} V ${n(Y(FRAME.y + FRAME.height))} H ${n(X(FRAME.x))} Z`;
  const [left, right, top, bottom] = [X(33), X(1503), Y(32), Y(990)];
  const inner = `M ${n(width / 2 - crestWidth / 2)} ${n(top)} H ${n(left)} V ${n(bottom)} H ${n(right)} V ${n(top)} H ${n(width / 2 + crestWidth / 2)}`;

  // Esquineros dorados.
  const corners: string[] = [];
  const diamonds: string[] = [];
  for (const [x, y, dx, dy] of [
    [left, top, 1, 1],
    [right, top, -1, 1],
    [left, bottom, 1, -1],
    [right, bottom, -1, -1],
  ]) {
    const px = (u: number) => n(x + dx * u * f);
    const py = (v: number) => n(y + dy * v * f);
    corners.push(`M ${px(17)} ${py(118)} V ${py(17)} H ${px(118)}`);
    corners.push(`M ${px(32)} ${py(96)} V ${py(32)} H ${px(96)}`);
    diamonds.push(`M ${px(7)} ${py(7)} L ${px(26)} ${py(12)} L ${px(30)} ${py(30)} L ${px(12)} ${py(26)} Z`);
  }

  const rule = (y: number, from: number, to: number) => `M ${n(C(from))} ${n(Y(y))} H ${n(C(to))}`;
  const thinRules = [rule(260, 458, 582), rule(260, 956, 1080), rule(956, 554, 626), rule(956, 910, 982)].join(" ");
  const divider = [rule(466, 590, 742), rule(466, 794, 946)].join(" ");
  const diamond = `M ${n(C(768))} ${n(Y(466) - 15 * f)} L ${n(C(783))} ${n(Y(466))} L ${n(C(768))} ${n(Y(466) + 15 * f)} L ${n(C(753))} ${n(Y(466))} Z`;
  const nameRule = rule(664, 188, 1350);
  const signatureRules = [rule(900, 137, 477), rule(900, 1060, 1400)].join(" ");

  return (
    <Page size={PAPER_SIZE[paper]} style={{ fontFamily: "Times-Roman", color: NAVY }}>
      {/* Un punto menos de alto que la hoja: si el dibujo la iguala, react-pdf lo manda a una hoja aparte. */}
      <Svg width={width} height={height - 1} viewBox={`0 0 ${width} ${height - 1}`} style={{ position: "absolute", top: 0, left: 0 }}>
        <Path d={outer} stroke={NAVY} strokeWidth={6 * f} fill="none" />
        <Path d={inner} stroke={GOLD} strokeWidth={2.2 * f} fill="none" />
        <Path d={corners.join(" ")} stroke={GOLD} strokeWidth={2.6 * f} fill="none" />
        <Path d={diamonds.join(" ")} fill={GOLD} />
        <Path d={thinRules} stroke={GOLD} strokeWidth={2 * f} fill="none" />
        <Path d={divider} stroke={GOLD} strokeWidth={3.4 * f} fill="none" />
        <Path d={diamond} fill={GOLD} />
        <Path d={nameRule} stroke={GOLD} strokeWidth={3.4 * f} fill="none" />
        <Path d={signatureRules} stroke={NAVY} strokeWidth={1.4 * f} fill="none" />
      </Svg>

      {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
      {crest && <Image src={crest} style={{ position: "absolute", top: Y(24), left: (width - crestWidth) / 2, width: crestWidth, height: crestHeight }} />}

      {line(261, 28, "REPÚBLICA DE CHILE", { fontFamily: "Times-Bold" })}
      {line(308, 49, school.name, { fontFamily: "Times-Bold" })}
      {line(399, 112, "DIPLOMA", { fontFamily: "Times-Bold" }, 38)}
      {line(505, 43, "de Egreso de Educación Parvularia · Kínder", { fontFamily: "Times-Italic" })}
      {line(576, 28, "SE OTORGA EL PRESENTE DIPLOMA A", {}, 5)}

      <View style={{ position: "absolute", top: Y(658) - nameSize * 1.15, left: 0, width }}>
        <Text hyphenationCallback={(word) => [word]} style={{ fontSize: nameSize, fontFamily: "Times-BoldItalic", textAlign: "center", lineHeight: 1.1 }}>
          {studentName}
        </Text>
      </View>

      {BODY_LINES.map((l) => (
        <View key={l.y}>{line(l.y, 31, l.text)}</View>
      ))}

      {/* Firma y timbre juntos, centrados sobre la línea de Dirección. */}
      {signatureDataUri && signatureSize && (
        <View
          style={{
            position: "absolute",
            top: Y(898) - signatureHeight,
            left: C(1230) - 170 * f,
            width: 340 * f,
            height: signatureHeight,
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "flex-end",
            columnGap: SIGNATURE_STANDARD.gap,
          }}
        >
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
          <Image src={signatureDataUri} style={{ ...signatureSize, objectFit: "contain" }} />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
          {stampDataUri && <Image src={stampDataUri} style={{ width: stampSize, height: stampSize, objectFit: "contain" }} />}
        </View>
      )}

      {signatureLabel(C(307), "EDUCADORA")}
      {signatureLabel(C(1230), "DIRECCIÓN")}
      {line(893, 28, `${school.commune}, ${issueDay} de ${MONTHS[issueMonth - 1]} de ${issueYear}`, { fontFamily: "Times-Italic" })}
      {line(955, 23, "Diploma conmemorativo", { fontFamily: "Times-Italic" })}
    </Page>
  );
}

export function DiplomaKinderDocument({ students, ...common }: LicenseCommonProps & { students: LicenseStudent[] }) {
  return (
    <Document title={`Diploma de Egreso Kínder ${common.year}`}>
      {students.map((s, i) => (
        <DiplomaKinderPage key={`${s.studentRun}-${i}`} {...s} {...common} />
      ))}
    </Document>
  );
}
