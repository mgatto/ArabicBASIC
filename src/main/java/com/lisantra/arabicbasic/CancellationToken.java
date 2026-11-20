package com.lisantra.arabicbasic;

/**
 * Cooperative cancellation for a running program. The interpreter calls {@link #throwIfCancelled()}
 * between statements and on every loop iteration, so another thread can stop a run (for example the
 * desktop app's Stop button) without killing the process.
 */
public final class CancellationToken {
  private volatile boolean cancelled;

  public void cancel() {
    cancelled = true;
  }

  public boolean isCancelled() {
    return cancelled;
  }

  /** @throws ExecutionCancelledException if {@link #cancel()} has been called */
  public void throwIfCancelled() {
    if (cancelled) {
      throw new ExecutionCancelledException();
    }
  }
}
