/**
 * Report-writing port (Feature 2): creates a standalone spreadsheet in a Drive
 * folder and fills its default tab. Wraps GoogleApiWrapper's SpreadsheetService
 * (createSpreadsheet + updateRanges) behind an ALDO-owned interface — the same
 * pattern the online-test GasArtifactFactory already uses, lifted into
 * production infrastructure.
 */
export interface ISpreadsheetReportFacade {
  /** Creates `nome` inside `folderId`, writes `righe` starting at A1, returns the spreadsheet id. */
  creaReport(nome: string, folderId: string, righe: string[][]): string;
}
