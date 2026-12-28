import type { Azione, AzioneHandler, PostProcessDb } from './standaloneActions';
import { csvValues } from './standaloneActions';
import type { IDriveFacade, PermissionGrant } from '../ports/IDriveFacade';
import { DRIVE_ROLE_BY_PERMESSO } from '../ports/IDriveFacade';
import type { IRoleResolver } from '../ports/IRoleResolver';
import type { IExpressionEngine } from '../ports/IExpressionEngine';
import {
  conMateriePermessi,
  haAcl,
  parseRegola,
  risolviAcl,
  risolviAclFile,
  type PermessiConfig
} from './permessiAcl';
import type { Cdu } from '../context-engine/Cdu';
import type { StoricoDocumentiService } from '../storico/StoricoDocumentiService';
import { TABLE, COL_CONF_DOC, COL_LOG_DOCS, COL_LOG_FOLD } from '../../domain/schema';
import type { BounceFilters, BounceSummary } from '../email/BounceReconciliationService';
import { ConfigurazioneDocumento } from '../../domain/entities/ConfigurazioneDocumento';
import { GestioneArticolazione } from '../../domain/value-objects/enums';
import { ConfigurationError } from '../../domain/errors/DomainError';

/** Drive roles ordered by privilege; owner/organizer are absent on purpose —
 * Drive rejects downgrading them and they keep full access regardless
 * (same rule LockDocumentsService documents). */
const RANK: Record<string, number> = { reader: 1, commenter: 2, writer: 3 };

/** Log columns whose cells hold a CSV list and therefore match by containment (01 §CLASSI/UTENTI). */
const CSV_COLUMNS = new Set(['CLASSI', 'UTENTI', 'MATERIE']);

/** Sheet cell -> string; a LOG_DOCS/LOG_FOLD cell is always a scalar in practice. */
export interface ValidatoreDb {
  esegui(tabelle?: string[]): { violazioni: unknown[]; nome: string };
}

/** Realigns the column protections of a generated sheet; throws when it cannot (the file must then stay unshared). */
export interface ProtezioniFoglio {
  riallineaProtezioni(fileId: string, cdu: Cdu, config: ConfigurazioneDocumento): void;
}

export interface AzioniInfraDeps {
  db: PostProcessDb;
  drive: IDriveFacade;
  roles: IRoleResolver;
  /** CDU of the current target — the role resolver's context. */
  cdu: Cdu;
  /** Needed only by AGGIORNA_PERMESSI with `profondita` > 0. */
  storico?: StoricoDocumentiService;
  /** Needed only by VALIDA_DB; absent off-GAS (no SpreadsheetService). */
  validator?: ValidatoreDb;
  /** Needed only by VERIFICA_EMAIL_INVIATE. */
  bounces?: { riconcilia(f: BounceFilters): BounceSummary };
  /** Needed only by RIALLINEA_PERMESSI_DA_CONF on sheets with protected subject columns; absent off-GAS. */
  protezioni?: ProtezioniFoglio;
  /** Partner-class iteration: LOG_DOCS selections skip documents whose CONF_DOC is not ARTICOLATA. */
  soloArticolate?: boolean;
  /** Needed only by RIALLINEA_PERMESSI_DA_CONF (evaluates CONF_DOC.PERMESSI `condizione`). */
  engine?: IExpressionEngine;
  logger: LoggerService;
}

const utils = new UtilsService();
/** "GG-MM-AAAA HH:MM:SS" -> Date in the script timezone (Rome on GAS). */
function parseTimestampIt(campo: string, raw: string): Date {
  const date = utils.parseDateWithFormat(raw.trim(), 'DD-MM-YYYY HH:mm:ss');
  if (date === null) {
    throw new ConfigurationError(
      `AZIONE VERIFICA_EMAIL_INVIATE: ${campo} "${raw}" non è nel formato GG-MM-AAAA HH:MM:SS`
    );
  }
  return date;
}

/** CONF_DOC.ID of every configuration that generates one document per partner class. */
function confArticolate({ db }: AzioniInfraDeps): Set<string> {
  return new Set(
    (db.tables[TABLE.CONF_DOC]?.getAllRows() ?? [])
      .filter((r) => r[COL_CONF_DOC.GESTIONE_ARTICOLAZIONE] === GestioneArticolazione.ARTICOLATA)
      .map((r) => CellValueCoercion.toText(r[COL_CONF_DOC.ID]))
  );
}

/** Rows of `tab` matching `criteri`: CSV columns by containment, PATH by prefix, everything else by equality. */
function righeCorrispondenti(
  deps: AzioniInfraDeps,
  tab: string,
  criteri: Record<string, string>
): Array<Record<string, unknown>> {
  const { db } = deps;
  const table = db.tables[tab];
  if (table === undefined) return [];
  const entries = Object.entries(criteri);
  const ammessi =
    deps.soloArticolate === true && tab === TABLE.LOG_DOCS ? confArticolate(deps) : null;
  return table.getAllRows().filter(
    (row) =>
      (ammessi === null || ammessi.has(CellValueCoercion.toText(row[COL_LOG_DOCS.ID_GEN]))) &&
      entries.every(([col, value]) => {
        if (col === 'PATH') return CellValueCoercion.toText(row[col]).startsWith(value);
        if (CSV_COLUMNS.has(col)) {
          const attesi = csvValues(value);
          return attesi.length === 0
            ? CellValueCoercion.toText(row[col]) === value
            : csvValues(row[col]).some((v) => attesi.includes(v));
        }
        return CellValueCoercion.toText(row[col]) === value;
      })
  );
}

const idsDi = (rows: Array<Record<string, unknown>>): string[] => [
  ...new Set(rows.map((row) => CellValueCoercion.toText(row['ID'])).filter((id) => id !== ''))
];

/**
 * Targets of an infra action. Without `target`, `criteri` filter the chosen log
 * table directly. With `target` (a CONF_DOC.ID) only what that CONF_DOC generated
 * is selected: on LOG_DOCS the rows with `ID_GEN=target`; on LOG_FOLD the folders
 * whose PATH is the folder of a `target` document (`criteri` then narrow those
 * documents, whose CLASSI/UTENTI/MATERIE are always filled by REGISTRA_DOC).
 * LOG_FOLD.ID_GEN is not used: it keeps only the first CONF_DOC that created a
 * folder, so it misses folders shared by several CONF_DOC.
 */
function selezionaId(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): string[] {
  const { db } = deps;
  const tab = azione.su ?? TABLE.LOG_DOCS;
  if (tab !== TABLE.LOG_DOCS && tab !== TABLE.LOG_FOLD) {
    throw new ConfigurationError(
      `AZIONE ${azione.tipo}: "su" deve essere LOG_DOCS o LOG_FOLD, non ${tab}`
    );
  }
  const target = azione.target?.trim() ?? '';
  if (target === '') return idsDi(righeCorrispondenti(deps, tab, criteri));
  const documenti = righeCorrispondenti(deps, TABLE.LOG_DOCS, { ...criteri, ID_GEN: target });
  if (tab === TABLE.LOG_DOCS) return idsDi(documenti);
  const percorsi = new Set(
    documenti.map((doc) => CellValueCoercion.toText(doc['PATH'])).filter((p) => p !== '')
  );
  return idsDi(
    (db.tables[TABLE.LOG_FOLD]?.getAllRows() ?? []).filter((row) =>
      percorsi.has(CellValueCoercion.toText(row['PATH']))
    )
  );
}

/** Current-year targets plus, when `profondita` > 0, the matching historical LOG_DOCS ids (documents only: a folder selection never gets document ids). */
function targetIds(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): string[] {
  const { storico } = deps;
  const correnti = selezionaId(deps, azione, criteri);
  const profondita = azione.profondita ?? 0;
  if (
    profondita <= 0 ||
    storico === undefined ||
    (azione.su ?? TABLE.LOG_DOCS) !== TABLE.LOG_DOCS
  ) {
    return correnti;
  }
  // StoricoDocumentiService only understands LOG_DOCS metadata criteria; PATH
  // is a current-year folder-tree concept and is dropped for the history scan.
  const storiciCriteri = Object.fromEntries(
    Object.entries(criteri).filter(([col]) => col !== 'PATH')
  );
  if (azione.target !== undefined && azione.target.trim() !== '')
    storiciCriteri['ID_GEN'] = azione.target.trim();
  return [...new Set([...correnti, ...storico.idsMatching(storiciCriteri, profondita)])];
}

function destinatari(deps: AzioniInfraDeps, azione: Azione): string[] {
  const { roles, cdu } = deps;
  if (azione.ruolo !== undefined && azione.ruolo.trim() !== '') {
    return roles.risolvi(azione.ruolo, cdu).map((email) => email.value);
  }
  return (azione.emails ?? []).filter((email) => email.trim() !== '');
}

/** Warns once per failed permission change and returns how many failed. */
function warnFalliti(
  { logger }: AzioniInfraDeps,
  tag: string,
  targetId: string,
  falliti: Array<{ permissionId: string; errore: string }>
): number {
  for (const fallito of falliti) {
    logger.warn(`${tag}: ${targetId}/${fallito.permissionId} — ${fallito.errore}`);
  }
  return falliti.length;
}

/**
 * Aligns one target's live ACL to `desiderati` (email -> permesso): a missing
 * address becomes a batched grant (pushed on `grants`), an address holding a
 * different role becomes a role change, and with `revoca` every non-owner
 * address outside `desiderati` is removed (never when `desiderati` is empty).
 * Per-target isolation: a Drive failure is warned and never aborts the others.
 */
function allineaTarget(
  deps: AzioniInfraDeps,
  tag: string,
  targetId: string,
  desiderati: Map<string, string>,
  grants: PermissionGrant[],
  revoca: boolean
): number {
  const { drive, logger } = deps;
  let applicati = 0;
  try {
    const attuali = new Map(
      drive
        .listPermissions(targetId)
        .filter((p) => p.email !== null)
        .map((p) => [p.email!, p])
    );
    const changes: Array<{ permissionId: string; role: string }> = [];
    for (const [email, permesso] of desiderati) {
      const role = DRIVE_ROLE_BY_PERMESSO[permesso] ?? 'reader';
      const attuale = attuali.get(email);
      if (attuale === undefined) grants.push({ targetId, email, permesso });
      else if (attuale.role !== role && RANK[attuale.role] !== undefined) {
        changes.push({ permissionId: attuale.id, role });
      }
    }
    if (changes.length > 0) {
      applicati +=
        changes.length -
        warnFalliti(deps, tag, targetId, drive.changePermissionRoles(targetId, changes));
    }
    if (revoca && desiderati.size > 0) {
      const daRimuovere = [...attuali.values()]
        .filter((p) => !desiderati.has(p.email!) && RANK[p.role] !== undefined)
        .map((p) => p.id);
      if (daRimuovere.length > 0) {
        applicati +=
          daRimuovere.length -
          warnFalliti(deps, tag, targetId, drive.removePermissions(targetId, daRimuovere));
      }
    }
  } catch (error) {
    const messaggio = BaseError.messageOf(error);
    logger.warn(`${tag}: ${targetId} non elaborato — ${messaggio}`);
  }
  return applicati;
}

/**
 * Applies the configured ACL to every selected file/folder, writing only the
 * delta against `listPermissions`: a missing address becomes a batched grant,
 * an address holding a different role becomes a role change. owner/organizer
 * are never touched. This is what makes the action re-runnable as a
 * cattedra/supplenza realignment.
 */
function aggiornaPermessi(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): number {
  const { drive } = deps;
  const permesso = azione.permesso ?? 'LETTURA';
  const emails = destinatari(deps, azione);
  if (emails.length === 0) return 0;
  const desiderati = new Map(emails.map((email) => [email, permesso]));
  const grants: PermissionGrant[] = [];
  let cambiati = 0;
  // Per-target isolation lives in allineaTarget: grants already computed for
  // earlier targets stay in `grants` and are flushed in the single batched
  // setPermissions call below.
  for (const targetId of targetIds(deps, azione, criteri)) {
    cambiati += allineaTarget(deps, 'AGGIORNA_PERMESSI', targetId, desiderati, grants, false);
  }
  // One shareWithUsers call per targetId+permesso pair, batched by the facade.
  if (grants.length > 0) drive.setPermissions(grants);
  return grants.length + cambiati;
}

/** LOG_FOLD.PATH -> folder id (first row wins). */
function indicizzaCartelle(db: AzioniInfraDeps['db']): Map<string, string> {
  const perPercorso = new Map<string, string>();
  for (const row of db.tables[TABLE.LOG_FOLD]?.getAllRows() ?? []) {
    const percorso = CellValueCoercion.toText(row[COL_LOG_FOLD.PATH]);
    const id = CellValueCoercion.toText(row['ID']);
    if (percorso !== '' && id !== '' && !perPercorso.has(percorso)) perPercorso.set(percorso, id);
  }
  return perPercorso;
}

/** No-op without protected subject columns. The iteration CDU decides who edits each column, so the file must belong to that class alone. */
function riallineaProtezioni(
  { protezioni, cdu }: AzioniInfraDeps,
  doc: Record<string, unknown>,
  conf: Record<string, unknown>
): void {
  if (!conMateriePermessi(conf)) return;
  if (protezioni === undefined) {
    throw new ConfigurationError('protezioni dei fogli non disponibili in questo ambiente');
  }
  const classi = CellValueCoercion.toText(doc[COL_LOG_DOCS.CLASSI]).trim();
  const classe = cdu.focus.classe?.nome;
  if (classe === undefined || classi !== classe) {
    throw new ConfigurationError(
      `LOG_DOCS.CLASSI "${classi}" diversa dalla classe corrente "${classe ?? ''}"`
    );
  }
  protezioni.riallineaProtezioni(
    CellValueCoercion.toText(doc['ID']),
    cdu,
    ConfigurazioneDocumento.fromData(conf)
  );
}

/**
 * Realigns the files selected from LOG_DOCS (`criteri`, optional `target` =
 * CONF_DOC.ID) AND the folders that hold them (LOG_FOLD.PATH = LOG_DOCS.PATH)
 * to the ACL their generating CONF_DOC.PERMESSI prescribes (sections
 * `file`/`folder`, `condizione`, `regolaSupplente`), resolved over the current
 * iteration CDU. A folder shared by several documents gets the union of their
 * ACLs (highest permesso wins). With `revoca: true` it also removes every
 * non-owner ACL outside the prescribed set (never on an empty set).
 * Sheets with protected subject columns get their protections realigned first;
 * when that fails the file ACL is left untouched.
 */
function riallineaPermessiDaConf(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): number {
  const { db, drive, roles, cdu, engine, logger } = deps;
  if (engine === undefined) {
    logger.warn('AZIONE RIALLINEA_PERMESSI_DA_CONF: motore espressioni non disponibile — saltata');
    return 0;
  }
  const target = azione.target?.trim() ?? '';
  const documenti = righeCorrispondenti(
    deps,
    TABLE.LOG_DOCS,
    target === '' ? criteri : { ...criteri, ID_GEN: target }
  );
  const confRows = db.tables[TABLE.CONF_DOC]?.getAllRows() ?? [];
  const cartellePerPercorso = indicizzaCartelle(db);
  const rango = (permesso: string): number =>
    RANK[DRIVE_ROLE_BY_PERMESSO[permesso] ?? 'reader'] ?? 1;
  const desiderati = new Map<string, Map<string, string>>();
  const accumula = (targetId: string, acl: Array<{ email: string; permesso: string }>): void => {
    const perTarget = desiderati.get(targetId) ?? new Map<string, string>();
    for (const { email, permesso } of acl) {
      const attuale = perTarget.get(email);
      if (attuale === undefined || rango(permesso) > rango(attuale)) perTarget.set(email, permesso);
    }
    desiderati.set(targetId, perTarget);
  };
  for (const doc of documenti) {
    const idGen = CellValueCoercion.toText(doc[COL_LOG_DOCS.ID_GEN]);
    const conf = confRows.find((row) => CellValueCoercion.toText(row[COL_CONF_DOC.ID]) === idGen);
    try {
      if (conf === undefined || !haAcl(conf)) {
        logger.warn(
          `RIALLINEA_PERMESSI_DA_CONF: ${CellValueCoercion.toText(doc['ID'])} — CONF_DOC "${idGen}" assente o senza PERMESSI, saltato`
        );
        continue;
      }
      const perms = CellValueCoercion.parseJson<PermessiConfig>(conf[COL_CONF_DOC.PERMESSI], {});
      const folderId = cartellePerPercorso.get(CellValueCoercion.toText(doc[COL_LOG_DOCS.PATH]));
      if (folderId !== undefined) {
        accumula(
          folderId,
          risolviAcl(
            perms.folder ?? [],
            cdu,
            parseRegola(perms.regolaSupplente?.folder),
            roles,
            engine
          )
        );
      }
      const fileId = CellValueCoercion.toText(doc['ID']);
      if (fileId !== '') {
        const acl = risolviAclFile(conf, perms, cdu, roles, engine);
        riallineaProtezioni(deps, doc, conf);
        accumula(fileId, acl);
      }
    } catch (error) {
      const messaggio = BaseError.messageOf(error);
      logger.warn(
        `RIALLINEA_PERMESSI_DA_CONF: ${CellValueCoercion.toText(doc['ID'])} non elaborato — ${messaggio}`
      );
    }
  }
  const grants: PermissionGrant[] = [];
  let cambiati = 0;
  for (const [targetId, attesi] of desiderati) {
    cambiati += allineaTarget(
      deps,
      'RIALLINEA_PERMESSI_DA_CONF',
      targetId,
      attesi,
      grants,
      azione.revoca === true
    );
  }
  if (grants.length > 0) drive.setPermissions(grants);
  return grants.length + cambiati;
}

/**
 * The inverse of AGGIORNA_PERMESSI: removes every non-owner/organizer ACL
 * on the selected targets whose holder is NOT in the resolved
 * ruolo/emails set — closes a cattedra realignment (e.g. supplente
 * uscito) that AGGIORNA_PERMESSI alone only grows, never shrinks. Safety
 * guard mirrors AGGIORNA_PERMESSI's own empty-destinatari no-op: an
 * empty resolved roster must never be read as "revoke everyone".
 */
function revocaPermessi(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): number {
  const { drive, logger } = deps;
  const attesi = new Set(destinatari(deps, azione));
  if (attesi.size === 0) return 0;
  let rimossi = 0;
  for (const targetId of targetIds(deps, azione, criteri)) {
    // Per-target isolation (mirrors LockDocumentsService.bloccaTutti): a
    // Drive failure on one target never aborts the remaining targets.
    try {
      const daRimuovere = drive
        .listPermissions(targetId)
        .filter((p) => p.email !== null && !attesi.has(p.email) && RANK[p.role] !== undefined)
        .map((p) => p.id);
      if (daRimuovere.length === 0) continue;
      const falliti = drive.removePermissions(targetId, daRimuovere);
      rimossi += daRimuovere.length - falliti.length;
      for (const fallito of falliti) {
        logger.warn(`REVOCA_PERMESSI: ${targetId}/${fallito.permissionId} — ${fallito.errore}`);
      }
    } catch (error) {
      const messaggio = BaseError.messageOf(error);
      logger.warn(`REVOCA_PERMESSI: ${targetId} non elaborato — ${messaggio}`);
    }
  }
  return rimossi;
}

/** Caps every ACL at `soglia` (default LETTURA) on the selected targets — writer/commenter -> reader. */
function riduciPermessi(
  deps: AzioniInfraDeps,
  azione: Azione,
  criteri: Record<string, string>
): number {
  const { drive, logger } = deps;
  const soglia = azione.soglia ?? 'LETTURA';
  const roleSoglia = DRIVE_ROLE_BY_PERMESSO[soglia] ?? 'reader';
  const max = RANK[roleSoglia] ?? 1;
  let declassati = 0;
  for (const targetId of targetIds(deps, azione, criteri)) {
    // Per-target isolation (mirrors LockDocumentsService.bloccaTutti): a
    // Drive failure on one target never aborts the remaining targets.
    try {
      const changes = drive
        .listPermissions(targetId)
        .filter((p) => (RANK[p.role] ?? 0) > max)
        .map((p) => ({ permissionId: p.id, role: roleSoglia }));
      if (changes.length === 0) continue;
      const falliti = drive.changePermissionRoles(targetId, changes);
      declassati += changes.length - falliti.length;
      for (const fallito of falliti) {
        logger.warn(`RIDUCI_PERMESSI: ${targetId}/${fallito.permissionId} — ${fallito.errore}`);
      }
    } catch (error) {
      const messaggio = BaseError.messageOf(error);
      logger.warn(`RIDUCI_PERMESSI: ${targetId} non elaborato — ${messaggio}`);
    }
  }
  return declassati;
}

/** Read-only: runs the validator (optionally over a table subset) and reports the violation count. */
function validaDb(deps: AzioniInfraDeps, azione: Azione): number {
  const { validator, logger } = deps;
  if (validator === undefined) {
    logger.warn('AZIONE VALIDA_DB: servizio di validazione non disponibile — saltata');
    return 0;
  }
  const esito = validator.esegui(azione.tabelle);
  logger.info(`VALIDA_DB: ${esito.violazioni.length} violazioni — report ${esito.nome}`);
  return esito.violazioni.length;
}

function verificaEmailInviate(deps: AzioniInfraDeps, azione: Azione): number {
  const { bounces, logger } = deps;
  if (bounces === undefined) {
    logger.warn('AZIONE VERIFICA_EMAIL_INVIATE: servizio non disponibile — saltata');
    return 0;
  }
  const f: BounceFilters = {};
  if (azione.daTimestamp !== undefined) f.da = parseTimestampIt('daTimestamp', azione.daTimestamp);
  if (azione.aTimestamp !== undefined) f.a = parseTimestampIt('aTimestamp', azione.aTimestamp);
  if (azione.lookbackGiorni !== undefined) f.lookbackGiorni = azione.lookbackGiorni;
  if (azione.pattern !== undefined) {
    f.patterns = Array.isArray(azione.pattern) ? azione.pattern : [azione.pattern];
  }
  return bounces.riconcilia(f).riconciliati;
}

/**
 * The infra half of the azioni grammar: action types that touch Drive or run a
 * service, supplied to `eseguiAzioni` as `handlers` (the DB-only types stay
 * built in). Every handler is idempotent by construction — it computes the
 * delta between the configured state and the live one and writes only that —
 * so a resumed or re-run job repeats no work.
 */
export function creaHandlersInfra(deps: AzioniInfraDeps): Record<string, AzioneHandler> {
  return {
    AGGIORNA_PERMESSI: (azione, criteri) => aggiornaPermessi(deps, azione, criteri),
    RIALLINEA_PERMESSI_DA_CONF: (azione, criteri) => riallineaPermessiDaConf(deps, azione, criteri),
    REVOCA_PERMESSI: (azione, criteri) => revocaPermessi(deps, azione, criteri),
    RIDUCI_PERMESSI: (azione, criteri) => riduciPermessi(deps, azione, criteri),
    VALIDA_DB: (azione) => validaDb(deps, azione),
    VERIFICA_EMAIL_INVIATE: (azione) => verificaEmailInviate(deps, azione)
  };
}
