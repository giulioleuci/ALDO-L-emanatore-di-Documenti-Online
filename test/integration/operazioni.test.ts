/** "VALIDAZIONE DATABASE", "BLOCCA DOCUMENTI" and "ESEGUI AZIONI" after a generation run. */
import {
  avviaGenerazioneDataDriven,
  avviaBloccoDocumenti,
  avviaValidazioneDatabase,
  avviaAzioniDataDriven,
  elencoAzioniAttive
} from '../../src/config/Bootstrap';
import { scuola, scuolaTables, confDoc, type Scuola } from './helpers/scuola';

function mondo(gestione = 'ARTICOLATA'): Scuola {
  const tables = scuolaTables();
  tables.CONF_DOC = [confDoc('VERBALE', { GESTIONE_ARTICOLAZIONE: gestione })];
  const azione = (ID: string, ATTIVO: boolean) => ({
    ID,
    TIPO: ID,
    ASSE: 'CLASSE',
    CONDIZIONE: '',
    ATTIVO,
    AZIONI:
      '[{"tipo":"AGGIORNA_STATO_DOC","stato":"ARCHIVIATO","criteri":{"CLASSI":"{{focus.classe.nome}}"}}]',
    PERIODICITA: ''
  });
  tables.CONF_AZIONI = [azione('ARCHIVIA', true), azione('SPENTA', false)];
  const s = scuola(tables);
  avviaGenerazioneDataDriven(s.container(), 'VERBALE', s.runner.service);
  return s;
}

test.each([
  ['ARTICOLATA', ['5A', '5B-LSO', '5B-LSS']],
  ['COMPLETA', ['5A', '5B']]
])('ESEGUI AZIONI follows the articulation of the %s documents', (gestione, classi) => {
  const s = mondo(gestione);
  const c = s.container();
  expect(elencoAzioniAttive(c).map((a) => a.id)).toEqual(['ARCHIVIA']);
  expect(() => avviaAzioniDataDriven(c, ['SPENTA'], s.runner.service)).toThrow(/non è attiva/);

  avviaAzioniDataDriven(c, ['ARCHIVIA'], s.runner.service);

  expect(s.rows('LOG_DOCS').map((d) => [d.CLASSI, d.STATO])).toEqual(
    classi.map((classe) => [classe, 'ARCHIVIATO'])
  );
});

test('a partner iteration never applies its roster to the documents of the whole class', () => {
  const s = mondo('COMPLETA');
  s.db.table('CONF_AZIONI').insert({
    ID: 'COORD',
    TIPO: 'COORD',
    ASSE: 'CLASSE',
    CONDIZIONE: '',
    ATTIVO: true,
    AZIONI:
      '[{"tipo":"AGGIORNA_PERMESSI","target":"VERBALE","ruolo":"COORDINATORI","permesso":"SCRITTURA"}]',
    PERIODICITA: ''
  });
  s.drive.permissions.length = 0;

  avviaAzioniDataDriven(s.container(), ['COORD'], s.runner.service);

  // 2 documents x the 3 coordinators of the whole classes; the partner iterations add nothing.
  expect(s.drive.permissions).toHaveLength(6);
});

test('BLOCCA DOCUMENTI downgrades writers, keeps the owner, and is re-runnable', () => {
  const s = mondo();
  for (const { ID } of s.rows('LOG_DOCS')) {
    s.drive.permissionsPerFile.set(String(ID), [
      { id: `o_${String(ID)}`, role: 'owner' },
      { id: `w_${String(ID)}`, role: 'writer' }
    ] as never);
  }
  const c = s.container();

  expect(avviaBloccoDocumenti(c)).toMatchObject({
    totaleDocumenti: 3,
    permessiDeclassati: 3,
    falliti: []
  });
  expect(s.drive.roleChanges.every((r) => r.role === 'reader')).toBe(true);
  expect(avviaBloccoDocumenti(c).permessiDeclassati).toBe(0);
});

test('VALIDAZIONE DATABASE accepts the split school and reports a broken student row', () => {
  const s = mondo();
  const pulito = avviaValidazioneDatabase(s.container()).violazioni;

  s.db.table('ALUNNI').insert({ EMAIL: 'x@s.it', COGNOMENOME: 'X', CLASSE: '9Z', ATTIVO: true });
  const nuove = avviaValidazioneDatabase(s.container()).violazioni;

  expect(pulito.filter((v) => ['CLASSI', 'ALUNNI'].includes(v.tabella))).toEqual([]);
  expect(nuove).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ tabella: 'ALUNNI', campo: 'CLASSE', valore: '9Z' })
    ])
  );
});

test('a substitute appointed after generation gets the carenze column of that split class only', () => {
  const tables = scuolaTables();
  tables.DOCENTI!.push({ ...tables.DOCENTI![0]!, EMAIL: 'sup@s.it', COGNOME: 'SUP' });
  tables.CONF_DOC = [
    confDoc('SEGNALAZIONI', {
      FORMATO: 'GSHEET',
      GESTIONE_ARTICOLAZIONE: 'ARTICOLATA',
      PARAMETRI: '{"aggiungiMaterieConPermessi":true,"sheetName":"CLASSE"}',
      PERMESSI: '{"file":[{"ruolo":"CDC","permesso":"SCRITTURA"}]}'
    })
  ];
  tables.CONF_AZIONI = [
    {
      ID: 'RIALLINEA',
      TIPO: 'RIALLINEA',
      ASSE: 'CLASSE',
      CONDIZIONE: '',
      ATTIVO: true,
      AZIONI:
        '[{"tipo":"RIALLINEA_PERMESSI_DA_CONF","target":"SEGNALAZIONI","criteri":{"CLASSI":"{{focus.classe.nome}}"}}]',
      PERIODICITA: ''
    }
  ];
  const s = scuola(tables);
  avviaGenerazioneDataDriven(s.container(), 'SEGNALAZIONI', s.runner.service);
  const editoriFisi = (classe: string) => {
    const fileId = String(s.rows('LOG_DOCS').find((d) => d.CLASSI === classe)!.ID);
    return s.sheets.protezioni
      .get(fileId)!
      .find((p) => p.description?.startsWith('Colonna materia FISI'))!.editors!.users;
  };

  s.db.table('SUPPLENZE').insert({
    TITOLARE: 'fisb@s.it',
    SUPPLENTE: 'sup@s.it',
    DAL: '2026-05-01',
    AL: '2026-05-31',
    CLASSI: '5B-LSS',
    MATERIE: 'FISI'
  });
  avviaAzioniDataDriven(s.container(), ['RIALLINEA'], s.runner.service);

  expect(editoriFisi('5B-LSS')).toEqual(expect.arrayContaining(['sup@s.it', 'fisb@s.it']));
  expect(editoriFisi('5B-LSO')).not.toContain('sup@s.it');
});
