import type { GeneratorStrategy } from './GeneratorStrategy';
import type { Cdu, ClasseFocusVM, ColonnaMateriaVM } from '../context-engine/Cdu';
import type { ConfigurazioneDocumento } from '../../domain/entities/ConfigurazioneDocumento';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { ITemplateEngine } from '../ports/ITemplateEngine';
import type { TeachingSlotKind } from '../../domain/repositories/IClasseRepository';
import { MateriaId } from '../../domain/value-objects/MateriaId';
import { ConfigurationError } from '../../domain/errors/DomainError';
import { getCduMateriaAssignmentIdentity } from '../context-engine/CduInternalMetadata';
import { MATERIA_SOSTEGNO } from '../../domain/schema';

/** 0-based column index -> A1 letters ("A", "Z", "AA", ...). Still needed by the
 * `_E_PERMESSI` subclass to turn a `SheetColumnLayout.column` (1-based) into an
 * A1 column letter for `protectRanges` requests. */
export function columnIndexToLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

interface SheetMaterieParams {
  sheetName?: string | undefined;
  /** `PARAMETRI.escludiSostegno`: default `true` (absent or anything but `false`). */
  escludiSostegno: boolean;
  colonneScelte: Record<string, string[]>;
}

/** One resolved subject column: `sigla` identifies the DB row, `header` is the
 * already-resolved display text (`{{value}}`-side of the `dynamic_columns`
 * contract — see class doc comment). */
export interface MateriaColumn {
  sigla: string;
  specificita?: string;
  header: string;
  /** Partner class that owns this column when the subject is articulated. */
  classeId?: string;
  kind?: TeachingSlotKind;
  isSpecial?: boolean;
  roles?: string[];
}

/**
 * The `materieColonne` groups object placed onto the rendering context (see
 * class doc comment for the full `dynamic_columns` placeholder convention).
 * Every group is always an array so templates can safely reference all three
 * dynamic-column sources. Labels remain optional when the corresponding
 * partner has no subject-specific columns.
 */
export interface MaterieGroups {
  group1: MateriaColumn[];
  group2: MateriaColumn[];
  group2Label?: string;
  group3: MateriaColumn[];
  group3Label?: string;
}

const sourceColumns = new WeakMap<object, MateriaColumn>();

/** The column a rendered `SheetColumnLayout.item` was printed from; undefined when it is not a subject. */
export function sourceColumnOf(item: unknown): MateriaColumn | undefined {
  return typeof item === 'object' && item !== null ? sourceColumns.get(item) : undefined;
}

/**
 * Printable copy for `classe.sheet` (02 §4.1): drops the ACL-only
 * `classeId`/`specificita`/`kind` fields of `MateriaColumn` — a narrower TS type
 * alone would not strip them at runtime/`JSON.stringify`.
 */
function toPrintableColumn(column: MateriaColumn): ColonnaMateriaVM {
  const printable = {
    // MATERIE.ID: templates print it and the CARENZE import maps headers on it.
    sigla:
      column.specificita === undefined ? column.sigla : `${column.sigla}.${column.specificita}`,
    header: column.header,
    isSpeciale: column.isSpecial === true,
    ruoli: column.roles ?? []
  };
  sourceColumns.set(printable, column);
  return printable;
}

export function toPrintableGroups(groups: MaterieGroups) {
  const rows = [
    { label: '', colonne: groups.group1 },
    { label: groups.group2Label ?? '', colonne: groups.group2 },
    { label: groups.group3Label ?? '', colonne: groups.group3 }
  ];
  return {
    gruppi: rows.map(({ label, colonne }, index) => ({
      indice: index + 1,
      label,
      colonne: colonne.map(toPrintableColumn),
      hasColonne: colonne.length > 0,
      numero: colonne.length
    }))
  };
}

export type MateriaColumnInput = Omit<MateriaColumn, 'header'>;

/** `INF.itp`-style catalog id -> column input (`LAB.GRUPPO_A` is sigla LAB + specifica GRUPPO_A). */
export function parseMateriaColumnId(id: string, classeId?: string): MateriaColumnInput {
  const separator = id.indexOf('.');
  return {
    sigla: separator === -1 ? id : id.slice(0, separator),
    ...(separator === -1 ? {} : { specificita: id.slice(separator + 1), kind: 'SPECIFICA' }),
    ...(classeId === undefined ? {} : { classeId })
  };
}

function readColonneScelte(
  config: ConfigurazioneDocumento,
  raw: unknown
): Record<string, string[]> {
  if (raw === undefined || raw === null) return {};
  const valid =
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    Object.values(raw).every(
      (ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string')
    );
  if (!valid) {
    throw new ConfigurationError(
      `CONF_DOC ${config.id ?? '?'}: PARAMETRI.colonneScelte deve associare a ogni nome una lista di MATERIE.ID`
    );
  }
  return raw as Record<string, string[]>;
}

function readParams(config: ConfigurazioneDocumento): SheetMaterieParams {
  const p = config.getParametri();
  return {
    sheetName: typeof p['sheetName'] === 'string' ? p['sheetName'] : undefined,
    escludiSostegno: p['escludiSostegno'] !== false,
    colonneScelte: readColonneScelte(config, p['colonneScelte'])
  };
}

/**
 * SHEET_CON_MATERIE generator (10 §9): after the Sheet template is cloned,
 * expands one column per class subject via WorkspaceTemplateEngine's
 * `{{dynamic_columns[...]}}` directive — the Drive template itself, not
 * `CONF_DOC.PARAMETRI`, determines where the columns start (10 §9, revised).
 *
 * `CONF_DOC.PARAMETRI` carries `sheetName` (default: process every sheet in
 * the file, letting the placeholder's own sheet determine the target) and
 * `colonneScelte`, named subject lists exposed next to `materieColonne`.
 *
 * Placeholder contract (`materieColonne`, placed on the rendering context by
 * `renderColumns` below): the Drive template author writes one
 * `{{dynamic_columns[...]}}` placeholder using this numbered-suffix group
 * syntax (`WorkspaceTemplateEngine/src/processors/SheetProcessor.js`,
 * `_bucketDynamicColumnGroups`/`_prepareDynamicColumnRequests`):
 *
 *   {{dynamic_columns[
 *     source=materieColonne.group1,value=header,
 *     source2=materieColonne.group2,value2=header,label2=materieColonne.group2Label,
 *     source3=materieColonne.group3,value3=header,label3=materieColonne.group3Label
 *   ]}}
 *
 * Group 1 = shared subjects (articulated classes: `articolazione.materieCondivise`;
 * non-articulated: every subject across the CDC, deduped+sorted). Group 2/3 =
 * each partner's subject-specific columns (`materieSeparatePrimoGruppo` /
 * `materieSeparateSecondoGruppo`), each preceded by a label column carrying
 * the partner's class id (`articolazione.partners[i]`), omitted when that
 * partner has no subject-specific columns. Every subject item's display text
 * is resolved BEFORE being placed on the context (`columnsFor`,
 * `MateriaRepository.findByIdCached(...).sintesi`, falling back to the sigla
 * itself) so the template's `value=header` expression is a plain field read,
 * not a repository lookup.
 *
 * `processSheet` performs both the column expansion AND generic `{{...}}`
 * cell substitution in the same scan/batch (`SheetProcessor.js#process`), so
 * a single call is enough — there is no separate substitution step.
 */
export class SheetMaterieGeneratorStrategy implements GeneratorStrategy {
  constructor(
    protected readonly sheets: SpreadsheetService,
    protected readonly materie: IMateriaRepository,
    protected readonly templates: ITemplateEngine
  ) {}

  render(fileId: string, cdu: Cdu, config: ConfigurazioneDocumento): void {
    this.renderColumns(fileId, cdu, config);
  }

  /**
   * Resolves the target CDU class, builds the `materieColonne` groups object,
   * and renders the sheet in one `processSheet` call. Each resolved
   * `SheetColumnLayout` carries its own printed `item` (ref REPORT_GLF.md B5),
   * which `sourceColumnOf` maps back to its `MateriaColumn`.
   */
  protected renderColumns(
    fileId: string,
    cdu: Cdu,
    config: ConfigurazioneDocumento
  ): SheetGroupLayout[] {
    const classe = cdu.focus.classe;
    if (classe === undefined) {
      throw new ConfigurationError(
        `CONF_DOC ${config.id ?? '?'}: SHEET_CON_MATERIE richiede focus.classe nel CDU`
      );
    }
    const params = readParams(config);
    if (
      params.sheetName !== undefined &&
      !this.sheets.getSheetInfo(fileId).some((s) => s.name === params.sheetName)
    ) {
      throw new ConfigurationError(
        `CONF_DOC ${config.id ?? '?'}: foglio "${params.sheetName}" non trovato in ${fileId}`
      );
    }
    const groups = this.buildGroups(classe, params.escludiSostegno);
    classe.sheet = {
      materieConPermessi: classe.sheet?.materieConPermessi ?? {
        elenco: [],
        hasElenco: false,
        numero: 0
      },
      materieColonne: toPrintableGroups(groups),
      colonneScelte: this.resolveColonneScelte(config, params.colonneScelte)
    };
    return this.templates.processSheet(
      fileId,
      cdu as unknown as Record<string, unknown>,
      params.sheetName
    );
  }

  /** Unlike `materieColonne`, a listed subject is always kept: template formulas rely on its position. */
  private resolveColonneScelte(
    config: ConfigurazioneDocumento,
    liste: Record<string, string[]>
  ): Record<string, ColonnaMateriaVM[]> {
    return Object.fromEntries(
      Object.entries(liste).map(([nome, ids]) => [
        nome,
        ids.map((id, index) => {
          const column = parseMateriaColumnId(id);
          if (ids.indexOf(id) !== index || this.findMateria(column) === null) {
            throw new ConfigurationError(
              `CONF_DOC ${config.id ?? '?'}: PARAMETRI.colonneScelte.${nome}: materia "${id}" sconosciuta o duplicata`
            );
          }
          return toPrintableColumn(this.withHeader(column));
        })
      ])
    );
  }

  /** Ordered groups for the class's subjects (articulated: shared -> per-partner; non-articulated: one dedup+sorted group). */
  protected buildGroups(classe: ClasseFocusVM, escludiSostegno: boolean): MaterieGroups {
    // Only the parent has two groups; a partner uses its own (already scoped) council below.
    if (classe.articolazione !== undefined && classe.articolazione.sottoClassi.length > 0) {
      const a = classe.articolazione;
      const partners = a.sottoClassi.map((partner) => partner.nome);
      const group1 = this.resolveMateriaColumns(
        a.materieComuni.map((m) => this.columnForId(m.sigla)),
        escludiSostegno
      );
      const group2 = this.resolveMateriaColumns(
        a.materieSeparatePrimo.map((m) => this.columnForId(m.sigla, partners[0])),
        escludiSostegno
      );
      const group3 = this.resolveMateriaColumns(
        a.materieSeparateSecondo.map((m) => this.columnForId(m.sigla, partners[1])),
        escludiSostegno
      );
      return {
        group1,
        group2,
        group3,
        ...(group2.length > 0 ? { group2Label: partners[0] ?? 'Gruppo 1' } : {}),
        ...(group3.length > 0 ? { group3Label: partners[1] ?? 'Gruppo 2' } : {})
      };
    }
    const columns = new Map<string, MateriaColumnInput>();
    for (const d of classe.consiglio?.elenco ?? []) {
      for (const m of d.materie) {
        const identity = getCduMateriaAssignmentIdentity(m);
        const column: MateriaColumnInput = {
          // SubjectVM now exposes a specifica catalog row through its composite
          // ID (e.g. LAB.GRUPPO_A); `specificita` is its display label, not the
          // technical CLASSI-column token. Split the catalog ID back into the
          // base MateriaId and token before querying findSpecifiche().
          ...this.columnForId(m.sigla),
          ...(identity?.kind === 'SPECIFICA' ? { kind: identity.kind } : {})
        };
        columns.set(`${column.sigla}.${column.specificita ?? ''}`, column);
      }
    }
    return {
      group1: this.resolveMateriaColumns(
        [...columns.values()].sort((a, b) => this.catalogId(a).localeCompare(this.catalogId(b))),
        escludiSostegno
      ),
      group2: [],
      group3: []
    };
  }

  private columnForId(id: string, classeId?: string): MateriaColumnInput {
    return parseMateriaColumnId(id, classeId);
  }

  private catalogId(column: Pick<MateriaColumnInput, 'sigla' | 'specificita'>): string {
    return column.specificita === undefined
      ? column.sigla
      : `${column.sigla}.${column.specificita}`;
  }

  /** Resolves each column's display text from MATERIE.SINTESI before template rendering. */
  private resolveMateriaColumns(
    columns: MateriaColumnInput[],
    escludiSostegno: boolean
  ): MateriaColumn[] {
    return columns
      .filter((column) => column.sigla !== 'IRC' && column.sigla !== 'ALT')
      .filter((column) => !(escludiSostegno && column.sigla === MATERIA_SOSTEGNO))
      .map((column) => this.withHeader(column));
  }

  private findMateria(column: MateriaColumnInput) {
    const id = MateriaId.of(column.sigla);
    if (column.specificita === undefined) return this.materie.findByIdCached(id);
    const catalogId = this.catalogId(column);
    return this.materie.findSpecifiche(id).find((item) => item.id === catalogId) ?? null;
  }

  private withHeader(column: MateriaColumnInput): MateriaColumn {
    const header = this.findMateria(column)?.sintesi.trim();
    const { kind, ...rendered } = column;
    const result: MateriaColumn = {
      ...rendered,
      header: header !== undefined && header !== '' ? header : this.catalogId(column)
    };
    if (kind !== undefined) {
      Object.defineProperty(result, 'kind', { value: kind, enumerable: false });
    }
    return result;
  }
}
