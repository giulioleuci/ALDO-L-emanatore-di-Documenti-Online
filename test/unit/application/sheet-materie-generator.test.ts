import { SheetMaterieGeneratorStrategy } from '../../../src/application/strategies/SheetMaterieGeneratorStrategy';
import { SheetMaterieConPermessiGeneratorStrategy } from '../../../src/application/strategies/SheetMaterieConPermessiGeneratorStrategy';
import { RisolutoreRuoliService } from '../../../src/application/services/RisolutoreRuoliService';
import { MateriaRepository } from '../../../src/infrastructure/repositories/MateriaRepository';
import {
  composeContextBuilder,
  composeRisolutoreRuoli,
  composeRisolutoreRuoliDependencies
} from '../../../src/config/ApplicationComposition';
import { recipe } from '../../../src/application/context-engine/Recipe';
import { ConfigurazioneDocumento } from '../../../src/domain/entities/ConfigurazioneDocumento';
import { ConfigurationError } from '../../../src/domain/errors/DomainError';
import { FakeTemplateEngine } from '../../fakes/FakeTemplateEngine';
import { FakeDatabase } from '../../fakes/FakeDatabase';
import { fixtureTables } from '../../fixtures/tables';
import type { Cdu } from '../../../src/application/context-engine/Cdu';
import type { MaterieGroups } from '../../../src/application/strategies/SheetMaterieGeneratorStrategy';
import type { SubjectVM } from '../../../src/application/context-engine/mappers/subjectVmMapper';
import { GeneratoreAxis, GestioneSupplenti } from '../../../src/domain/value-objects/enums';

/** Minimal SubjectVM fixture for articolazione groups — only `sigla` matters to
 * buildGroups (headers/colors are resolved separately from MATERIE), other
 * fields are filled with harmless defaults to satisfy the interface. */
function subjectVm(sigla: string): SubjectVM {
  return {
    sigla,
    nome: sigla,
    nomeSintetico: sigla,
    colore1: '#000000',
    colore2: '#ffffff',
    isMateriaPrimaProva: false,
    isMateriaSecondaProva: false,
    principale: null,
    specificita: null,
    isITP: false,
    evoluzione: null
  };
}

class FakeSpreadsheetService {
  protectCalls: Array<{ range: string; description?: string; editors?: { users?: string[] } }> = [];
  constructor(
    private readonly sheets: SpreadsheetSheetInfo[],
    private readonly protectionError?: Error
  ) {}
  getSheetInfo(): SpreadsheetSheetInfo[] {
    return this.sheets;
  }
  protectedRanges: SpreadsheetProtectedRange[] = [];
  updates: SpreadsheetProtectionUpdate[] = [];
  getProtectedRanges(): SpreadsheetProtectedRange[] {
    return this.protectedRanges;
  }
  updateProtectedRanges(_id: string, updates: SpreadsheetProtectionUpdate[]) {
    this.updates.push(...updates);
    return { updatedCount: updates.length };
  }
  getRanges(): unknown[][] {
    throw new Error('not used by these strategies anymore (column placement is template-driven)');
  }
  updateRanges(): SpreadsheetUpdateResult {
    throw new Error('not used by these strategies anymore (column placement is template-driven)');
  }
  appendRows(): unknown {
    throw new Error('not used by these strategies');
  }
  formatRanges(): unknown {
    throw new Error('not used by these strategies');
  }
  createSheets(): unknown {
    throw new Error('not used by these strategies');
  }
  protectRanges(
    _id: string,
    requests: SpreadsheetProtectRequest | SpreadsheetProtectRequest[]
  ): SpreadsheetProtectResult {
    if (this.protectionError !== undefined) throw this.protectionError;
    const arr = Array.isArray(requests) ? requests : [requests];
    this.protectCalls.push(...arr);
    return {
      spreadsheetId: 'sheet1',
      protectedCount: arr.length,
      protectedRangeIds: arr.map((_, i) => i),
      replies: []
    };
  }
}

class RecordingRisolutoreRuoliService extends RisolutoreRuoliService {
  readonly subjectCduVariants: Cdu[] = [];
  readonly roleCalls: string[] = [];
  readonly calls: Array<Parameters<RisolutoreRuoliService['risolvi']>> = [];

  override risolvi(
    ...args: Parameters<RisolutoreRuoliService['risolvi']>
  ): ReturnType<RisolutoreRuoliService['risolvi']> {
    const [ruolo, cdu] = args;
    this.calls.push(args);
    this.roleCalls.push(ruolo);
    if (ruolo === 'DOCENTE_MATERIA') this.subjectCduVariants.push(cdu);
    return super.risolvi(...args);
  }
}

function sheetInfo(name = 'Sheet1', rowCount = 20, columnCount = 10): SpreadsheetSheetInfo[] {
  return [{ name, sheetId: 0, index: 0, hidden: false, gridProperties: { rowCount, columnCount } }];
}

function confDoc(
  _generatore: string,
  parametri: Record<string, unknown> | null = null,
  permessi: Record<string, unknown> | null = null
): ConfigurazioneDocumento {
  return ConfigurazioneDocumento.fromData({
    ID: 'CD_MAT',
    TIPO: 'GRIGLIA',
    GENERATORE: GeneratoreAxis.CLASSE,
    CONDIZIONE: null,
    MODELLI: '{"templateId":"tmpl"}',
    FILE_NAME: 'x',
    PATH_OUT: 'x',
    DUPLICAZIONE: 'NEGATA',
    PERMESSI: permessi === null ? null : JSON.stringify(permessi),
    POST_PROCESSO: null,
    PARAMETRI: parametri === null ? null : JSON.stringify(parametri),
    GESTIONE_ARTICOLAZIONE: 'COMPLETA',
    FORMATO: 'GSHEET'
  });
}

/** Builds a realistic CDU through the shared teaching-assignment port. */
function buildCdu(db: FakeDatabase, classeId: string): Cdu {
  return composeContextBuilder(db).build(
    {
      target: classeId,
      tipoTarget: 'classe',
      now: new Date('2026-07-09'),
      configurazioneId: 'CD_MAT',
      tipoOperazione: 'GENERAZIONE_DOCUMENTO',
      esecuzioneId: 'e1'
    },
    recipe('CLASSE_COMPLETA')
  );
}

describe('SheetMaterieGeneratorStrategy (10 §9)', () => {
  test('places one dynamic_columns group entry per class subject, header = MATERIE.SINTESI, in sorted order', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE'));

    const context = templates.sheetContextFor('file_1');
    const groups = (context?.['focus'] as Cdu['focus']).classe?.sheet?.materieColonne.gruppi;
    expect(groups?.[0]?.colonne).toEqual([
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] },
      { sigla: 'MATE', header: 'Matematica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups?.[1]?.colonne).toEqual([]);
    expect(groups?.[2]?.colonne).toEqual([]);
  });

  test('CONF_DOC.PARAMETRI.sheetName selects the target sheet/tab', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo('Voti'));
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE', { sheetName: 'Voti' }));

    expect(templates.renderedSheets).toHaveLength(1);
    expect(templates.renderedSheets[0]?.sheetId).toBe('file_1');
    expect(templates.renderedSheets[0]?.sheetName).toBe('Voti');
  });

  test('renders the sheet exactly once — column expansion and generic substitution share a single processSheet call', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE'));

    expect(templates.renderedSheets).toHaveLength(1);
    const context = templates.sheetContextFor('file_1');
    const focus = context?.['focus'] as { classe?: { nome?: string } } | undefined;
    expect(focus?.classe?.nome).toBe('5A');
  });

  test('throws a ConfigurationError when the CDU has no focus.classe', () => {
    const db = new FakeDatabase(fixtureTables());
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine()
    );
    const cdu = {
      meta: {},
      focus: {},
      tech: {
        entita: {},
        servizi: [],
        pipeline: { statoCorrente: '', stepEseguiti: [], errori: [], logEsecuzione: [] }
      }
    } as unknown as Cdu;

    expect(() => strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE'))).toThrow(
      ConfigurationError
    );
  });

  test('throws a ConfigurationError when the configured sheet name does not exist', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo('Sheet1'));
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine()
    );

    expect(() =>
      strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE', { sheetName: 'Assente' }))
    ).toThrow(ConfigurationError);
  });

  test('articulated class: shared subjects first, then each partner group with its own label (10 §9)', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '1F');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE'));

    const groups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe?.sheet
      ?.materieColonne.gruppi!;
    expect(groups[0]!.colonne).toEqual([
      { sigla: 'MATE', header: 'Matematica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups[1]!.colonne).toEqual([
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups[1]!.label).toBe('1F-LSO');
    expect(groups[2]!.colonne).toEqual([
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups[2]!.label).toBe('1F-LSS');
  });

  test('a partner sheet has one group with its own subjects, without the sibling columns', () => {
    const db = new FakeDatabase(fixtureTables());
    const templates = new FakeTemplateEngine();
    new SheetMaterieGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo()),
      new MateriaRepository(db),
      templates
    ).render('file_1', buildCdu(db, '1F-LSO'), confDoc('SHEET_CON_MATERIE'));

    const groups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe?.sheet
      ?.materieColonne.gruppi!;
    expect(groups.map((g) => g.colonne.map((c) => c.sigla))).toEqual([['FISI', 'MATE'], [], []]);
  });

  test('articulated class exposes empty dynamic-column arrays when partner groups have no subjects', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '1F');
    cdu.focus.classe!.articolazione!.materieSeparatePrimo = [];
    cdu.focus.classe!.articolazione!.materieSeparateSecondo = [];
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo()),
      new MateriaRepository(db),
      templates
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE'));

    const groups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe?.sheet
      ?.materieColonne.gruppi!;
    expect(groups[0]!.colonne).toEqual([
      { sigla: 'MATE', header: 'Matematica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups[1]!.colonne).toEqual([]);
    expect(groups[2]!.colonne).toEqual([]);
    expect(groups[1]!.label).toBe('');
    expect(groups[2]!.label).toBe('');
  });
});

describe('SheetMaterieConPermessiGeneratorStrategy (10 §9)', () => {
  test('renders and protects one column per subject specificity using catalog SINTESI', () => {
    const tables = fixtureTables();
    tables.CLASSI!.push({
      ID: '5LAB',
      ANNO: 5,
      INDIRIZZO: 'SCIENTIFICO',
      ARTICOLAZIONE: null,
      RUOLI: null,
      ATTIVA: true,
      COORD: 'rossi@school.it',
      'LAB.GRUPPO_A': 'docente-a@school.it',
      'LAB.GRUPPO_B': 'docente-b@school.it'
    });
    tables.DOCENTI!.push(
      {
        EMAIL: 'docente-a@school.it',
        COGNOME: 'DOCENTE',
        NOME: 'A',
        GENERE: 'F',
        DIPART: 'SCIENTIFICO_DIP',
        ITP: false
      },
      {
        EMAIL: 'docente-b@school.it',
        COGNOME: 'DOCENTE',
        NOME: 'B',
        GENERE: 'M',
        DIPART: 'SCIENTIFICO_DIP',
        ITP: false
      }
    );
    const db = new FakeDatabase(tables);
    const cdu = buildCdu(db, '5LAB');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const roles = new RecordingRisolutoreRuoliService(composeRisolutoreRuoliDependencies(db));
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates,
      roles
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    const groups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe?.sheet
      ?.materieColonne.gruppi!;
    expect(groups[0]!.colonne.filter((item) => !item.isSpeciale)).toEqual([
      { sigla: 'LAB.GRUPPO_A', header: 'Lab A', isSpeciale: false, ruoli: [] },
      { sigla: 'LAB.GRUPPO_B', header: 'Lab B', isSpeciale: false, ruoli: [] }
    ]);
    expect(sheets.protectCalls.find((r) => r.range === 'Sheet1!B:B')?.editors?.users).toEqual(
      expect.arrayContaining(['docente-a@school.it'])
    );
    expect(sheets.protectCalls.find((r) => r.range === 'Sheet1!C:C')?.editors?.users).toEqual(
      expect.arrayContaining(['docente-b@school.it'])
    );
    expect(roles.subjectCduVariants.map((v) => v.meta.materiaCorrente)).toEqual(['LAB', 'LAB']);
    expect(sheets.protectCalls.map((c) => c.description)).toEqual(
      expect.arrayContaining([
        'Colonna materia LAB.GRUPPO_A (10 §9 v2 SPECIFICA)',
        'Colonna materia LAB.GRUPPO_B (10 §9 v2 SPECIFICA)'
      ])
    );
  });

  test('keeps MAIN and ITP teachers on one non-specific subject column', () => {
    const tables = fixtureTables();
    tables.CLASSI!.push({
      ID: '5LAB_KINDS',
      ANNO: 5,
      INDIRIZZO: 'SCIENTIFICO',
      ARTICOLAZIONE: null,
      RUOLI: null,
      ATTIVA: true,
      COORD: 'rossi@school.it',
      LAB: 'docente-main@school.it',
      'LAB.itp': 'docente-itp@school.it'
    });
    tables.DOCENTI!.push(
      {
        EMAIL: 'docente-main@school.it',
        COGNOME: 'DOCENTE',
        NOME: 'MAIN',
        GENERE: 'F',
        DIPART: 'SCIENTIFICO_DIP',
        ITP: false
      },
      {
        EMAIL: 'docente-itp@school.it',
        COGNOME: 'DOCENTE',
        NOME: 'ITP',
        GENERE: 'M',
        DIPART: 'SCIENTIFICO_DIP',
        ITP: true
      }
    );
    const db = new FakeDatabase(tables);
    const cdu = buildCdu(db, '5LAB_KINDS');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    expect(sheets.protectCalls.find((r) => r.range === 'Sheet1!B:B')?.editors?.users).toEqual(
      expect.arrayContaining(['docente-main@school.it', 'docente-itp@school.it'])
    );
  });

  test('a rejected protection fails the render, so the file is never shared', () => {
    const db = new FakeDatabase(fixtureTables());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo(), new Error('Utente non valido')),
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    expect(() =>
      strategy.render('file_1', buildCdu(db, '5A'), confDoc('SHEET_CON_MATERIE_E_PERMESSI'))
    ).toThrow('Utente non valido');
  });

  test('a class without coordinator fails the render', () => {
    const tables = fixtureTables();
    tables.CLASSI!.find((row) => row.ID === '5A')!.COORD = null;
    const db = new FakeDatabase(tables);
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo()),
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    expect(() =>
      strategy.render('file_1', buildCdu(db, '5A'), confDoc('SHEET_CON_MATERIE_E_PERMESSI'))
    ).toThrow(ConfigurationError);
  });

  test('protects each subject column for its resolved teacher(s) + the coordinator, skipping group-label columns', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const roles = new RecordingRisolutoreRuoliService(composeRisolutoreRuoliDependencies(db));
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates,
      roles
    );

    expect(Object.keys(cdu)).not.toContain('tech');
    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    expect(cdu.focus.classe?.sheet?.materieConPermessi.elenco.map((item) => item.sigla)).toEqual([
      'REL',
      'FISI',
      'MATE'
    ]);
    const renderedGroups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe
      ?.sheet?.materieColonne.gruppi!;
    expect(renderedGroups[0]!.colonne[0]).toMatchObject({
      sigla: 'REL',
      header: 'REL',
      isSpeciale: true,
      ruoli: ['IRC']
    });
    expect(roles.roleCalls).toContain('DOCENTI_IRC_ALT');
    // A=REL, then ordinary columns alphabetically: B=Fisica, C=Matematica.
    const colB = sheets.protectCalls.find((r) => r.range === 'Sheet1!B:B');
    const colC = sheets.protectCalls.find((r) => r.range === 'Sheet1!C:C');
    expect(colB?.editors?.users?.sort()).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(colC?.editors?.users?.sort()).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(roles.subjectCduVariants.map((variant) => variant.meta.materiaCorrente)).toEqual([
      'FISI',
      'MATE'
    ]);
    for (const variant of roles.subjectCduVariants) {
      expect(Object.getOwnPropertyDescriptor(variant, 'tech')).toMatchObject({
        enumerable: false,
        writable: true,
        configurable: true,
        value: cdu.tech
      });
      expect(JSON.stringify(variant)).not.toContain('tech');
    }
    expect(cdu.meta.materiaCorrente).toBeNull();
  });

  test('non tenta la protezione quando ogni editor di colonna è un principal sintetico', () => {
    const tables = fixtureTables();
    const classi = tables['CLASSI'] as Array<Record<string, unknown>>;
    const classe5A = classi.find((row) => row['ID'] === '5A')!;
    // Every source of editors for 5A's dynamic columns (coordinator, MATE, FISI, and the
    // IRC/ALT special column) resolves to the same synthetic principal, so every protection
    // request ends up all-synthetic and the strategy must skip all of them.
    classe5A['COORD'] = 'e2edocente1@onlinetest.aldo.local';
    classe5A['IRC'] = 'e2edocente1@onlinetest.aldo.local';
    classe5A['MATE'] = 'e2edocente1@onlinetest.aldo.local';
    classe5A['FISI'] = 'e2edocente1@onlinetest.aldo.local';
    (tables['DOCENTI'] as Array<Record<string, unknown>>).push({
      EMAIL: 'e2edocente1@onlinetest.aldo.local',
      COGNOME: 'SINTETICO',
      NOME: 'E2E',
      GENERE: 'M',
      DIPART: 'SCIENTIFICO_DIP',
      ITP: false
    });
    const db = new FakeDatabase(tables);
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const warn = jest.spyOn(LoggerService.prototype, 'warn');
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    expect(sheets.protectCalls).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('principal sintetici'));
  });

  test('protegge normalmente quando almeno un editor è reale', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    // 5A renders A=REL (special), B=Fisica, C=Matematica; the rest of the grid is coordinator-only.
    expect(sheets.protectCalls.map((c) => c.range)).toEqual([
      'Sheet1!D:J',
      'Sheet1!A:A',
      'Sheet1!B:B',
      'Sheet1!C:C'
    ]);
  });

  test('uses PERMESSI.regolaSupplente.file for protected ranges even when PARAMETRI conflicts', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const roles = new RecordingRisolutoreRuoliService(composeRisolutoreRuoliDependencies(db));
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      roles
    );

    strategy.render(
      'file_1',
      cdu,
      confDoc(
        'SHEET_CON_MATERIE_E_PERMESSI',
        {
          gestioneSupplenti: 'SOLO_TITOLARI'
        },
        {
          regolaSupplente: { file: 'SOLO_SUPPLENTI' }
        }
      )
    );

    const routed = roles.calls.filter(([role]) =>
      ['DOCENTE_MATERIA', 'DOCENTI_IRC_ALT'].includes(role)
    );
    expect(routed.map(([role]) => role)).toEqual([
      'DOCENTI_IRC_ALT',
      'DOCENTE_MATERIA',
      'DOCENTE_MATERIA'
    ]);
    expect(
      routed.every(([, , options]) => options?.regolaSupplente === GestioneSupplenti.SOLO_SUPPLENTI)
    ).toBe(true);
  });

  test('defaults protected-range routing to ENTRAMBI when PERMESSI.regolaSupplente is absent', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const roles = new RecordingRisolutoreRuoliService(composeRisolutoreRuoliDependencies(db));
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo()),
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      roles
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    const routed = roles.calls.filter(([role]) =>
      ['DOCENTE_MATERIA', 'DOCENTI_IRC_ALT'].includes(role)
    );
    expect(routed.map(([role]) => role)).toEqual([
      'DOCENTI_IRC_ALT',
      'DOCENTE_MATERIA',
      'DOCENTE_MATERIA'
    ]);
    expect(
      routed.every(([, , options]) => options?.regolaSupplente === GestioneSupplenti.ENTRAMBI)
    ).toBe(true);
  });

  test('a class with no CDC subjects gets every tab protected as a whole sheet', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    cdu.focus.classe!.consiglio?.elenco = [];
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    expect(sheets.protectCalls.map((c) => c.range)).toEqual(['Sheet1']);
  });

  test('articulated class: label columns are coordinator-only, partner-specific columns are protected by their own teacher', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '1F');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const templates = new FakeTemplateEngine();
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates,
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    // column layout order: A=REL/ALT, B=MATE (group1), C=label(1F-LSO, coordinator only),
    // D=FISI (group2), E=label(1F-LSS, coordinator only), F=FISI (group3)
    expect(sheets.protectCalls.map((r) => r.range).sort()).toEqual([
      'Sheet1!A:A',
      'Sheet1!B:B',
      'Sheet1!C:C',
      'Sheet1!D:D',
      'Sheet1!E:E',
      'Sheet1!F:F',
      'Sheet1!G:J'
    ]);
    expect(
      sheets.protectCalls.find((request) => request.range === 'Sheet1!C:C')?.editors?.users
    ).toEqual(['rossi@school.it']);
    const groups = (templates.sheetContextFor('file_1')?.['focus'] as Cdu['focus']).classe?.sheet
      ?.materieColonne.gruppi!;
    expect(groups[1]!.colonne).toEqual([
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
    ]);
    expect(groups[2]!.colonne).toEqual([
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
    ]);
    expect(
      sheets.protectCalls.find((request) => request.range === 'Sheet1!D:D')?.editors?.users?.sort()
    ).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(
      sheets.protectCalls.find((request) => request.range === 'Sheet1!F:F')?.editors?.users?.sort()
    ).toEqual(['rossi@school.it', 'verdi@school.it']);
  });

  test('fixed columns left of the subject columns are protected for the coordinator only', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '5A');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );
    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));
    const subjects = cdu.focus.classe!.sheet!.materieColonne.gruppi.flatMap((g) => g.colonne);
    const columns = subjects.map((item, i) => ({
      header: item.sigla,
      column: 9 + i,
      isLabel: false,
      item
    }));

    const requests = strategy.resolveColumnRequests(
      cdu,
      sheetInfo('Sheet1', 20, 8 + subjects.length),
      [{ sheetName: 'Sheet1', headerRow: 1, startColumn: 9, columns }],
      GestioneSupplenti.ENTRAMBI
    );

    expect(requests[0]).toMatchObject({ range: 'Sheet1!A:H' });
    expect(requests[0]!.editors?.users).toEqual(
      strategy['roles'].risolvi('COORDINATORI', cdu).map((e) => e.value)
    );
    expect(requests).toHaveLength(1 + subjects.length);
  });

  test('a subject shared by both articulated partners is rendered once with its shared ACL', () => {
    const tables = fixtureTables();
    const lss = tables.CLASSI!.find((row) => row.ID === '1F-LSS')!;
    lss.FISI = 'bianchi@school.it';
    const db = new FakeDatabase(tables);
    const cdu = buildCdu(db, '1F');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    expect(
      sheets.protectCalls.find((request) => request.range === 'Sheet1!C:C')?.editors?.users?.sort()
    ).toEqual(['rossi@school.it']);
  });

  test('attaches the rendered column groups onto focus.classe.sheet.materieColonne', () => {
    const db = new FakeDatabase(fixtureTables());
    const cdu = buildCdu(db, '1F');
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const strategy = new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      new FakeTemplateEngine(),
      composeRisolutoreRuoli(db)
    );

    strategy.render('file_1', cdu, confDoc('SHEET_CON_MATERIE_E_PERMESSI'));

    const gruppi = cdu.focus.classe!.sheet!.materieColonne.gruppi;
    expect(gruppi[0]!.colonne[0]).toMatchObject({ isSpeciale: true });
    expect(gruppi[1]!.label).toBe('1F-LSO');

    // Finding 3 fix: group2/group3 come from articolazione columns, which carry
    // `classeId` (partner class) internally -- confirm it (and `specificita`/`kind`,
    // never set here but part of the same leak) never reaches the printable
    // classe.sheet.materieColonne contract (02 §4.1 / Cdu.ts CduClasse['sheet']),
    // even though buildGroups()'s own internal return value legitimately carries it.
    const printableColumns = [...gruppi.flatMap((gruppo) => gruppo.colonne)];
    expect(printableColumns).toEqual([
      { sigla: 'REL', header: 'REL', isSpeciale: true, ruoli: ['IRC'] },
      { sigla: 'MATE', header: 'Matematica', isSpeciale: false, ruoli: [] },
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] },
      { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
    ]);
    for (const column of printableColumns) {
      expect(Object.keys(column).sort()).toEqual(['header', 'isSpeciale', 'ruoli', 'sigla']);
    }
    expect(JSON.stringify(cdu.focus.classe!.sheet)).not.toContain('classeId');
  });
});

describe('PARAMETRI.colonneScelte e protezione di tutti i fogli', () => {
  /** Tabs "A" and "B" carry materieColonne from different columns, "SCELTE" a chosen list; "CALCOLI" (hidden) has none. */
  function run(ids: unknown, classeId = '5A') {
    const tables = fixtureTables();
    const db = new FakeDatabase(tables);
    const sheets = new FakeSpreadsheetService(
      ['A', 'B', 'SCELTE', 'CALCOLI'].map((name, index) => ({
        ...sheetInfo(name, 20, 5)[0]!,
        sheetId: index,
        hidden: name === 'CALCOLI'
      }))
    );
    const templates = new FakeTemplateEngine();
    const cdu = buildCdu(db, classeId);
    templates.processSheet = () => {
      const sheet = cdu.focus.classe!.sheet!;
      const layout = (
        sheetName: string,
        startColumn: number,
        items: Array<{ header: string }>
      ) => ({
        sheetName,
        headerRow: 1,
        startColumn,
        columns: items.map((item, i) => ({
          header: item.header,
          column: startColumn + i,
          isLabel: false,
          item
        }))
      });
      const materie = sheet.materieColonne.gruppi[0]!.colonne;
      return [
        layout('A', 1, materie),
        layout('B', 2, materie),
        layout('SCELTE', 2, sheet.colonneScelte['assi'] ?? [])
      ];
    };
    const roles = composeRisolutoreRuoli(db);
    new SheetMaterieConPermessiGeneratorStrategy(
      sheets,
      new MateriaRepository(db),
      templates,
      roles
    ).render(
      'file_1',
      cdu,
      confDoc('SHEET_CON_MATERIE_E_PERMESSI', { colonneScelte: { assi: ids } })
    );
    const editors = (range: string) =>
      sheets.protectCalls
        .find((c) => c.range === range)
        ?.editors?.users?.slice()
        .sort();
    return { cdu, editors, ranges: sheets.protectCalls.map((c) => c.range) };
  }

  test('every tab gets its own ranges; a tab without subjects, even hidden, is protected whole', () => {
    const { ranges, editors } = run(['MATE', 'FISI']);
    expect(ranges).toEqual([
      ...['A!D:E', 'A!A:A', 'A!B:B', 'A!C:C'],
      ...['B!A:A', 'B!E:E', 'B!B:B', 'B!C:C', 'B!D:D'],
      ...['SCELTE!A:A', 'SCELTE!D:E', 'SCELTE!B:B', 'SCELTE!C:C'],
      'CALCOLI'
    ]);
    expect(editors('CALCOLI')).toEqual(['rossi@school.it']);
    expect(editors('A!D:E')).toEqual(['rossi@school.it']);
    expect(editors('B!C:C')).toEqual(['bianchi@school.it', 'rossi@school.it']);
  });

  test('colonneScelte keeps the configured order with the materieColonne item shape', () => {
    expect(run(['MATE', 'FISI']).cdu.focus.classe!.sheet!.colonneScelte).toEqual({
      assi: [
        { sigla: 'MATE', header: 'Matematica', isSpeciale: false, ruoli: [] },
        { sigla: 'FISI', header: 'Fisica', isSpeciale: false, ruoli: [] }
      ]
    });
  });

  test('a listed subject without teachers keeps its column, coordinator only, with a warning', () => {
    const warn = jest.spyOn(LoggerService.prototype, 'warn');
    const { editors } = run(['LAB', 'MATE']);
    expect(editors('SCELTE!B:B')).toEqual(['rossi@school.it']);
    expect(editors('SCELTE!C:C')).toEqual(['bianchi@school.it', 'rossi@school.it']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('nessun docente per LAB'));
  });

  test('a listed subject of an articulated class gets the teachers of every partner', () => {
    expect(run(['FISI'], '1F').editors('SCELTE!B:B')).toEqual([
      'bianchi@school.it',
      'rossi@school.it',
      'verdi@school.it'
    ]);
  });

  test('IRC is an ordinary column when listed', () => {
    expect(run(['IRC']).cdu.focus.classe!.sheet!.colonneScelte['assi']).toMatchObject([
      { sigla: 'IRC', isSpeciale: false }
    ]);
  });

  test.each([[['ZZZ']], [['MATE', 'MATE']], ['MATE'], [[1]]])(
    'rejects unknown, duplicate or malformed lists: %j',
    (ids) => {
      expect(() => run(ids)).toThrow(ConfigurationError);
    }
  );
});

describe('riallineaProtezioni', () => {
  /** Generates the sheet of `classeId`, stores its protections as Sheets would, then lets `cambia` alter assignments. */
  function genera(classeId: string, cambia: (classe: Record<string, unknown>) => void = () => {}) {
    const tables = fixtureTables();
    const sheets = new FakeSpreadsheetService(sheetInfo());
    const run = () => {
      const db = new FakeDatabase(tables);
      return {
        cdu: buildCdu(db, classeId),
        strategy: new SheetMaterieConPermessiGeneratorStrategy(
          sheets,
          new MateriaRepository(db),
          new FakeTemplateEngine(),
          composeRisolutoreRuoli(db)
        )
      };
    };
    const conf = confDoc('SHEET_CON_MATERIE_E_PERMESSI');
    const prima = run();
    prima.strategy.render('f', prima.cdu, conf);
    const col = (letters: string) => letters.charCodeAt(0) - 65;
    sheets.protectedRanges = sheets.protectCalls.map((call, id) => {
      const [from, to] = call.range.split('!')[1]!.split(':');
      return {
        id,
        range: { sheetId: 0, startColumnIndex: col(from!), endColumnIndex: col(to!) + 1 },
        description: call.description!,
        editors: call.editors!,
        sheetId: 0,
        sheetName: 'Sheet1',
        warningOnly: false
      };
    });
    const generate = sheets.protectCalls;
    sheets.protectCalls = [];
    cambia(tables.CLASSI!.find((row) => row.ID === classeId)!);
    const dopo = run();
    return {
      sheets,
      generate,
      riallinea: () => dopo.strategy.riallineaProtezioni('f', dopo.cdu, conf)
    };
  }

  test.each(['5A', '1F', '1F-LSO', '1F-LSS'])(
    'without changes resolves the same editors as the generation (%s)',
    (classeId) => {
      const { sheets, generate, riallinea } = genera(classeId);
      riallinea();
      expect(sheets.updates).toEqual(generate.map(({ editors }, id) => ({ id, editors })));
      expect(sheets.protectCalls).toEqual([]);
    }
  );

  test('a new subject teacher replaces the previous one, on that column only', () => {
    const { sheets, generate, riallinea } = genera('5A', (classe) => {
      classe.FISI = 'verdi@school.it';
    });
    riallinea();
    const changed = sheets.updates.filter(
      ({ id, editors }) => editors.users?.join() !== generate[id]!.editors?.users?.join()
    );
    expect(changed.map(({ id, editors }) => [generate[id]!.description, editors.users])).toEqual([
      ['Colonna materia FISI (10 §9 v2)', ['verdi@school.it', 'rossi@school.it']]
    ]);
  });

  test('a column left without protection becomes coordinator-only', () => {
    const { sheets, riallinea } = genera('5A');
    sheets.protectedRanges = sheets.protectedRanges.filter((p) => !p.description.includes('FISI'));
    riallinea();
    expect(sheets.protectCalls).toMatchObject([
      { range: 'Sheet1!B:B', editors: { users: ['rossi@school.it'] } }
    ]);
  });

  test.each<[string, (p: SpreadsheetProtectedRange) => SpreadsheetProtectedRange]>([
    ['missing', (p) => ({ ...p, description: 'manuale' })],
    [
      'in the old sigla-only format',
      (p) => ({ ...p, description: p.description.replace(' v2', '') })
    ],
    [
      'cut to some rows',
      (p) => ({ ...p, range: { ...(p.range as object), startRowIndex: 0, endRowIndex: 1 } })
    ]
  ])('protections %s are refused and nothing is written', (_caso, altera) => {
    const { sheets, riallinea } = genera('5A');
    sheets.protectedRanges = sheets.protectedRanges.map(altera);
    expect(riallinea).toThrow('protezioni ALDO assenti, superate o alterate (Sheet1)');
    expect(sheets.updates).toEqual([]);
    expect(sheets.protectCalls).toEqual([]);
  });

  test('the protection description carries specificity and partner class', () => {
    expect(genera('1F').generate.map((c) => c.description)).toEqual(
      expect.arrayContaining([
        'Colonna materia FISI [1F-LSO] (10 §9 v2)',
        'Colonna materia FISI [1F-LSS] (10 §9 v2)'
      ])
    );
  });
});

describe('PARAMETRI.escludiSostegno', () => {
  const classe = {
    isArticolata: false,
    consiglio: {
      elenco: [{ materie: [subjectVm('MATE'), subjectVm('SOS'), subjectVm('FISI')] }]
    }
  };
  const articolata = {
    isArticolata: true,
    articolazione: {
      sottoClassi: [{ nome: 'A' }, { nome: 'B' }],
      materieComuni: [subjectVm('MATE'), subjectVm('SOS')],
      materieSeparatePrimo: [subjectVm('SOS'), subjectVm('FISI')],
      materieSeparateSecondo: [subjectVm('SOS')]
    }
  };
  const siglie = (groups: MaterieGroups) =>
    [...groups.group1, ...groups.group2, ...groups.group3].map((c) => c.sigla);
  const base = () =>
    new SheetMaterieGeneratorStrategy(
      new FakeSpreadsheetService(sheetInfo()),
      new MateriaRepository(new FakeDatabase(fixtureTables())),
      new FakeTemplateEngine()
    ) as unknown as {
      buildGroups(c: unknown, escludiSostegno: boolean): MaterieGroups;
    };

  test('esclude SOS dai gruppi (non articolata e articolata) e lo mantiene con false', () => {
    expect(siglie(base().buildGroups(classe, true))).toEqual(['FISI', 'MATE']);
    expect(siglie(base().buildGroups(classe, false))).toEqual(['FISI', 'MATE', 'SOS']);
    expect(siglie(base().buildGroups(articolata, true))).toEqual(['MATE', 'FISI']);
    expect(siglie(base().buildGroups(articolata, false))).toEqual([
      'MATE',
      'SOS',
      'SOS',
      'FISI',
      'SOS'
    ]);
  });

  test('render: assente o true esclude SOS, false lo include', () => {
    const db = new FakeDatabase(fixtureTables());
    const run = (parametri: Record<string, unknown> | null) => {
      const templates = new FakeTemplateEngine();
      const strategy = new SheetMaterieGeneratorStrategy(
        new FakeSpreadsheetService(sheetInfo()),
        new MateriaRepository(db),
        templates
      );
      const cdu = buildCdu(db, '5A');
      const original = (strategy as unknown as { buildGroups: (...a: unknown[]) => MaterieGroups })
        .buildGroups;
      (strategy as unknown as { buildGroups: unknown }).buildGroups = (c: unknown, flag: boolean) =>
        original.call(strategy, classe, flag);
      strategy.render('f', cdu, confDoc('SHEET_CON_MATERIE', parametri));
      return (
        templates.sheetContextFor('f')?.['focus'] as Cdu['focus']
      ).classe?.sheet?.materieColonne.gruppi[0]?.colonne.map((c) => c.sigla);
    };
    expect(run(null)).toEqual(['FISI', 'MATE']);
    expect(run({ escludiSostegno: true })).toEqual(['FISI', 'MATE']);
    expect(run({ escludiSostegno: false })).toEqual(['FISI', 'MATE', 'SOS']);
  });
});
