const PAGE_SIZE = 1000;

/**
 * Lê todas as linhas de uma consulta. O Supabase devolve no máximo 1000 por requisição, sem
 * avisar — somas de "todo o período" ficariam erradas. A consulta precisa ter ordem estável
 * (termine com `.order("id")`).
 */
export async function fetchAll<T>(
  page: (
    from: number,
    to: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = (data as T[]) ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}
