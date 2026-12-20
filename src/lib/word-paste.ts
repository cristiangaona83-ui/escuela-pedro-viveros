import { ALLOWED_FONT_SIZES, isBulletinImageUrl } from "@/lib/bulletin-content";
import { toHexColor } from "@/lib/css-color";

/** Tamaño normal del informativo: el texto que ya tiene este tamaño no necesita marca. */
const DEFAULT_SIZE_PX = 14;
const LIST_STYLE = /mso-list:\s*l\d+\s+level(\d+)/i;
const ALIGNMENTS = ["left", "center", "right", "justify"];

/** "11pt" o "16px" → el tamaño permitido más cercano, o null si es el tamaño normal. */
function snapFontSize(css: string): number | null {
  const m = /^([\d.]+)(pt|px)$/.exec(css.trim().toLowerCase());
  if (!m) return null;
  const px = m[2] === "pt" ? parseFloat(m[1]) * (96 / 72) : parseFloat(m[1]);
  if (!px) return null;
  const nearest = ALLOWED_FONT_SIZES.reduce((best, size) => (Math.abs(size - px) < Math.abs(best - px) ? size : best));
  return nearest === DEFAULT_SIZE_PX ? null : nearest;
}

const isListParagraph = (node: Node | null): node is HTMLElement =>
  Boolean(node && node.nodeType === 1 && (node as HTMLElement).tagName === "P" && LIST_STYLE.test((node as HTMLElement).getAttribute("style") ?? ""));

/** Los párrafos con "mso-list" de Word pasan a listas reales (con viñetas, números y niveles). */
function convertLists(body: HTMLElement, doc: Document) {
  const containers = new Set<Element>();
  body.querySelectorAll("p").forEach((p) => {
    if (isListParagraph(p) && p.parentElement) containers.add(p.parentElement);
  });

  for (const container of containers) {
    let child: ChildNode | null = container.firstChild;
    while (child) {
      if (!isListParagraph(child)) {
        child = child.nextSibling;
        continue;
      }
      // Párrafos de lista seguidos (se ignoran espacios y comentarios entre ellos).
      const group: HTMLElement[] = [];
      let node: ChildNode | null = child;
      while (node) {
        if (isListParagraph(node)) {
          group.push(node);
          node = node.nextSibling;
        } else if (node.nodeType === 8 || (node.nodeType === 3 && !node.textContent?.trim())) {
          node = node.nextSibling;
        } else break;
      }

      type Frame = { level: number; list: HTMLElement; item: HTMLElement | null };
      const stack: Frame[] = [];
      const roots: HTMLElement[] = [];
      for (const p of group) {
        const level = Number(LIST_STYLE.exec(p.getAttribute("style") ?? "")?.[1] ?? 1);
        const marker = [...p.querySelectorAll("span")].find((s) => /mso-list:\s*ignore/i.test(s.getAttribute("style") ?? ""));
        const markerText = marker?.textContent?.trim() ?? "";
        marker?.remove();
        const ordered = /^(\d+|[a-z]|[ivxlcdm]+)[.)]$/i.test(markerText);

        while (stack.length && stack[stack.length - 1].level > level) stack.pop();
        let frame = stack[stack.length - 1];
        if (!frame || frame.level < level) {
          const list = doc.createElement(ordered ? "ol" : "ul");
          if (ordered && !frame && /^\d+/.test(markerText)) list.setAttribute("start", String(parseInt(markerText, 10)));
          if (frame?.item) frame.item.appendChild(list);
          else roots.push(list);
          frame = { level, list, item: null };
          stack.push(frame);
        }
        const item = doc.createElement("li");
        const paragraph = doc.createElement("p");
        while (p.firstChild) paragraph.appendChild(p.firstChild);
        item.appendChild(paragraph);
        frame.list.appendChild(item);
        frame.item = item;
      }

      const reference = group[0];
      roots.forEach((root) => container.insertBefore(root, reference));
      const after: ChildNode | null = group[group.length - 1].nextSibling;
      group.forEach((p) => p.remove());
      child = after;
    }
  }
}

/** Deja en el estilo de cada elemento solo lo que el informativo sabe mostrar, con los colores en #hex y los tamaños permitidos. */
function cleanStyles(body: HTMLElement, doc: Document) {
  body.querySelectorAll<HTMLElement>("*").forEach((el) => {
    const tag = el.tagName;
    const css: string[] = [];
    const inHeading = Boolean(el.closest("h1,h2,h3"));
    const color = toHexColor(el.style.color);
    // El negro es el "automático" de Word: el texto normal del informativo ya tiene su propio color.
    if (color && color !== "#000000") css.push(`color:${color}`);
    if (!inHeading) {
      const size = snapFontSize(el.style.fontSize);
      if (size) css.push(`font-size:${size}px`);
    }
    const align = (el.style.textAlign || el.getAttribute("align") || "").toLowerCase();
    if (ALIGNMENTS.includes(align) && align !== "left" && (tag === "P" || /^H[1-3]$/.test(tag))) css.push(`text-align:${align}`);
    if (el.style.fontWeight === "bold" || Number(el.style.fontWeight) >= 600) css.push("font-weight:bold");
    if (el.style.fontStyle === "italic") css.push("font-style:italic");
    const decoration = el.style.textDecorationLine || el.style.textDecoration;
    if (decoration.includes("underline")) css.push("text-decoration:underline");
    else if (decoration.includes("line-through")) css.push("text-decoration:line-through");

    let background = toHexColor(el.style.backgroundColor) ?? toHexColor(el.getAttribute("bgcolor"));
    if (background === "#ffffff") background = null;
    if (background && (tag === "TD" || tag === "TH")) css.push(`background-color:${background}`);

    el.removeAttribute("style");
    if (css.length) el.setAttribute("style", css.join(";"));

    // Resaltado de texto: Word lo escribe como fondo del texto; el editor lo guarda como marca "resaltado".
    if (background && (tag === "SPAN" || tag === "FONT")) {
      const mark = doc.createElement("mark");
      mark.setAttribute("data-color", background);
      while (el.firstChild) mark.appendChild(el.firstChild);
      el.appendChild(mark);
    }
  });
}

const NATIVE_BOLD = /^(B|STRONG|TH|H[1-6])$/;
const NATIVE_ITALIC = /^(I|EM|CITE|ADDRESS)$/;
const NATIVE_UNDERLINE = /^(U|INS|A)$/;
const NATIVE_STRIKE = /^(S|STRIKE|DEL)$/;
const NATIVE_SIZE = /^(H[1-6]|SUB|SUP|SMALL|BIG)$/;
const TRANSPARENT = /^(rgba\(0, 0, 0, 0\)|transparent)$/;

/**
 * Word no escribe el formato en cada texto: lo deja en una hoja de estilos con
 * clases (estilos de párrafo, de tabla, encabezados...). Para no perderlo, el
 * HTML se carga en un marco oculto, el navegador calcula el estilo real de cada
 * elemento y se anota en el propio elemento lo que se ve distinto de su
 * contenedor (negrita, cursiva, subrayado, color, tamaño, fondo y alineación).
 */
function resolveCssStyles(doc: Document): { body: HTMLElement; doc: Document; dispose: () => void } | null {
  let iframe: HTMLIFrameElement | null = null;
  try {
    iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-same-origin");
    iframe.setAttribute("aria-hidden", "true");
    iframe.tabIndex = -1;
    iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:900px;height:900px;border:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(iframe);
    const idoc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!idoc || !win) throw new Error("sin marco");
    idoc.open();
    idoc.write("<!doctype html>" + doc.documentElement.outerHTML);
    idoc.close();
    const body = idoc.body;

    body.querySelectorAll<HTMLElement>("*").forEach((el) => {
      const tag = el.tagName;
      if (tag === "STYLE") return;
      const cs = win.getComputedStyle(el);
      const ps = win.getComputedStyle(el.parentElement ?? body);

      if (Number(cs.fontWeight) >= 600 && Number(ps.fontWeight) < 600 && !NATIVE_BOLD.test(tag)) el.style.fontWeight = "bold";
      if (cs.fontStyle === "italic" && ps.fontStyle !== "italic" && !NATIVE_ITALIC.test(tag)) el.style.fontStyle = "italic";
      const deco = cs.textDecorationLine;
      if (deco.includes("underline") && !NATIVE_UNDERLINE.test(tag)) el.style.textDecorationLine = "underline";
      else if (deco.includes("line-through") && !NATIVE_STRIKE.test(tag)) el.style.textDecorationLine = "line-through";
      if (tag !== "A" && cs.color !== ps.color) el.style.color = cs.color;
      if (!NATIVE_SIZE.test(tag) && cs.fontSize !== ps.fontSize) el.style.fontSize = cs.fontSize;
      if ((tag === "P" || /^H[1-3]$/.test(tag)) && ["center", "right", "justify"].includes(cs.textAlign) && cs.textAlign !== ps.textAlign) {
        el.style.textAlign = cs.textAlign;
      }

      if (tag === "TD" || tag === "TH") {
        // El sombreado puede estar en la celda, en la fila o en toda la tabla.
        let holder: Element | null = el;
        while (holder && holder !== body) {
          const bg = win.getComputedStyle(holder).backgroundColor;
          if (!TRANSPARENT.test(bg)) {
            el.style.backgroundColor = bg;
            break;
          }
          holder = holder.parentElement;
        }
      } else if (!TRANSPARENT.test(cs.backgroundColor) && cs.backgroundColor !== ps.backgroundColor && (tag === "SPAN" || tag === "FONT")) {
        el.style.backgroundColor = cs.backgroundColor;
      }
    });

    const owner = iframe;
    return { body, doc: idoc, dispose: () => owner.remove() };
  } catch {
    iframe?.remove();
    return null;
  }
}

/**
 * Ordena el HTML que Word (o Excel) deja en el portapapeles para que llegue al
 * informativo tal cual: tablas con sus colores, listas reales, negritas, colores y
 * tamaños de letra permitidos. El contenido copiado dentro del propio editor
 * no se toca. Solo corre en el navegador.
 */
export function cleanPastedHtml(html: string): string {
  if (typeof DOMParser === "undefined" || html.includes("data-pm-slice")) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;

  doc.querySelectorAll("script, meta, link, title").forEach((el) => el.remove());
  // Etiquetas propias de Word (o:p, v:shape...): llevan solo espacios o dibujos.
  body.querySelectorAll("*").forEach((el) => {
    if (el.tagName.includes(":")) el.remove();
  });
  // Solo quedan imágenes propias del informativo; las rutas del computador no existen para la web.
  body.querySelectorAll("img").forEach((img) => {
    if (!isBulletinImageUrl(img.getAttribute("src"))) img.remove();
  });

  convertLists(body, doc);

  // Si traía hoja de estilos, se calcula el formato real; si no, el que cada texto trae escrito basta.
  const resolved = doc.querySelector("style") ? resolveCssStyles(doc) : null;
  const target = resolved?.body ?? body;
  target.querySelectorAll("style").forEach((el) => el.remove());
  cleanStyles(target, resolved?.doc ?? doc);
  const out = target.innerHTML;
  resolved?.dispose();
  return out;
}
