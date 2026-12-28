/**
 * Piano di lavoro -> "Documento del 15 maggio": the May document copies the
 * class plan's tables (`{{TABELLA_DOC:<label>}}`, labels as in
 * `FILE ESEMPIO/.../MODELLO DOC 15 MAGGIO - scientifico.docx`).
 */
import { avviaGenerazioneDataDriven } from '../../src/config/Bootstrap';
import { scuola, scuolaTables, confDoc, NOW, type Scuola } from './helpers/scuola';

const ETICHETTE = [
  'Iniziative complementari e integrative',
  'Metodologie didattiche',
  'Strumenti, sussidi e spazi utilizzati',
  'Tipologia delle prove di verifica'
];

const OTTOBRE = new Date('2025-10-15T09:00:00Z');

/** Markers of the split-class template: each table once per sub-class address. */
const marcatoreArticolato = (etichetta: string, sottoClasse: number): string =>
  `{{TABELLA_DOC:${etichetta} ({{focus.classe.articolazione.sottoClassi.${sottoClasse}.indirizzo.nome}})}}`;

/** A split class has one plan and one May document, both for the whole class. */
function mondo(): Scuola {
  const tables = scuolaTables();
  tables.CONF_DOC = [
    confDoc('PIANO_LAVORO'),
    confDoc('DOC_15', {
      MODELLI:
        '[{"condizione":"{{focus.classe.isParent}}","templateId":"tmpl_DOC_15_ARTICOLATE"},{"templateId":"tmpl_DOC_15"}]',
      PARAMETRI: '{"tabelleDaDoc":"PIANO_LAVORO"}'
    })
  ];
  const s = scuola(tables);
  s.docs.markers.set(
    'tmpl_DOC_15',
    ETICHETTE.map((etichetta) => `{{TABELLA_DOC:${etichetta}}}`)
  );
  s.docs.markers.set(
    'tmpl_DOC_15_ARTICOLATE',
    ETICHETTE.flatMap((etichetta) => [0, 1].map((i) => marcatoreArticolato(etichetta, i)))
  );
  return s;
}

const genera = (s: Scuola, id: string, now: Date = NOW) =>
  avviaGenerazioneDataDriven(s.container(now), id, s.runner.service);

const documento = (s: Scuola, idGen: string, classe: string): string =>
  String(s.rows('LOG_DOCS').find((d) => d.ID_GEN === idGen && d.CLASSI === classe)!.ID);

/** Tables copied into the class' May document. */
function copiate(s: Scuola, classe: string): Array<[label: string, source: string]> {
  const fileId = documento(s, 'DOC_15', classe);
  return s.docs.copiate.filter((c) => c.fileId === fileId).map((c) => [c.label, c.sourceDocId]);
}

test('a class gets the four tables of its own plan and no leftover marker', () => {
  const s = mondo();
  genera(s, 'PIANO_LAVORO', OTTOBRE);
  genera(s, 'DOC_15');

  const piano = documento(s, 'PIANO_LAVORO', '5A');
  expect(copiate(s, '5A')).toEqual(ETICHETTE.map((e) => [e, piano]));
  expect(s.docs.rimossi.filter((r) => r.fileId === documento(s, 'DOC_15', '5A'))).toHaveLength(4);
});

test('a split class imports each table once per address, from its single plan', () => {
  const s = mondo();
  genera(s, 'PIANO_LAVORO', OTTOBRE);
  genera(s, 'DOC_15');

  const piano = documento(s, 'PIANO_LAVORO', '5B');
  expect(copiate(s, '5B')).toEqual(
    ETICHETTE.flatMap((e) => [
      [`${e} (Scientifico)`, piano],
      [`${e} (Scienze applicate)`, piano]
    ])
  );
  // The literal marker (placeholder included) is what gets removed.
  const rimossi = s.docs.rimossi.filter((r) => r.fileId === documento(s, 'DOC_15', '5B'));
  expect(rimossi).toHaveLength(8);
  expect(rimossi[0]!.marker).toBe(marcatoreArticolato(ETICHETTE[0]!, 0));
});

test('no plan yet: the May document is still generated, without tables', () => {
  const s = mondo();
  expect(genera(s, 'DOC_15')).toMatchObject({ success: true, totale: 2 });
  expect(s.docs.copiate).toEqual([]);
  expect(s.docs.rimossi).toHaveLength(12);
});
