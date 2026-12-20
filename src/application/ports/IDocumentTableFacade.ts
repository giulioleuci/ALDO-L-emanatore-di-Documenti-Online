export interface TablePlaceholder {
  /** The literal `{{TABELLA:<sheetFileId>}}` text, so it can be located and removed. */
  marker: string;
  sheetFileId: string;
}

export interface DocTablePlaceholder {
  /** The literal `{{TABELLA_DOC:<indice|etichetta>}}` text. */
  marker: string;
  /** 1-based table position (digits) or the label of the paragraph introducing the table. */
  ref: string;
}

export interface IDocumentTableFacade {
  /** Scans the doc for `{{TABELLA_DOC:<indice|etichetta>}}` markers (tables copied from another Doc). */
  findDocTablePlaceholders(fileId: string): DocTablePlaceholder[];
  /**
   * Copies a table of `sourceDocId` with its original formatting right after the paragraph holding
   * `marker`: by 1-based position when `ref` is all digits, else by label. Does not remove the marker.
   */
  copyDocTableToMarker(fileId: string, marker: string, sourceDocId: string, ref: string): void;
  /** Scans the doc for `{{TABELLA:<sheetFileId>}}` markers (10 §9). */
  findTablePlaceholders(fileId: string): TablePlaceholder[];
  /** Strips the literal marker text before generic `{{...}}` substitution runs, so it isn't mistaken for a CDU path. */
  removeText(fileId: string, marker: string): void;
  /**
   * Inserts a table immediately after the paragraph containing `marker`, so it lands exactly
   * where the `{{TABELLA:...}}` tag sat rather than at the document's end. Does not remove the
   * marker text itself — call `removeText` afterward.
   */
  insertTableAtMarker(
    fileId: string,
    marker: string,
    data: string[][],
    options?: { headerRow?: boolean }
  ): void;
  /**
   * Saves and closes the DocumentApp model left open by `insertTableAtMarker`
   * (the library never flushes it). Mandatory before any Docs-API write on the
   * same file: otherwise GAS auto-saves the stale model at the end of the
   * execution and silently reverts every batchUpdate edit.
   */
  flush(fileId: string): void;
}
