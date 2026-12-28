import {
  SheetMaterieGeneratorStrategy,
  columnIndexToLetters,
  parseMateriaColumnId,
  sourceColumnOf,
  toPrintableGroups,
  type MateriaColumn,
  type MaterieGroups
} from './SheetMaterieGeneratorStrategy';
import type { Cdu, ClasseFocusVM } from '../context-engine/Cdu';
import { buildElencoMaterieConPermessi } from '../context-engine/ElencoMaterieConPermessi';
import type { ConfigurazioneDocumento } from '../../domain/entities/ConfigurazioneDocumento';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { ITemplateEngine } from '../ports/ITemplateEngine';
import type { RisolutoreRuoliService } from '../services/RisolutoreRuoliService';
import { GestioneSupplenti } from '../../domain/value-objects/enums';
import { ConfigurationError, PipelineError } from '../../domain/errors/DomainError';
import { MATERIA_SOSTEGNO } from '../../domain/schema';
import { SYNTHETIC_DOMAIN, isSyntheticPrincipal } from '../../domain/syntheticPrincipals';

export function protectionGestioneSupplenti(config: ConfigurazioneDocumento): GestioneSupplenti {
  const permissions = config.getPermessi();
  const routing = permissions.regolaSupplente;
  const raw =
    typeof routing === 'object' && routing !== null
      ? (routing as Record<string, unknown>).file
      : undefined;
  if (raw === undefined || raw === null || raw === '') return GestioneSupplenti.ENTRAMBI;
  if (
    raw === GestioneSupplenti.SOLO_TITOLARI ||
    raw === GestioneSupplenti.SOLO_SUPPLENTI ||
    raw === GestioneSupplenti.ENTRAMBI
  ) {
    return raw;
  }
  throw new ConfigurationError(
    `SHEET_CON_MATERIE_E_PERMESSI: PERMESSI.regolaSupplente.file non valido: ${JSON.stringify(raw)}`
  );
}

const COLONNE_NON_MATERIA = 'Colonne non materia (solo coordinatore)';
const FOGLIO_SENZA_MATERIE = 'Foglio senza materie (solo coordinatore)';
const PREFISSO_COLONNA = 'Colonna materia ';
/** `v2` = full identity; the unversioned `(10 §9)` form carried the sigla only and cannot be realigned. */
const COLONNA_MATERIA = /^Colonna materia (.+?)(?: \[(.+)\])? \(10 §9 v2(?: (SPECIFICA))?\)$/;

/** Carries the full column identity: once the placeholder is rendered, realignment has no other source for it. */
function descrizioneColonna({ sigla, specificita, classeId, kind }: MateriaColumn): string {
  const id = specificita === undefined ? sigla : `${sigla}.${specificita}`;
  const classe = classeId === undefined ? '' : ` [${classeId}]`;
  return `${PREFISSO_COLONNA}${id}${classe} (10 §9 v2${kind === undefined ? '' : ` ${kind}`})`;
}

/** Inverse of `descrizioneColonna`; undefined for any other description. */
function materiaDaDescrizione(descrizione: string): MateriaColumn | undefined {
  const [, id, classeId, kind] = COLONNA_MATERIA.exec(descrizione) ?? [];
  if (id === undefined) return undefined;
  return {
    ...parseMateriaColumnId(id, classeId),
    ...(kind === undefined ? {} : { kind: 'SPECIFICA' as const }),
    header: id,
    isSpecial: id === 'REL' || id === 'REL/ALT'
  };
}

/**
 * SHEET_CON_MATERIE_E_PERMESSI generator (10 §9): identical to
 * SheetMaterieGeneratorStrategy plus batch range protection — after
 * `dynamic_columns` expands the subject columns, every subject-holding
 * teacher (chain-resolved through active supplenze,
 * `GestioneSupplenti.ENTRAMBI` so both titolare and supplente can write
 * during a substitution) gets write access to their own column (the whole
 * column, `scope=column` semantics — matching `dynamic_columns`' own default
 * ACL scope, since the resolved layout carries no header-row information to
 * exclude); the class coordinator is added to every column's editor list for
 * full access. Everything else (group labels, other columns, tabs without
 * subject columns) is writable by the coordinator only. A failed protection
 * fails the document, because ApplyPermissionsStep then shares the file with
 * the whole CDC (`risolviAclFile`).
 *
 * The MAT_NON_STANDARD REL/ALT display group is injected at the start of the
 * first dynamic group and also exposed at the canonical
 * `focus.classe.elencoMaterieConPermessi` path. Its editors are the separately
 * resolved IRC and ALT actors merged by the `DOCENTI_IRC_ALT` role.
 */
export class SheetMaterieConPermessiGeneratorStrategy extends SheetMaterieGeneratorStrategy {
  private readonly logger = new LoggerService();

  constructor(
    sheets: SpreadsheetService,
    materie: IMateriaRepository,
    templates: ITemplateEngine,
    private readonly roles: RisolutoreRuoliService
  ) {
    super(sheets, materie, templates);
  }

  override render(fileId: string, cdu: Cdu, config: ConfigurazioneDocumento): void {
    const layouts = this.renderColumns(fileId, cdu, config);
    this.protectSheets(fileId, cdu, layouts, protectionGestioneSupplenti(config));
  }

  protected override buildGroups(classe: ClasseFocusVM, escludiSostegno: boolean): MaterieGroups {
    const consiglio = classe.consiglio?.elenco ?? [];
    if (consiglio.length === 0) {
      const groups = super.buildGroups(classe, escludiSostegno);
      classe.sheet = {
        materieConPermessi: { elenco: [], hasElenco: false, numero: 0 },
        materieColonne: toPrintableGroups(groups),
        colonneScelte: {}
      };
      return groups;
    }
    const hasAlt = consiglio.some((docente) =>
      docente.materie.some((materia) => materia.sigla === 'ALT')
    );
    const elenco = buildElencoMaterieConPermessi(consiglio, hasAlt).filter(
      (item) => !(escludiSostegno && item.sigla === MATERIA_SOSTEGNO)
    );
    const printable = elenco.map((item) => ({
      sigla: item.sigla,
      header: item.nome,
      isSpeciale: item.isSpecial,
      ruoli: item.roles
    }));
    const special = elenco.find((item) => item.isSpecial);
    const groups = super.buildGroups(classe, escludiSostegno);
    const finalGroups: MaterieGroups =
      special === undefined
        ? groups
        : {
            ...groups,
            group1: [
              {
                sigla: special.sigla,
                header: special.sigla,
                isSpecial: true,
                roles: special.roles
              },
              ...groups.group1
            ]
          };
    classe.sheet = {
      materieConPermessi: {
        elenco: printable,
        hasElenco: printable.length > 0,
        numero: printable.length
      },
      materieColonne: toPrintableGroups(finalGroups),
      colonneScelte: {}
    };
    return finalGroups;
  }

  /**
   * One request per subject column of every tab, plus coordinator-only requests
   * for everything else. Pure resolution, no Sheets call and no
   * synthetic-principal filtering, so an online check can assert
   * effective-assignment resolution on its own.
   */
  resolveColumnRequests(
    cdu: Cdu,
    sheets: SpreadsheetSheetInfo[],
    layouts: SheetGroupLayout[],
    gestioneSupplenti: GestioneSupplenti
  ): SpreadsheetProtectRequest[] {
    const coordinatori = this.coordinatori(cdu);
    const editorsDi = this.editorsPerMateria(cdu, coordinatori, gestioneSupplenti);
    return sheets.flatMap(({ name, gridProperties }) => {
      const subjects = layouts
        .filter((layout) => layout.sheetName === name)
        .flatMap((layout) => layout.columns)
        .flatMap(({ column, item }) => {
          const source = sourceColumnOf(item);
          return source === undefined ? [] : [{ column, item: source }];
        });
      if (subjects.length === 0) {
        return [
          {
            range: name,
            description: FOGLIO_SENZA_MATERIE,
            editors: { users: coordinatori }
          }
        ];
      }
      const subjectCols = new Set(subjects.map((s) => s.column));
      const last = Math.max(gridProperties.columnCount ?? 0, ...subjectCols);
      return [
        ...this.coordinatorOnlyRequests(name, subjectCols, last, coordinatori),
        ...subjects.map(({ column, item }) => {
          const col = columnIndexToLetters(column - 1);
          return {
            range: `${name}!${col}:${col}`,
            description: descrizioneColonna(item),
            editors: { users: editorsDi(item) }
          };
        })
      ];
    });
  }

  /**
   * Re-resolves today's teachers for a sheet generated earlier and updates its
   * protections in place. Throws when a tab's protections are missing, in the old
   * format or no longer cover every row: who may edit what is then unknown, so the
   * document must be regenerated.
   */
  riallineaProtezioni(fileId: string, cdu: Cdu, config: ConfigurazioneDocumento): void {
    const sheets = this.sheets.getSheetInfo(fileId, { includeHidden: true });
    const protezioni = this.sheets
      .getProtectedRanges(fileId)
      .filter(
        ({ description }) =>
          description === COLONNE_NON_MATERIA ||
          description === FOGLIO_SENZA_MATERIE ||
          description.startsWith(PREFISSO_COLONNA)
      );
    const inaffidabili = sheets.filter(({ name, gridProperties: { rowCount = Infinity } }) => {
      const delFoglio = protezioni.filter((p) => p.sheetName === name);
      return (
        delFoglio.length === 0 ||
        delFoglio.some(({ description, range }) => {
          const { startRowIndex = 0, endRowIndex = Infinity } = range as {
            startRowIndex?: number;
            endRowIndex?: number;
          };
          const superata =
            description.startsWith(PREFISSO_COLONNA) && !COLONNA_MATERIA.test(description);
          return superata || startRowIndex > 0 || endRowIndex < rowCount;
        })
      );
    });
    if (inaffidabili.length > 0) {
      throw new PipelineError(
        `protezioni ALDO assenti, superate o alterate (${inaffidabili.map((s) => s.name).join(', ')}): rigenerare il documento`
      );
    }
    const coordinatori = this.coordinatori(cdu);
    const editorsDi = this.editorsPerMateria(
      cdu,
      coordinatori,
      protectionGestioneSupplenti(config)
    );
    // Columns added, or whose protection was deleted, since generation.
    const nuove = sheets.flatMap(({ name, gridProperties }) => {
      const last = gridProperties.columnCount ?? 0;
      const protette = new Set<number>();
      for (const { sheetName, range } of protezioni) {
        if (sheetName !== name) continue;
        const { startColumnIndex = 0, endColumnIndex = last } = range as {
          startColumnIndex?: number;
          endColumnIndex?: number;
        };
        for (let col = startColumnIndex + 1; col <= endColumnIndex; col++) protette.add(col);
      }
      return this.coordinatorOnlyRequests(name, protette, last, coordinatori);
    });
    if (nuove.length > 0) this.sheets.protectRanges(fileId, nuove);
    this.sheets.updateProtectedRanges(
      fileId,
      protezioni.map(({ id, description }) => {
        const item = materiaDaDescrizione(description);
        return { id, editors: { users: item === undefined ? coordinatori : editorsDi(item) } };
      })
    );
  }

  private coordinatori(cdu: Cdu): string[] {
    const coordinatori = this.roles.risolvi('COORDINATORI', cdu).map((e) => e.value);
    if (coordinatori.length === 0) {
      throw new ConfigurationError(
        `SHEET_CON_MATERIE_E_PERMESSI: nessun coordinatore per ${cdu.focus.classe?.nome ?? '?'}, foglio non proteggibile`
      );
    }
    return coordinatori;
  }

  /** Teachers plus coordinator of a subject column; the same subject recurs on every tab, so resolve (and warn) once. */
  private editorsPerMateria(
    cdu: Cdu,
    coordinatori: string[],
    gestioneSupplenti: GestioneSupplenti
  ): (item: MateriaColumn) => string[] {
    const cache = new Map<string, string[]>();
    return (item) => {
      const key = descrizioneColonna(item);
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      const docenti = this.resolveDocenti(cdu, item, gestioneSupplenti);
      if (docenti.length === 0) {
        this.logger.warn(
          `SHEET_CON_MATERIE_E_PERMESSI: nessun docente per ${item.sigla}, colonna riservata al coordinatore`
        );
      }
      const editors = [...new Set([...docenti, ...coordinatori])];
      cache.set(key, editors);
      return editors;
    };
  }

  /** Every column up to the sheet's last one outside `subjectCols` is coordinator-only. */
  private coordinatorOnlyRequests(
    sheetName: string,
    subjectCols: Set<number>,
    last: number,
    coordinatori: string[]
  ): SpreadsheetProtectRequest[] {
    const runs: Array<[number, number]> = [];
    for (let col = 1; col <= last; col++) {
      if (subjectCols.has(col)) continue;
      const run = runs[runs.length - 1];
      if (run !== undefined && run[1] === col - 1) run[1] = col;
      else runs.push([col, col]);
    }
    return runs.map(([from, to]) => ({
      range: `${sheetName}!${columnIndexToLetters(from - 1)}:${columnIndexToLetters(to - 1)}`,
      description: COLONNE_NON_MATERIA,
      editors: { users: coordinatori }
    }));
  }

  private protectSheets(
    fileId: string,
    cdu: Cdu,
    layouts: SheetGroupLayout[],
    gestioneSupplenti: GestioneSupplenti
  ): void {
    // Read after rendering (columns may have been added); an editor can unhide hidden tabs.
    const sheets = this.sheets.getSheetInfo(fileId, { includeHidden: true });
    const requests = this.resolveColumnRequests(cdu, sheets, layouts, gestioneSupplenti);
    // Sheets rejects every @onlinetest.aldo.local principal with "Utente non valido" after
    // three retries: skip the doomed call when the fixture has no real editor at all.
    if (requests.every((r) => (r.editors?.users ?? []).every(isSyntheticPrincipal))) {
      this.logger.warn(
        `SHEET_CON_MATERIE_E_PERMESSI: protezioni saltate — solo principal sintetici (${SYNTHETIC_DOMAIN})`
      );
      return;
    }
    // Strict batch: the file is shared with the whole CDC next, so a rejected range must fail the document.
    this.sheets.protectRanges(fileId, requests);
  }

  private resolveDocenti(
    cdu: Cdu,
    item: MateriaColumn,
    gestioneSupplenti: GestioneSupplenti
  ): string[] {
    return item.isSpecial
      ? this.roles
          .risolvi('DOCENTI_IRC_ALT', cdu, { regolaSupplente: gestioneSupplenti })
          .map((email) => email.value)
      : this.resolveDocentiMateria(cdu, item, gestioneSupplenti);
  }

  /** DOCENTE_MATERIA resolution needs `meta.materiaCorrente` set per column. */
  private resolveDocentiMateria(
    cdu: Cdu,
    item: MateriaColumn,
    gestioneSupplenti: GestioneSupplenti
  ): string[] {
    const sigla = item.sigla;
    const variant: Cdu = {
      ...cdu,
      meta: { ...cdu.meta, materiaCorrente: sigla }
    };
    Object.defineProperty(variant, 'tech', {
      value: cdu.tech,
      enumerable: false,
      writable: true,
      configurable: true
    });
    return this.roles
      .risolvi('DOCENTE_MATERIA', variant, {
        regolaSupplente: gestioneSupplenti,
        ...(item.classeId === undefined ? {} : { classeId: item.classeId }),
        // No `kind` filter: the column also belongs to the specifica's ITP (MAT_NON_STANDARD §2C).
        ...(item.specificita === undefined ? {} : { specifica: item.specificita })
      })
      .map((e) => e.value);
  }
}
