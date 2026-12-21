// Custom-menu entry points. This file remains readable in production as
// EntryPoints_Menu.gs.

/** Builds the MASTER spreadsheet's custom menu; no container is initialized here. */
function onOpen(): void {
  costruisciMenu(new GasUiFacade());
}

/** Prompts for a CONF_DOC.ID, then starts batch document generation. */
function menu_avvioGenerazioneDocumenti(): void {
  menuGenerazioneDocumenti(new GasUiFacade(), (configId) =>
    avviaGenerazioneDataDriven(
      initAldo(),
      configId,
      creaJobRunner(),
      (globalThis as { MAX_JOB_EXECUTION_TIME_MS?: number }).MAX_JOB_EXECUTION_TIME_MS
    )
  );
}

/** Prompts for a CONF_MAIL.ID, then starts a mass email send. */
function menu_avvioComunicazioniEmail(): void {
  menuComunicazioniEmail(new GasUiFacade(), (patternId) =>
    avviaInvioNotificheDataDriven(
      initAldo(),
      patternId,
      creaJobRunner(),
      (globalThis as { MAX_JOB_EXECUTION_TIME_MS?: number }).MAX_JOB_EXECUTION_TIME_MS
    )
  );
}

/** Prompts for a CONF_IMP.ID, then runs its synchronous import. */
function menu_avvioImportazioni(): void {
  menuImportazioni(new GasUiFacade(), (configId) =>
    avviaImportazioneDataDriven(initAldo(), configId)
  );
}

/** Validates the current year's database and writes the report sheet (Feature 2). */
function menu_validazioneDatabase(): void {
  menuValidazioneDatabase(new GasUiFacade(), () => {
    const esito = avviaValidazioneDatabase(initAldo());
    return esito.violazioni.length === 0
      ? `Nessun errore rilevato. Report: ${esito.nome}`
      : `${esito.violazioni.length} violazioni. Report: ${esito.nome}`;
  });
}

/** Downgrades every write permission on this year's documents to read (Feature 3). */
function menu_bloccaDocumenti(): void {
  menuBloccaDocumenti(new GasUiFacade(), () => {
    const esito = avviaBloccoDocumenti(initAldo());
    return (
      `Documenti elaborati: ${esito.totaleDocumenti}. ` +
      `Permessi declassati: ${esito.permessiDeclassati}. ` +
      `Errori: ${esito.falliti.length}.`
    );
  });
}

/** Lists the active CONF_AZIONI rows and runs the chosen one (or all of them). */
function menu_esecuzioneAzioni(): void {
  const container = initAldo();
  menuEsecuzioneAzioni(new GasUiFacade(), elencoAzioniAttive(container), (azioneIds) =>
    avviaAzioniDataDriven(
      container,
      azioneIds,
      creaJobRunner(),
      (globalThis as { MAX_JOB_EXECUTION_TIME_MS?: number }).MAX_JOB_EXECUTION_TIME_MS
    )
  );
}

Object.assign(globalThis, {
  onOpen,
  menu_avvioGenerazioneDocumenti,
  menu_avvioComunicazioniEmail,
  menu_avvioImportazioni,
  menu_validazioneDatabase,
  menu_bloccaDocumenti,
  menu_esecuzioneAzioni
});
