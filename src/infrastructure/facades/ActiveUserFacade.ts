import type { IActiveUserFacade } from '../../application/ports/IActiveUserFacade';

export class SessionActiveUserFacade implements IActiveUserFacade {
  getEmail(): string {
    return ServiceFactory.getUserService().getActiveUserEmail();
  }
}
