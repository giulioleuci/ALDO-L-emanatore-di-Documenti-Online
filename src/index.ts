// ALDO core globals. Readable GAS entry points are compiled separately in
// production: Base, Menu and User. GAS shares one global namespace across all
// script files, so those small scripts call the values exposed below by name
// (their ambient signatures live in types/aldo-globals.d.ts).
import {
  initAldo,
  creaJobRunner,
  avviaGenerazioneDataDriven,
  avviaInvioNotificheDataDriven,
  avviaGeneraEInviaPianiDataDriven,
  avviaRetryEmailDataDriven,
  avviaImportazioneDataDriven,
  avviaImportazioneChunkedDataDriven,
  avviaValidazioneDatabase,
  avviaBloccoDocumenti,
  riprendiJobSospeso,
  avviaAzioniDataDriven,
  elencoAzioniAttive
} from './config/Bootstrap';
import {
  costruisciMenu,
  menuGenerazioneDocumenti,
  menuComunicazioniEmail,
  menuImportazioni,
  menuValidazioneDatabase,
  menuBloccaDocumenti,
  menuEsecuzioneAzioni
} from './presentation/Menu';
import { GasUiFacade } from './infrastructure/facades/UiFacade';

// ponytail: not `export {…}` + gas-webpack-plugin autoGlobalExports — Jest (test/unit/index.test.ts)
// has no plugin, so exports would not reach globalThis; switch only with a live GAS check.
Object.assign(globalThis, {
  initAldo,
  creaJobRunner,
  avviaGenerazioneDataDriven,
  avviaInvioNotificheDataDriven,
  avviaGeneraEInviaPianiDataDriven,
  avviaRetryEmailDataDriven,
  avviaImportazioneDataDriven,
  avviaImportazioneChunkedDataDriven,
  riprendiJobSospeso,
  costruisciMenu,
  menuGenerazioneDocumenti,
  menuComunicazioniEmail,
  menuImportazioni,
  avviaValidazioneDatabase,
  menuValidazioneDatabase,
  avviaBloccoDocumenti,
  menuBloccaDocumenti,
  avviaAzioniDataDriven,
  elencoAzioniAttive,
  menuEsecuzioneAzioni,
  GasUiFacade
});
