import { DOMParser as PMDOMParser, type ResolvedPos, type Slice } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function tableHtml(rows: string[][]): string {
  const cols = Math.max(...rows.map((r) => r.length));
  const body = rows
    .map((row, i) => {
      const tag = i === 0 ? "th" : "td";
      const cells = Array.from({ length: cols }, (_, c) => `<${tag}><p>${escapeHtml((row[c] ?? "").trim())}</p></${tag}>`);
      return `<tr>${cells.join("")}</tr>`;
    })
    .join("");
  return `<table><tbody>${body}</tbody></table>`;
}

/**
 * Cuando lo copiado llega solo como texto (sin la tabla), Word separa las
 * columnas con tabulador y cada fila va en su propia línea. Se reconoce ese
 * patrón (2 o más filas seguidas con tabuladores, aunque haya líneas en blanco
 * entre ellas) y se arma una tabla. Devuelve null si no hay ninguna.
 */
export function textToTableHtml(text: string): string | null {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let hasTable = false;
  let i = 0;

  while (i < lines.length) {
    if (lines[i].includes("\t")) {
      const rows: string[][] = [];
      let j = i;
      while (j < lines.length) {
        if (lines[j].includes("\t")) {
          rows.push(lines[j].split("\t"));
          j++;
        } else if (lines[j].trim() === "") {
          let k = j;
          while (k < lines.length && lines[k].trim() === "") k++;
          if (k < lines.length && lines[k].includes("\t")) j = k;
          else break;
        } else break;
      }
      if (rows.length >= 2) {
        out.push(tableHtml(rows));
        hasTable = true;
        i = j;
        continue;
      }
    }
    if (lines[i].trim() !== "") out.push(`<p>${escapeHtml(lines[i])}</p>`);
    i++;
  }

  return hasTable ? out.join("") : null;
}

/** `clipboardTextParser` de ProseMirror: solo actúa si el texto trae filas con tabuladores; si no, el pegado normal sigue igual. */
export function clipboardTextParser(text: string, $context: ResolvedPos, _plain: boolean, view: EditorView): Slice {
  const schema = view.state.schema;
  const html = schema.nodes.table ? textToTableHtml(text) : null;
  if (!html) return null as unknown as Slice;
  const dom = document.createElement("div");
  dom.innerHTML = html;
  return PMDOMParser.fromSchema(schema).parseSlice(dom, { preserveWhitespace: true, context: $context });
}
