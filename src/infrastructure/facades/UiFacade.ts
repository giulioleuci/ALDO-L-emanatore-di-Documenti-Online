import type { MenuVoce, IUiFacade } from '../../presentation/ports';

export class GasUiFacade implements IUiFacade {
  private readonly ui: LibUiService;
  private readonly logger: LoggerService;

  constructor(ui?: LibUiService, logger?: LoggerService) {
    this.ui = ui ?? ServiceFactory.getUiService();
    this.logger = logger ?? ServiceFactory.getLogger();
  }

  creaMenu(titolo: string, voci: MenuVoce[]): void {
    const menu = this.ui.createMenu(titolo);
    for (const voce of voci) menu.addItem(voce.etichetta, voce.funzione);
    menu.addToUi();
  }

  chiediInput(titolo: string, messaggio: string): string {
    return this.ui.prompt(titolo, messaggio).getResponseText().trim();
  }

  mostraMessaggio(titolo: string, messaggio: string): void {
    const normalized = messaggio.trim().toLowerCase();
    const safeMessage = PiiRedactor.redact(messaggio);
    if (normalized.startsWith('errore:')) {
      this.logger.error(safeMessage);
    } else if (normalized.includes('annullata')) {
      this.logger.warn(safeMessage);
    }
    this.ui.alert(titolo, messaggio);
  }
}
