/** "COMUNICAZIONI EMAIL" for every CONF_MAIL.PROCESSO, plus the scheduled retry. */
import {
  avviaInvioNotificheDataDriven,
  avviaRetryEmailDataDriven,
  avviaAzioniDataDriven
} from '../../src/config/Bootstrap';
import { COL_CONF_MAIL } from '../../src/domain/schema';
import { scuola, scuolaTables, confMail, type Scuola } from './helpers/scuola';

const TUTTI_GLI_ALUNNI = ['anna', 'bruno', 'carla', 'dario', 'elena', 'fabio'];

function mondo(processo: string, gestione = 'ARTICOLATA'): Scuola {
  const tables = scuolaTables();
  tables.CONF_MAIL = [
    confMail('M', processo, { [COL_CONF_MAIL.GESTIONE_ARTICOLAZIONE]: gestione })
  ];
  return scuola(tables);
}

const invia = (s: Scuola) => avviaInvioNotificheDataDriven(s.container(), 'M', s.runner.service);

/** Addressees of the sent mails, as local parts, sorted and deduplicated. */
const destinatari = (s: Scuola): string[] =>
  [...new Set(s.gmail.sent.flatMap((m) => m.to).map((e) => e.split('@')[0]!))].sort();

test.each([
  ['PER_COORDINATORE', 'ARTICOLATA', ['coordb', 'coords', 'ita']],
  ['PER_COORDINATORE', 'COMPLETA', ['coordb', 'ita']],
  ['PER_DOCENTE', 'ARTICOLATA', ['alt', 'coordb', 'fisa', 'fisb', 'irc', 'ita', 'mate']],
  ['PER_CDC', 'ARTICOLATA', ['alt', 'coordb', 'fisa', 'fisb', 'irc', 'ita', 'mate']],
  ['PER_ALUNNO', 'ARTICOLATA', TUTTI_GLI_ALUNNI],
  ['PER_GENITORI_ALUNNO', 'ARTICOLATA', TUTTI_GLI_ALUNNI.map((a) => `gen.${a}`)],
  ['PER_CAPO_DIPARTIMENTO', 'COMPLETA', ['ita', 'mate']],
  [
    'PER_DIPARTIMENTO',
    'COMPLETA',
    ['alt', 'coordb', 'coords', 'fisa', 'fisb', 'irc', 'ita', 'mate']
  ]
])('%s (%s) reaches exactly the right people', (processo, gestione, attesi) => {
  const s = mondo(processo, gestione);
  invia(s);
  expect(destinatari(s)).toEqual(attesi);

  const inviate = s.gmail.sent.length;
  invia(s); // DUPLICAZIONE=NEGATA
  expect(s.gmail.sent).toHaveLength(inviate);
});

test('a failed send is retried and only that recipient gets the mail again', () => {
  const s = mondo('PER_ALUNNO');
  s.gmail.failFor.add('elena@s.it');
  invia(s);
  expect(destinatari(s)).not.toContain('elena');
  expect(s.gmail.sent).toHaveLength(5);

  s.gmail.failFor.clear();
  avviaRetryEmailDataDriven(s.container(), s.runner.service);
  expect(s.gmail.sent).toHaveLength(6);
  expect(s.gmail.sent[5]!.to).toEqual(['elena@s.it']);
});

test('a bounced address is marked in LOG_MAIL and reported to who ran the check', () => {
  const s = mondo('PER_ALUNNO');
  s.db.table('CONF_AZIONI').insert({
    ID: 'RIMBALZI',
    TIPO: 'RIMBALZI',
    ASSE: 'SINGOLA',
    CONDIZIONE: '',
    ATTIVO: true,
    AZIONI: '[{"tipo":"VERIFICA_EMAIL_INVIATE"}]',
    PERIODICITA: ''
  });
  invia(s);
  s.gmail.bounces = [
    {
      id: 'ndr1',
      date: new Date(Date.now() + 60_000), // LOG_MAIL.DATA is wall-clock
      subject: 'Delivery Status Notification',
      body: 'Final-Recipient: rfc822; elena@s.it\nDiagnostic-Code: smtp; 550 5.1.1 unknown user'
    }
  ];

  avviaAzioniDataDriven(s.container(), ['RIMBALZI'], s.runner.service);

  expect(s.rows('LOG_MAIL').filter((r) => r.STATO === 'BOUNCED')).toHaveLength(1);
  expect(s.gmail.sent[s.gmail.sent.length - 1]!.to).toContain('preside@s.it');
  expect(s.gmail.sent[s.gmail.sent.length - 1]!.htmlBody).toContain('elena@s.it');
});
