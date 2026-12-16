// Prisma queries are lazy thenables. Only await one batch at a time.
// Keep tuple ordering and types for the report's heterogeneous result sets.
export async function reportBatch<T extends readonly PromiseLike<unknown>[]>(
  limit: 1 | 3,
  queries: [...T],
): Promise<{ [K in keyof T]: Awaited<T[K]> }> {
  const rows: unknown[] = [];
  for (let i = 0; i < queries.length; i += limit) {
    rows.push(...(await Promise.all(queries.slice(i, i + limit))));
  }
  return rows as { [K in keyof T]: Awaited<T[K]> };
}
