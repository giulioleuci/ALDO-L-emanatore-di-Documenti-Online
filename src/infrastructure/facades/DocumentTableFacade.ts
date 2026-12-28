import type {
  TablePlaceholder,
  DocTablePlaceholder,
  IDocumentTableFacade
} from '../../application/ports/IDocumentTableFacade';

const TABELLA_PATTERN = /\{\{TABELLA:([^}]+)\}\}/g;
/** The reference may itself contain `{{...}}` placeholders. */
const TABELLA_DOC_PATTERN = /\{\{TABELLA_DOC:((?:\{\{[^{}]*\}\}|[^{}])+)\}\}/g;

/**
 * Real DocumentService-backed facade (10 §9, 08 §3.4). Positional insertion
 * opens a DocumentApp model, which must be flushed before the following Docs-API
 * marker removals and generic template render pass.
 */
export class DocumentTableFacade implements IDocumentTableFacade {
  constructor(private readonly documents: DocumentService) {}

  findTablePlaceholders(fileId: string): TablePlaceholder[] {
    const scan = this.documents.scanDocumentStructure(fileId, ['{{TABELLA:']);
    const out: TablePlaceholder[] = [];
    for (const match of scan.textMatches) {
      TABELLA_PATTERN.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = TABELLA_PATTERN.exec(match.text)) !== null) {
        out.push({ marker: m[0], sheetFileId: m[1]! });
      }
    }
    return out;
  }

  findDocTablePlaceholders(fileId: string): DocTablePlaceholder[] {
    const scan = this.documents.scanDocumentStructure(fileId, ['{{TABELLA_DOC:']);
    const out: DocTablePlaceholder[] = [];
    for (const match of scan.textMatches) {
      for (const m of match.text.matchAll(TABELLA_DOC_PATTERN)) {
        out.push({ marker: m[0], ref: m[1]!.trim() });
      }
    }
    return out;
  }

  copyDocTableToMarker(fileId: string, marker: string, sourceDocId: string, ref: string): void {
    const isIndex = /^\d+$/.test(ref);
    if (isIndex && Number(ref) < 1) {
      throw new Error(`TABELLA_DOC: l'indice parte da 1 (ricevuto "${ref}")`);
    }
    this.documents.copyTableToMarker(
      fileId,
      marker,
      sourceDocId,
      isIndex ? { tableIndex: Number(ref) - 1 } : { label: ref }
    );
  }

  removeText(fileId: string, marker: string): void {
    const result = this.documents.document(fileId).replaceText(marker, '').execute();
    if (!result.success)
      throw new Error(`DocumentTableFacade.removeText(${fileId}): ${String(result.error)}`);
  }

  insertTableAtMarker(
    fileId: string,
    marker: string,
    data: string[][],
    options: { headerRow?: boolean } = {}
  ): void {
    if (data.length === 0) return;
    this.documents.insertTableAtMarker(fileId, marker, data, options);
  }

  flush(fileId: string): void {
    const doc = this.documents.openStandard(fileId) as { saveAndClose?: () => void };
    if (typeof doc?.saveAndClose === 'function') doc.saveAndClose();
  }
}
