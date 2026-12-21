import { ImportService } from '../../src/application/services/ImportService';
import { ConfigurazioneImport } from '../../src/domain/entities/ConfigurazioneImport';
import type { IConfigurazioneImportRepository } from '../../src/domain/repositories/IConfigurazioneImportRepository';

test.each([false, true])(
  'real campaign import preserves notifications on replay (chunked=%s)',
  (chunked) => {
    const rows: Record<string, unknown>[] = [];
    let source: Record<string, unknown>[] = [
      { STUDENTE: 'a', ID_RILEVAZIONE: 'NOV', PROGRESSIVO: 1, DATA: '2026-11-16', MAT: '4' },
      { STUDENTE: 'b', ID_RILEVAZIONE: 'NOV', PROGRESSIVO: 1, DATA: '2026-11-19', MAT: '5' }
    ];
    source.push(...Array.from({ length: 60 }, () => ({ ...source[0]! })));
    class CampaignSource extends SourceStrategy {
      protected _extractData(): Record<string, unknown>[] {
        return source;
      }
    }
    const engine = new ImportEngine(new LoggerService(), {}, {}, {
      tables: {
        CARENZE: {
          getAllRows: () => rows,
          insertRows: (batch: Record<string, unknown>[]) => rows.push(...batch),
          updateRowById: jest.fn(),
          deleteRowById: jest.fn()
        }
      },
      save: () => undefined
    } as unknown as DatabaseService);
    engine.registerCustomSource('CampaignSource', CampaignSource);
    // Keep the application recipe vocabulary, route its SheetById source to the controlled library strategy.
    engine.registerCustomSource('SheetById', CampaignSource);
    const conf = ConfigurazioneImport.fromData({
      ID: 'campaign',
      TARGET: 'CARENZE',
      ATTIVO: true,
      CONFIG: JSON.stringify({
        searchStrategy: 'FILE_SINGOLO',
        fileId: 'source',
        key: ['STUDENTE', 'ID_RILEVAZIONE'],
        conflictResolution: 'IGNORE',
        map: { ID_RILEVAZIONE: 'ID_RILEVAZIONE' }
      })
    });
    const service = new ImportService(
      engine,
      { findById: () => conf } as unknown as IConfigurazioneImportRepository,
      new LoggerService()
    );
    const run = () => {
      if (!chunked) return service.executeImport('campaign');
      const generator = service.executeImportChunked('campaign');
      let step = generator.next();
      while (!step.done) step = generator.next();
      return step.value;
    };
    expect(run().inseriti).toBe(2);
    expect(rows[0]).toMatchObject({ MAT: '4' });
    rows[0]!['NOTIFICATO'] = '2026-11-20';
    source = source.map((row) => ({ ...row, ID_RILEVAZIONE: ' NOV ' }));
    source.push({ ...source[0]! });
    expect(run().inseriti).toBe(0);
    source = [{ STUDENTE: 'a', ID_RILEVAZIONE: 'FEB', PROGRESSIVO: 2, MAT: '3' }];
    expect(run().inseriti).toBe(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ PROGRESSIVO: 1, NOTIFICATO: '2026-11-20' });
  }
);

test('map with only ID_RILEVAZIONE passes subject columns through; rows without subjects/ASSENZE are ghosts', () => {
  const rows: Record<string, unknown>[] = [];
  const source: Record<string, unknown>[] = [
    {
      STUDENTE: 'a',
      ID_RILEVAZIONE: 'NOV',
      PROGRESSIVO: 1,
      CLASSE: '1A',
      DATA: '2026-11-16',
      ASSENZE: false,
      MAT: 4,
      ITA: ''
    },
    {
      STUDENTE: 'b',
      ID_RILEVAZIONE: 'NOV',
      PROGRESSIVO: 1,
      CLASSE: '1A',
      DATA: '2026-11-16',
      ASSENZE: true,
      MAT: '',
      ITA: ''
    },
    {
      STUDENTE: 'c',
      ID_RILEVAZIONE: 'NOV',
      PROGRESSIVO: 1,
      CLASSE: '1A',
      DATA: '2026-11-16',
      ASSENZE: false,
      MAT: '',
      ITA: '',
      _N: 2
    }
  ];
  class Src extends SourceStrategy {
    protected _extractData(): Record<string, unknown>[] {
      return source;
    }
  }
  const engine = new ImportEngine(new LoggerService(), {}, {}, {
    tables: {
      CARENZE: {
        getAllRows: () => rows,
        insertRows: (batch: Record<string, unknown>[]) => rows.push(...batch),
        updateRowById: jest.fn(),
        deleteRowById: jest.fn()
      }
    },
    save: () => undefined
  } as unknown as DatabaseService);
  engine.registerCustomSource('SheetById', Src);
  const conf = ConfigurazioneImport.fromData({
    ID: 'c',
    TARGET: 'CARENZE',
    ATTIVO: true,
    CONFIG: JSON.stringify({
      searchStrategy: 'FILE_SINGOLO',
      fileId: 'x',
      key: ['STUDENTE', 'ID_RILEVAZIONE'],
      conflictResolution: 'IGNORE',
      map: { ID_RILEVAZIONE: 'ID_RILEVAZIONE' }
    })
  });
  const result = new ImportService(
    engine,
    { findById: () => conf } as unknown as IConfigurazioneImportRepository,
    new LoggerService()
  ).executeImport('c');
  expect(result).toMatchObject({ inseriti: 2, ghost: 1 });
  expect(rows.map((r) => r['STUDENTE'])).toEqual(['a', 'b']);
  expect(rows[0]).toMatchObject({ MAT: 4 });
});

test.each([false, true])(
  'REL/ALT is routed to the student IRC/ALT column and ghost rows are dropped (chunked=%s)',
  (chunked) => {
    const rows: Record<string, unknown>[] = [];
    const base = { ID_RILEVAZIONE: 'DIC', PROGRESSIVO: 1, CLASSE: '1A', ASSENZE: false, MAT: '' };
    const source: Record<string, unknown>[] = [
      { ...base, STUDENTE: 'irc', 'REL/ALT': 'Insufficiente' },
      { ...base, STUDENTE: 'alt', 'REL/ALT': 'Scarso' },
      { ...base, STUDENTE: 'no', 'REL/ALT': 'Orfano' },
      { ...base, STUDENTE: 'vuoto', 'REL/ALT': '' },
      { ...base, STUDENTE: 'mat', MAT: '4', 'REL/ALT': '' }
    ];
    class Src extends SourceStrategy {
      protected _extractData(): Record<string, unknown>[] {
        return source;
      }
    }
    const engine = new ImportEngine(new LoggerService(), {}, {}, {
      tables: {
        CARENZE: {
          getAllRows: () => rows,
          insertRows: (batch: Record<string, unknown>[]) => rows.push(...batch),
          updateRowById: jest.fn(),
          deleteRowById: jest.fn()
        }
      },
      save: () => undefined
    } as unknown as DatabaseService);
    engine.registerCustomSource('SheetById', Src);
    const conf = ConfigurazioneImport.fromData({
      ID: 'dic',
      TARGET: 'CARENZE',
      ATTIVO: true,
      CONFIG: JSON.stringify({
        searchStrategy: 'FILE_SINGOLO',
        fileId: 'x',
        key: ['STUDENTE', 'ID_RILEVAZIONE'],
        conflictResolution: 'IGNORE',
        map: { ID_RILEVAZIONE: 'ID_RILEVAZIONE' }
      })
    });
    const religione: Record<string, string> = { irc: 'IRC', alt: 'ALT', no: 'NO', mat: 'IRC' };
    const service = new ImportService(
      engine,
      { findById: () => conf } as unknown as IConfigurazioneImportRepository,
      new LoggerService(),
      undefined,
      undefined,
      { findById: (email: string) => ({ religione: religione[email] }) } as never
    );
    let result;
    if (chunked) {
      const generator = service.executeImportChunked('dic');
      let step = generator.next();
      while (!step.done) step = generator.next();
      result = step.value;
    } else {
      result = service.executeImport('dic');
    }

    expect(result).toMatchObject({ inseriti: 3, ghost: 2 });
    const by = (email: string) => rows.find((r) => r['STUDENTE'] === email)!;
    expect(by('irc')).toMatchObject({ IRC: 'Insufficiente' });
    expect(by('alt')).toMatchObject({ ALT: 'Scarso' });
    expect(by('mat')).toMatchObject({ MAT: '4' });
    expect(rows.map((r) => r['STUDENTE'])).toEqual(['irc', 'alt', 'mat']);
    expect(rows.every((r) => !('REL/ALT' in r))).toBe(true);
  }
);
