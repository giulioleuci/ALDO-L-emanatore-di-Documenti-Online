/**
 * A small school with one regular class (5A) and one split ("articolata") class
 * (5B = 5B-LSO + 5B-LSS), wired through the real composition root. Only the
 * Google services are faked: Drive, Gmail, Sheets, Docs, the importer's table
 * writes and the JobRunner clock.
 */
import { buildAldoContainer } from '../../../src/config/Bootstrap';
import {
  createCercaCartelleClasseStrategy,
  createCercaDocumentiStrategy
} from '../../../src/application/import/CustomSourceStrategies';
import { MasterSheetRepository } from '../../../src/infrastructure/repositories/MasterSheetRepository';
import type { ClasseRepository } from '../../../src/infrastructure/repositories/ClasseRepository';
import type { LogCartellaRepository } from '../../../src/infrastructure/repositories/LogCartellaRepository';
import type { LogDocumentoRepository } from '../../../src/infrastructure/repositories/LogDocumentoRepository';
import { ExpressionEngineFacade } from '../../../src/infrastructure/facades/ExpressionEngineFacade';
import type { Row } from '../../../src/application/ports/IDatabase';
import { COL_CONF_MAIL } from '../../../src/domain/schema';
import { FakeDatabase } from '../../fakes/FakeDatabase';
import { FakeDriveFacade } from '../../fakes/FakeDriveFacade';
import { FakeGmailFacade } from '../../fakes/FakeGmailFacade';
import { FakeTemplateEngine } from '../../fakes/FakeTemplateEngine';
import { FakeSpreadsheetReportFacade } from '../../fakes/FakeSpreadsheetReportFacade';
import { fixtureTables } from '../../fixtures/tables';

export const NOW = new Date('2026-05-02T09:00:00Z');

const docente = (nome: string, dipart: string): Row => ({
  EMAIL: `${nome}@s.it`,
  COGNOME: nome.toUpperCase(),
  NOME: 'X',
  GENERE: 'F',
  DIPART: dipart,
  ITP: false
});

const alunno = (nome: string, classe: string, religione: string): Row => ({
  EMAIL: `${nome}@s.it`,
  COGNOMENOME: `${nome.toUpperCase()} X`,
  CLASSE: classe,
  RELIGIONE: religione,
  ATTIVO: true,
  RIPETENTE: false,
  RAPPR_STUD: false,
  TUTOR_1: `gen.${nome}@f.it`,
  TUTOR_2: '',
  CURRICULUM: null
});

const classe = (id: string, extra: Row): Row => ({
  ID: id,
  ANNO: 5,
  ATTIVA: true,
  RUOLI: null,
  ARTICOLAZIONE: null,
  STORICO: '',
  IRC: 'irc@s.it',
  ALT: 'alt@s.it',
  ITA: 'ita@s.it',
  MATE: 'mate@s.it',
  ...extra
});

const art = (
  parent: string | null,
  partner: string | null,
  partners: string[] | null = null
): string => JSON.stringify({ parent, partner, partners });

export const confDoc = (ID: string, extra: Row = {}): Row => ({
  ID,
  TIPO: ID,
  NOME: ID,
  GENERATORE: 'CLASSE',
  FORMATO: 'GDOC',
  DUPLICAZIONE: 'NEGATA',
  GESTIONE_ARTICOLAZIONE: 'COMPLETA',
  CONDIZIONE: null,
  MODELLI: JSON.stringify({ templateId: `tmpl_${ID}` }),
  PATH_OUT: `${ID}/{{focus.classe.nome}}`,
  FILE_NAME: `${ID}_{{focus.classe.nome}}`,
  PERMESSI: null,
  PARAMETRI: null,
  POST_PROCESSO: null,
  REGISTRA_DOC: '{"classi":"{{focus.classe.nome}}","utenti":"","materie":""}',
  REGISTRA_FOLD: '{"classi":"{{focus.classe.nome}}"}',
  ...extra
});

export const confMail = (ID: string, PROCESSO: string, extra: Row = {}): Row => ({
  ID,
  OGGETTO: ID,
  PROCESSO,
  BOX_CFG: '[{"TIPO_BOX":"testo_dinamico","CONTENUTO":"<p>Testo.</p>"}]',
  TESTO_START: '',
  TESTO_END: '',
  RISPONDI_A: '',
  SUPPLENTI: 'SOLO_TITOLARI',
  NOREPLY: true,
  COLORE_HEADER: '',
  CONDIZIONE: null,
  POST_PROCESSO: null,
  [COL_CONF_MAIL.DUPLICAZIONE]: 'NEGATA',
  [COL_CONF_MAIL.GESTIONE_ARTICOLAZIONE]: 'COMPLETA',
  [COL_CONF_MAIL.ALLEGATI_STATICI]: '[]',
  ...extra
});

export function scuolaTables(): Record<string, Row[]> {
  const materia = (ID: string, NOME: string, extra: Row = {}): Row => ({
    ID,
    NOME,
    SINTESI: NOME,
    ESAME_CFG: null,
    ...extra
  });
  return {
    CLASSI: [
      classe('5A', { INDIRIZZO: 'LSO', COORD: 'ita@s.it', FISI: 'fisa@s.it' }),
      classe('5B', {
        INDIRIZZO: 'LSO',
        COORD: 'coordb@s.it',
        ITA: 'coordb@s.it',
        ARTICOLAZIONE: art(null, null, ['5B-LSO', '5B-LSS'])
      }),
      classe('5B-LSO', {
        INDIRIZZO: 'LSO',
        COORD: 'coordb@s.it',
        ITA: 'coordb@s.it',
        FISI: 'fisa@s.it',
        ARTICOLAZIONE: art('5B', '5B-LSS')
      }),
      classe('5B-LSS', {
        INDIRIZZO: 'LSS',
        COORD: 'coords@s.it',
        ITA: 'coordb@s.it',
        FISI: 'fisb@s.it',
        ARTICOLAZIONE: art('5B', '5B-LSO')
      })
    ],
    DOCENTI: [
      docente('ita', 'LET'),
      docente('coordb', 'LET'),
      docente('coords', 'LET'),
      docente('mate', 'SCI'),
      docente('fisa', 'SCI'),
      docente('fisb', 'SCI'),
      docente('irc', 'LET'),
      docente('alt', 'LET')
    ],
    ALUNNI: [
      alunno('anna', '5A', 'IRC'),
      alunno('bruno', '5A', 'ALT'),
      alunno('carla', '5B-LSO', 'IRC'),
      alunno('dario', '5B-LSO', 'NO'),
      alunno('elena', '5B-LSS', 'ALT'),
      alunno('fabio', '5B-LSS', 'IRC')
    ],
    MATERIE: [
      materia('ITA', 'Italiano'),
      materia('MATE', 'Matematica'),
      materia('FISI', 'Fisica'),
      materia('IRC', 'Religione', { IS_RELIGIONE_ALT: true }),
      materia('ALT', 'Alternativa', { IS_RELIGIONE_ALT: true })
    ],
    INDIRIZZI: [
      { ID: 'LSO', NOME: 'Scientifico', NOME_SINTETICO: 'Scientifico', TIPO: 'LICEO' },
      { ID: 'LSS', NOME: 'Scienze applicate', NOME_SINTETICO: 'Applicate', TIPO: 'LICEO' }
    ],
    DIPART: [
      { ID: 'SCI', NOME: 'Scientifico', CAPO: 'mate@s.it', MATERIE: 'MATE,FISI' },
      { ID: 'LET', NOME: 'Lettere', CAPO: 'ita@s.it', MATERIE: 'ITA' }
    ],
    MASTER: fixtureTables().MASTER!,
    CONF_DOC: [],
    CONF_MAIL: [],
    CONF_IMP: [],
    CONF_AZIONI: [],
    RUOLI: [],
    PIANI: [],
    CARENZE: [],
    PROGETTI: [],
    MOV_ALUNNI: [],
    ASL: [],
    SUPPLENZE: [],
    VARIAZIONI_CATTEDRA: [],
    LOG_DOCS: [],
    LOG_FOLD: [],
    LOG_MAIL: [],
    LOG_JOB: []
  };
}

interface Tab {
  name: string;
  values: unknown[][];
}

/** Sheets double: `files` holds what teachers typed; protections are recorded per file. */
class FakeSheets {
  files = new Map<string, Tab[]>();
  protezioni = new Map<string, SpreadsheetProtectRequest[]>();

  getProtectedRanges(id: string) {
    return (this.protezioni.get(id) ?? []).map((p, i) => {
      const [sheetName, cols] = p.range.split('!');
      const [from, to] = (cols ?? '')
        .split(':')
        .map((c) => [...c].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0));
      return {
        id: i,
        sheetName,
        description: p.description ?? '',
        range: from ? { startColumnIndex: from - 1, endColumnIndex: to } : {}
      };
    });
  }
  updateProtectedRanges(
    id: string,
    updates: Array<{ id: number; editors: { users: string[] } }>
  ): void {
    for (const u of updates) this.protezioni.get(id)![u.id]!.editors = u.editors;
  }
  private tabs(id: string): Tab[] {
    return this.files.get(id) ?? [{ name: 'CLASSE', values: [] }];
  }
  getSheetInfo(id: string) {
    return this.tabs(id).map(({ name, values }) => ({
      name,
      gridProperties: {
        rowCount: values.length || 40,
        columnCount: values[0]?.length ?? 20
      }
    }));
  }
  getRanges(id: string, range: string): unknown[][] {
    const [, name, from, to] = /^(.+)!A(\d+):[A-Z]+(\d+)$/.exec(range)!;
    const values = this.tabs(id).find((t) => t.name === name)?.values ?? [];
    return values.slice(Number(from) - 1, Number(to));
  }
  protectRanges(id: string, requests: SpreadsheetProtectRequest[]): void {
    this.protezioni.set(id, [...(this.protezioni.get(id) ?? []), ...requests]);
  }
}

/** Docs double: template id -> `{{TABELLA_DOC:...}}` paragraphs; records every table copy. */
class FakeDocs {
  markers = new Map<string, string[]>();
  copiate: Array<{ fileId: string; sourceDocId: string; label: string }> = [];
  rimossi: Array<{ fileId: string; marker: string }> = [];

  constructor(private readonly drive: FakeDriveFacade) {}

  scanDocumentStructure(fileId: string, prefixes: string[]) {
    const templateId = this.drive.copies.find((c) => c.fileId === fileId)?.templateId ?? '';
    const textMatches = (this.markers.get(templateId) ?? [])
      .filter((text) => prefixes.some((p) => text.includes(p)))
      .map((text) => ({ text }));
    return { textMatches };
  }
  copyTableToMarker(
    fileId: string,
    _marker: string,
    sourceDocId: string,
    ref: { label?: string; tableIndex?: number }
  ): void {
    this.copiate.push({ fileId, sourceDocId, label: ref.label ?? String(ref.tableIndex) });
  }
  document(fileId: string) {
    return {
      replaceText: (marker: string) => ({
        execute: () => {
          this.rimossi.push({ fileId, marker });
          return { success: true };
        }
      })
    };
  }
  openStandard() {
    return { saveAndClose: () => undefined };
  }
}

/** JobRunner double: runs the handler to completion, or stops after `maxSteps` yields and resumes later. */
class FakeRunner {
  maxSteps = Infinity;
  private sospeso: { type: string; state: unknown } | null = null;
  private handlers = new Map<string, JobHandler>();

  get service(): JobRunnerService {
    return this as unknown as JobRunnerService;
  }

  private registra(register: (queue: JobQueueLike) => void): void {
    register({
      registerJobHandler: (type: string, handler: JobHandler) => this.handlers.set(type, handler),
      setPurgeOnComplete: () => undefined
    });
  }

  private esegui(type: string, params: Record<string, unknown>): unknown {
    const generator = this.handlers.get(type)!(params);
    let step = generator.next();
    for (let i = 1; !step.done; i++) {
      if (i >= this.maxSteps) {
        // JSON round-trip, like the real ScriptProperties checkpoint.
        this.sospeso = { type, state: JSON.parse(JSON.stringify(step.value)) };
        return 'SOSPESO';
      }
      step = generator.next();
    }
    this.sospeso = null;
    return step.value;
  }

  run(
    _name: string,
    type: string,
    params: Record<string, unknown>,
    register: (queue: JobQueueLike) => void
  ): unknown {
    this.registra(register);
    return this.esegui(type, params);
  }

  resume(_name: string, register: (queue: JobQueueLike) => void): unknown {
    this.registra(register);
    if (this.sospeso === null) return null;
    return this.esegui(this.sospeso.type, { resumeState: this.sospeso.state });
  }
}
type JobHandler = (params: Record<string, unknown>) => Generator<unknown, unknown, void>;

export function scuola(tables: Record<string, Row[]> = scuolaTables()) {
  const db = new FakeDatabase(tables);
  const drive = new FakeDriveFacade();
  const gmail = new FakeGmailFacade();
  const templates = new FakeTemplateEngine();
  const sheets = new FakeSheets();
  const docs = new FakeDocs(drive);
  const report = new FakeSpreadsheetReportFacade();
  const logger = new LoggerService();
  const spreadsheets = sheets as unknown as SpreadsheetService;
  const driveService = {
    searchFiles: (query: string) => {
      const folder = /'(.+?)' in parents/.exec(query)?.[1];
      return drive.copies.filter((c) => c.folderId === folder).map((c) => ({ id: c.fileId }));
    },
    getFiles: (id: string) => ({
      id,
      mimeType: sheets.files.has(id)
        ? 'application/vnd.google-apps.spreadsheet'
        : 'application/vnd.google-apps.document'
    })
  } as unknown as DriveService;

  const rows = (name: string): Row[] => db.table(name).findAll();
  const importDb = {
    tables: new Proxy(
      {},
      {
        get: (_t, name: string) => ({
          getAllRows: () => rows(name),
          insertRows: (batch: Row[]) => batch.forEach((r) => db.tables[name]!.insertRow(r)),
          updateRowById: (id: string, row: Row) => db.tables[name]!.updateRowById(id, row),
          deleteRowById: () => undefined
        })
      }
    ),
    save: () => undefined
  } as unknown as DatabaseService;
  const importEngine = new ImportEngine(logger, driveService, spreadsheets, importDb);

  /** A fresh GAS execution over the same Drive/DB, at the given instant. */
  const container = (now: Date = NOW) => {
    const c = buildAldoContainer({
      db,
      master: new MasterSheetRepository(db),
      drive,
      gmail,
      templates,
      expressionEngine: new ExpressionEngineFacade(),
      importEngine,
      spreadsheets,
      documents: docs as unknown as DocumentService,
      report,
      now,
      logger,
      activeUser: { getEmail: () => 'preside@s.it' }
    });
    // Same registrations as initAldo().
    importEngine.registerCustomSource(
      'CERCA_CARTELLE_CLASSE',
      createCercaCartelleClasseStrategy(
        c.get<ClasseRepository>('classi'),
        c.get<LogCartellaRepository>('logCartelle'),
        driveService,
        spreadsheets
      )
    );
    importEngine.registerCustomSource(
      'CERCA_DOCUMENTI',
      createCercaDocumentiStrategy(
        c.get<LogDocumentoRepository>('logDocumenti'),
        spreadsheets,
        driveService
      )
    );
    return c;
  };

  return {
    db,
    drive,
    gmail,
    templates,
    sheets,
    docs,
    report,
    rows,
    container,
    runner: new FakeRunner()
  };
}

export type Scuola = ReturnType<typeof scuola>;
