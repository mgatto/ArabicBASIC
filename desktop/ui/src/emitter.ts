/** A minimal typed event emitter: handlers run in the order they were added. */
export class Emitter<T> {
  private handlers: Array<(value: T) => void> = [];

  /** @return a function that removes the handler again */
  on(handler: (value: T) => void): () => void {
    this.handlers.push(handler);
    return () => {
      this.handlers = this.handlers.filter((h) => h !== handler);
    };
  }

  emit(value: T): void {
    for (const handler of [...this.handlers]) {
      handler(value);
    }
  }
}
