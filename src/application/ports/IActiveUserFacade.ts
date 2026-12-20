/** Running-user identity port (11 §15). */
export interface IActiveUserFacade {
  getEmail(): string;
}
