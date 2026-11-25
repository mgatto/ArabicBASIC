package com.lisantra.arabicbasic;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.logging.Level;
import java.util.logging.Logger;

/** Two connected pairs of streams over a loopback socket: what a server and a client talk over. */
final class LoopbackConnection implements AutoCloseable {
  /* Tests end by closing sockets abruptly; keep the JSON-RPC library from logging that as an error.
   * The logger is held in a field so it is not garbage collected, which would reset its level. */
  private static final Logger JSONRPC_LOGGER = Logger.getLogger("org.eclipse.lsp4j.jsonrpc");

  static {
    JSONRPC_LOGGER.setLevel(Level.OFF);
  }

  private final Socket clientSocket;
  private final Socket serverSocket;

  LoopbackConnection() throws IOException {
    InetAddress loopback = InetAddress.getLoopbackAddress();
    try (ServerSocket listener = new ServerSocket(0, 1, loopback)) {
      clientSocket = new Socket(loopback, listener.getLocalPort());
      serverSocket = listener.accept();
    }
  }

  InputStream clientIn() throws IOException {
    return clientSocket.getInputStream();
  }

  OutputStream clientOut() throws IOException {
    return clientSocket.getOutputStream();
  }

  InputStream serverIn() throws IOException {
    return serverSocket.getInputStream();
  }

  OutputStream serverOut() throws IOException {
    return serverSocket.getOutputStream();
  }

  /** Closes the client side, which the server sees as end of input. */
  void closeClient() throws IOException {
    clientSocket.close();
  }

  @Override
  public void close() throws IOException {
    clientSocket.close();
    serverSocket.close();
  }
}
