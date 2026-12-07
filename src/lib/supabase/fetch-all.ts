/**
 * Lee TODAS las filas de una consulta. Supabase entrega como máximo un tope de
 * filas por petición (1.000 por defecto) y corta el resto sin avisar: con las
 * notas de un curso completo eso deja certificados con notas faltantes y
 * promedios equivocados.
 *
 * `page` debe aplicar `.order(...)` por una columna única y `.range(from, to)`.
 * Se avanza según lo realmente recibido, así funciona con cualquier tope.
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    // Mejor fallar que entregar un resultado incompleto.
    if (error) throw new Error(`No se pudieron leer los datos: ${error.message}`);
    if (!data || data.length === 0) return rows;
    rows.push(...data);
  }
}
