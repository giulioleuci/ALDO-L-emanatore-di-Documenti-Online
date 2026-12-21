// User-editable examples — importazioni dati (CONF_IMP). Remains readable in
// production as EntryPoints_User_4_Import.gs (see EntryPoints_User_1_Doc.ts
// for the filename-ordinal note).

/** Example: start resumable CONF_IMP recipe "IMPORT_CARENZE_FEBBRAIO". */
function importaCarenzeFebbraioChunked(): void {
  menu_avvioImportazioneChunked('IMPORT_CARENZE_FEBBRAIO');
}

/** Example: start resumable CONF_IMP recipe "IMPORT_CARENZE_MARZO". */
function importaCarenzeMarzoChunked(): void {
  menu_avvioImportazioneChunked('IMPORT_CARENZE_MARZO');
}

/** Example: start resumable CONF_IMP recipe "IMPORT_FSL_FINEANNO". */
function importaFslFineAnnoChunked(): void {
  menu_avvioImportazioneChunked('IMPORT_FSL_FINEANNO');
}

/** Example: start resumable CONF_IMP recipe "DATI_FSL_ANNO_PRECEDENTE". */
function importaDatiFslAnnoPrecedenteChunked(): void {
  menu_avvioImportazioneChunked('DATI_FSL_ANNO_PRECEDENTE');
}

Object.assign(globalThis, {
  importaCarenzeFebbraioChunked,
  importaCarenzeMarzoChunked,
  importaFslFineAnnoChunked,
  importaDatiFslAnnoPrecedenteChunked
});
