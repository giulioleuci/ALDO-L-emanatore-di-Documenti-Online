/**
 * Presentation-layer UI port (15 §1-§4): menu construction, modal input and
 * alerts. The real facade goes through the GoogleApiWrapper UiService
 * (ServiceFactory) — never the native SpreadsheetApp/Browser globals.
 */
export interface MenuVoce {
  etichetta: string;
  funzione: string;
}

export interface IUiFacade {
  creaMenu(titolo: string, voci: MenuVoce[]): void;
  /** Modal input; returns the trimmed text, '' when cancelled or left empty (15 §4). */
  chiediInput(titolo: string, messaggio: string): string;
  mostraMessaggio(titolo: string, messaggio: string): void;
}
