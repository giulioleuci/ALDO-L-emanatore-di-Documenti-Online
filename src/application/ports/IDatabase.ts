export type Row = Record<string, string | number | boolean | null>;

export interface IReadableTable {
  /** Opt-in physical snapshot for validation; excludes queued writes and retains blank rows. */
  findAll(options?: { preserveEmptyRows?: boolean }): Row[];
  find(predicate: (row: Row) => boolean): Row | null;
  insert(row: Row): void;
  updateRowWhere(match: Row, row: Row): void;
}

/**
 * Persistence port over SheetDBLib's DatabaseService (L2). Transaction
 * semantics mirror the library's: `save()` MUST NOT be called while a
 * transaction is open — mutations are buffered and applied atomically by
 * `commit()` (or reverted by `rollback()`).
 */
export interface IDatabase {
  table(name: string): IReadableTable;
  save(): void;
  beginTransaction(): void;
  commit(): void;
  rollback(): void;
}

/** Exact-match index lookup on one column; null means "no index built" (caller must scan). */
export type IndexedLookup = (column: string, value: unknown) => Row[] | null;
