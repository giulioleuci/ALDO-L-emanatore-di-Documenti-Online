// Ambient declarations for the globals exported by src/index.ts (see gas-webpack-plugin
// `autoGlobalExportsFiles`). GAS shares one global namespace across script files, so the
// readable src/entrypoints/*.ts call them by name without imports.

declare function initAldo(now?: Date, props?: unknown): unknown;
declare function creaJobRunner(): JobRunnerService;
declare function avviaRetryEmailDataDriven(
  container: unknown,
  runner: JobRunnerService,
  maxDurationMs?: number
): unknown;
declare function avviaGenerazioneDataDriven(
  container: unknown,
  configId: string,
  runner: JobRunnerService,
  maxDurationMs?: number
): unknown;
declare function avviaInvioNotificheDataDriven(
  container: unknown,
  patternId: string,
  runner: JobRunnerService,
  maxDurationMs?: number
): unknown;
declare function avviaImportazioneChunkedDataDriven(
  container: unknown,
  configId: string,
  runner: JobRunnerService,
  maxDurationMs?: number
): unknown;
declare function riprendiJobSospeso(
  container: unknown,
  runner: JobRunnerService,
  jobName?: string,
  maxDurationMs?: number
): unknown;
declare function costruisciMenu(ui: unknown): void;
declare function menuGenerazioneDocumenti(ui: unknown, avvia: (configId: string) => void): void;
declare function menuComunicazioniEmail(ui: unknown, avvia: (patternId: string) => void): void;
declare function menuImportazioni(ui: unknown, avvia: (configId: string) => void): void;
declare function avviaImportazioneDataDriven(container: unknown, configId: string): unknown;
declare function menuValidazioneDatabase(ui: unknown, esegui: () => string): void;
declare function avviaValidazioneDatabase(container: unknown): {
  violazioni: unknown[];
  spreadsheetId: string;
  nome: string;
};
declare function menuBloccaDocumenti(ui: unknown, esegui: () => string): void;
declare function avviaBloccoDocumenti(container: unknown): {
  totaleDocumenti: number;
  documentiModificati: number;
  permessiDeclassati: number;
  falliti: unknown[];
};
declare function menuEsecuzioneAzioni(
  ui: unknown,
  attive: Array<{ id: string; tipo: string }>,
  avvia: (azioneIds: string[]) => void
): void;
declare function elencoAzioniAttive(container: unknown): Array<{ id: string; tipo: string }>;
declare function avviaAzioniDataDriven(
  container: unknown,
  azioneIds: string[],
  runner: JobRunnerService,
  maxDurationMs?: number
): unknown;
declare const GasUiFacade: new () => unknown;
declare function menu_avvioGenerazioneChunked(configId: string): void;
declare function menu_avvioComunicazioniChunked(patternId: string): void;
declare function menu_avvioImportazioneChunked(configId: string): void;
declare function avviaGeneraEInviaPianiDataDriven(
  container: unknown,
  runner: JobRunnerService,
  maxDurationMs: number
): unknown;
