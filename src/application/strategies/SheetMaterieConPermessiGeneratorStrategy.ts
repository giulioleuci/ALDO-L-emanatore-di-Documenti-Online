import {
  SheetMaterieGeneratorStrategy,
  columnIndexToLetters,
  toPrintableGroups,
  type MateriaColumn,
  type MaterieGroups
} from './SheetMaterieGeneratorStrategy';
import type { Cdu, ClasseFocusVM } from '../context-engine/Cdu';
import { buildElencoMaterieConPermessi } from '../context-engine/ElencoMaterieConPermessi';
import type { ConfigurazioneDocumento } from '../../domain/entities/ConfigurazioneDocumento';
import type { IMateriaRepository } from '../../domain/repositories/IMateriaRepository';
import type { ITemplateEngine } from '../../infrastructure/facades/TemplateEngineFacade';
import type { RisolutoreRuoliService } from '../services/RisolutoreRuoliService';
import { GestioneSupplenti } from '../../domain/value-objects/enums';
import { ConfigurationError } from '../../domain/errors/DomainError';
import { MATERIA_SOSTEGNO } from '../../config/schema';
import { SYNTHETIC_DOMAIN, isSyntheticPrincipal } from '../../config/syntheticPrincipals';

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
 * full access. Group-label pseudo-columns (`isLabel: true`, articulated
 * classes) carry no ACL — they are structural headers, not subject columns.
 *
 * The MAT_NON_STANDARD REL/ALT display group is injected at the start of the
 * first dynamic group and also exposed at the canonical
 * `focus.classe.elencoMaterieConPermessi` path. Its editors are the separately
 * resolved IRC and ALT actors merged by the `DOCENTI_IRC_ALT` role.
 */
export class SheetMaterieConPermessiGeneratorStrategy extends SheetMaterieGeneratorStrategy {
  private readonly logger = new LoggerService();
  private readonly projector = new CollectionProjector({ logger: this.logger });

  constructor(
    sheets: SpreadsheetService,
    materie: IMateriaRepository,
    templates: ITemplateEngine,
    private readonly roles: RisolutoreRuoliService
  ) {
    super(sheets, materie, templates);
  }

  override render(fileId: string, cdu: Cdu, config: ConfigurazioneDocumento): void {
    const { sheetName, layout, groups } = this.renderColumns(fileId, cdu, config);
    this.protectColumns(
      fileId,
      cdu,
      sheetName,
      layout,
      groups,
      protectionGestioneSupplenti(config)
    );
  }

  protected override buildGroups(classe: ClasseFocusVM, escludiSostegno: boolean): MaterieGroups {
    const consiglio = classe.consiglio?.elenco ?? [];
    if (consiglio.length === 0) {
      const groups = super.buildGroups(classe, escludiSostegno);
      classe.sheet = {
        materieConPermessi: { elenco: [], hasElenco: false, numero: 0 },
        materieColonne: toPrintableGroups(groups)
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
      materieColonne: toPrintableGroups(finalGroups)
    };
    return finalGroups;
  }

  /**
   * Maps each rendered column back to its subject via `column.item.sigla`
   * (ref REPORT_GLF.md B5) — `dynamic_columns` now carries the raw
   * `MateriaColumn` source item on every non-label column, replacing the
   * previous parallel `siglaOrder` array this class had to reconstruct by
   * hand from the same group-building logic `renderColumns` used.
   *
   * Pure resolution, no Sheets call and no synthetic-principal filtering: one
   * request per data column, in layout order, so a caller that needs to verify
   * effective-assignment resolution (e.g. an online-test consumer check) can
   * compare against it 1:1 without the doomed-call skip in `protectColumns`
   * collapsing the index alignment.
   */
  resolveColumnRequests(
    cdu: Cdu,
    sheetName: string,
    layout: SheetColumnLayout[],
    gestioneSupplenti: GestioneSupplenti,
    groups?: MaterieGroups
  ): SpreadsheetProtectRequest[] {
    const coordinatori = this.roles.risolvi('COORDINATORI', cdu).map((e) => e.value);
    const sourceItems =
      groups === undefined
        ? (
            cdu.focus.classe?.sheet?.materieColonne.gruppi.flatMap((group) => group.colonne) ?? []
          ).map((item) => ({
            sigla: item.sigla,
            header: item.header,
            isSpecial: item.isSpeciale,
            roles: item.ruoli
          }))
        : [...groups.group1, ...groups.group2, ...groups.group3];
    let sourceIndex = 0;
    const subjectRequests = layout
      .map((column) => {
        if (column.isLabel) return null;
        const item = sourceItems[sourceIndex++] ?? null;
        if (item === null) return null;
        const sigla = item.sigla;
        const docenti = item.isSpecial
          ? this.roles
              .risolvi('DOCENTI_IRC_ALT', cdu, {
                regolaSupplente: gestioneSupplenti
              })
              .map((email) => email.value)
          : this.resolveDocentiMateria(cdu, item, gestioneSupplenti);
        const col = columnIndexToLetters(column.column - 1);
        const editors = this.projector.project(
          [...docenti, ...coordinatori].map((value) => ({ value })),
          [{ type: 'distinctBy', keys: ['value'] }]
        ).value as Array<{ value: string }>;
        return {
          range: `${sheetName}!${col}:${col}`,
          description: `Colonna materia ${sigla} (10 §9)`,
          editors: { users: editors.map((editor) => editor.value) }
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
    return [...this.coordinatorOnlyRequests(sheetName, layout, coordinatori), ...subjectRequests];
  }

  /** Every column left of or between the subject columns (fixed columns, group labels) is coordinator-only. */
  private coordinatorOnlyRequests(
    sheetName: string,
    layout: SheetColumnLayout[],
    coordinatori: string[]
  ): SpreadsheetProtectRequest[] {
    const subjectCols = new Set(layout.filter((c) => !c.isLabel).map((c) => c.column));
    const last = Math.max(0, ...layout.map((c) => c.column));
    const runs: Array<[number, number]> = [];
    for (let col = 1; col <= last; col++) {
      if (subjectCols.has(col)) continue;
      const run = runs[runs.length - 1];
      if (run !== undefined && run[1] === col - 1) run[1] = col;
      else runs.push([col, col]);
    }
    return runs.map(([from, to]) => ({
      range: `${sheetName}!${columnIndexToLetters(from - 1)}:${columnIndexToLetters(to - 1)}`,
      description: 'Colonne non materia (solo coordinatore)',
      editors: { users: coordinatori }
    }));
  }

  private protectColumns(
    fileId: string,
    cdu: Cdu,
    sheetName: string,
    layout: SheetColumnLayout[],
    groups: MaterieGroups,
    gestioneSupplenti: GestioneSupplenti
  ): void {
    const hasDataColumn = layout.some((c) => !c.isLabel);
    if (!hasDataColumn) return;
    const allRequests = this.resolveColumnRequests(
      cdu,
      sheetName,
      layout,
      gestioneSupplenti,
      groups
    );
    // Sheets rejects every @onlinetest.aldo.local principal with "Utente non valido",
    // and GasResilienceLib retries three times with backoff before giving up: 58 doomed
    // calls and ~90 s per suite in the 2026-08-21 run. Skip them, log once, keep every
    // real principal strict.
    const requests = allRequests.filter((request) => {
      const users = request.editors?.users ?? [];
      if (users.length > 0 && users.every(isSyntheticPrincipal)) {
        this.logger.warn(
          `SHEET_CON_MATERIE_E_PERMESSI: protezione ${request.range} saltata — solo principal sintetici (${SYNTHETIC_DOMAIN})`
        );
        return false;
      }
      return true;
    });
    if (requests.length === 0) return;
    const result = this.sheets.protectRanges(fileId, requests, { onError: 'continue' });
    for (const failure of result.failures ?? []) {
      this.logger.warn(
        `SHEET_CON_MATERIE_E_PERMESSI: protezione ${failure.request.range} non applicata — ${failure.message}`
      );
    }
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
        ...(item.specificita === undefined ? {} : { specifica: item.specificita }),
        ...(item.kind === undefined ? {} : { kind: item.kind })
      })
      .map((e) => e.value);
  }
}
