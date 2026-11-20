package com.lisantra.arabicbasic;

/** Thrown when a run is stopped through its {@link CancellationToken}. */
public final class ExecutionCancelledException extends RuntimeException {
  public ExecutionCancelledException() {
    super("Execution cancelled");
  }
}
