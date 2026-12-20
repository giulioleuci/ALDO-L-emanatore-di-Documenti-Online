import type { IPropertiesFacade } from '../../application/ports/IPropertiesFacade';

export class ScriptPropertiesFacade implements IPropertiesFacade {
  private readonly props: LibPropertiesService;

  constructor(props?: LibPropertiesService) {
    this.props = props ?? ServiceFactory.getPropertiesService();
  }

  get(key: string): string | null {
    return this.props.getProperty(key);
  }

  set(key: string, value: string): void {
    this.props.setProperty(key, value);
  }

  delete(key: string): void {
    this.props.deleteProperty(key);
  }

  setLarge(name: string, value: unknown): void {
    new QueuePersistenceHandler(name, this.props).saveResumeState(value);
  }

  getLarge(name: string): unknown {
    return new QueuePersistenceHandler(name, this.props).loadResumeState();
  }

  deleteLarge(name: string): void {
    new QueuePersistenceHandler(name, this.props).clearResumeState();
  }
}
