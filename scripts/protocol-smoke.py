#!/usr/bin/env python3
"""Smoke test for `arabicbasic session` and `arabicbasic lsp` on a real process.

Usage: protocol-smoke.py COMMAND [ARG...]
  e.g. protocol-smoke.py target/arabicbasic
       protocol-smoke.py java -jar target/ArabicBASIC-0.8.1-jar-with-dependencies.jar

Speaks JSON-RPC 2.0 with Content-Length framing over the child's stdin/stdout, the same way the
desktop app does. Exits non-zero on the first failed check.
"""
import json
import subprocess
import sys
import threading
import queue

TIMEOUT = 30


class Peer:
    def __init__(self, argv):
        self.proc = subprocess.Popen(
            argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        self.messages = queue.Queue()
        self.next_id = 1
        threading.Thread(target=self._read, daemon=True).start()
        self.stderr = []
        threading.Thread(target=self._drain_stderr, daemon=True).start()

    def _drain_stderr(self):
        for line in self.proc.stderr:
            self.stderr.append(line.decode("utf-8", "replace"))

    def _read(self):
        out = self.proc.stdout
        while True:
            length = None
            while True:
                line = out.readline()
                if not line:
                    self.messages.put(None)
                    return
                line = line.strip()
                if not line:
                    break
                name, _, value = line.decode("ascii").partition(":")
                if name.lower() == "content-length":
                    length = int(value.strip())
            if length is None:
                continue
            body = out.read(length)
            self.messages.put(json.loads(body.decode("utf-8")))

    def send(self, message):
        body = json.dumps(message, ensure_ascii=False).encode("utf-8")
        self.proc.stdin.write(b"Content-Length: %d\r\n\r\n" % len(body) + body)
        self.proc.stdin.flush()

    def request(self, method, params=None):
        request_id = self.next_id
        self.next_id += 1
        message = {"jsonrpc": "2.0", "id": request_id, "method": method}
        if params is not None:
            message["params"] = params
        self.send(message)
        return request_id

    def notify(self, method, params=None):
        message = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            message["params"] = params
        self.send(message)

    def receive(self):
        try:
            message = self.messages.get(timeout=TIMEOUT)
        except queue.Empty:
            fail(self, "timed out waiting for a message")
        if message is None:
            fail(self, "the process closed its output")
        return message

    def response_to(self, request_id):
        """Collects notifications until the response to request_id arrives."""
        notifications = []
        while True:
            message = self.receive()
            if message.get("id") == request_id and "method" not in message:
                return message, notifications
            notifications.append(message)


def fail(peer, reason):
    sys.stderr.write("FAIL: %s\n" % reason)
    if peer is not None:
        sys.stderr.write("child stderr:\n%s\n" % "".join(peer.stderr))
        peer.proc.kill()
    sys.exit(1)


def check(peer, condition, reason):
    if not condition:
        fail(peer, reason)
    print("ok: %s" % reason)


def output_text(notifications):
    return "".join(
        n["params"]["text"] for n in notifications if n.get("method") == "session/output"
    )


def smoke_session(command):
    peer = Peer(command + ["session"])

    response, notes = peer.response_to(
        peer.request("session/run", {"source": 'اطبع "مرحبا"'})
    )
    check(peer, response["result"]["status"] == "ok", "session: run returns ok")
    check(peer, "مرحبا" in output_text(notes), "session: Arabic output round-trips")

    peer.response_to(peer.request("session/run", {"source": "صار ن = ٦"}))
    response, notes = peer.response_to(peer.request("session/run", {"source": "اطبع ن"}))
    check(peer, "٦" in output_text(notes), "session: variables persist between runs")

    response, notes = peer.response_to(peer.request("session/run", {"source": "اطبع س"}))
    errors = [n for n in notes if n.get("method") == "session/error"]
    check(
        peer,
        response["result"]["status"] == "error"
        and errors
        and errors[0]["params"]["range"]["line"] == 1,
        "session: runtime error carries a range",
    )

    request_id = peer.request("session/run", {"source": "ادخل أ\nاطبع أ + ١\n"})
    while True:
        message = peer.receive()
        if message.get("method") == "session/inputRequest":
            break
    peer.notify("session/input", {"text": "41"})
    response, notes = peer.response_to(request_id)
    check(peer, "٤٢" in output_text(notes), "session: INPUT round trip")

    request_id = peer.request("session/run", {"source": "ادخل أ\n", "name": "waiting.bas"})
    while True:
        message = peer.receive()
        if message.get("method") == "session/inputRequest":
            break
    rejected, _ = peer.response_to(peer.request("session/run", {"source": "اطبع ١"}))
    check(
        peer,
        rejected.get("error", {}).get("code") == -32600,
        "session: a second run while one is running is rejected",
    )
    rejected, _ = peer.response_to(peer.request("session/reset"))
    check(peer, "error" in rejected, "session: reset while running is rejected")
    peer.notify("session/input", {})
    response, notes = peer.response_to(request_id)
    check(
        peer,
        response["result"]["status"] == "error"
        and any(n.get("method") == "session/error" for n in notes),
        "session: end of input is reported as an error",
    )

    response, _ = peer.response_to(peer.request("session/reset"))
    check(peer, "error" not in response, "session: reset succeeds when idle")

    request_id = peer.request(
        "session/run", {"source": "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n"}
    )
    peer.notify("session/stop")
    response, _ = peer.response_to(request_id)
    check(peer, response["result"]["status"] == "cancelled", "session: stop ends a loop")

    peer.notify("session/exit")
    try:
        code = peer.proc.wait(timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        fail(peer, "session did not exit")
    check(peer, code == 0, "session: exits 0 after session/exit")


def smoke_session_debug(command):
    peer = Peer(command + ["session", "--debug", "--locale", "ar"])

    response, notes = peer.response_to(peer.request("session/run", {"source": "اطبع ١"}))
    check(
        peer,
        any(n.get("method") == "session/debug" for n in notes),
        "session --debug: traces arrive as debug notifications",
    )
    response, notes = peer.response_to(peer.request("session/run", {"source": "اطبع س"}))
    errors = [n for n in notes if n.get("method") == "session/error"]
    check(
        peer,
        errors and "السطر" in errors[0]["params"]["text"],
        "session --locale ar: messages are localized",
    )

    peer.notify("session/exit")
    try:
        code = peer.proc.wait(timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        fail(peer, "session did not exit")
    check(peer, code == 0, "session --debug: exits 0 after session/exit")


def wait_for_notification(peer, method):
    while True:
        message = peer.receive()
        if message.get("method") == method:
            return message


# What @codemirror/lsp-client sends in `initialize`. An editor's real payload carries types a bare
# `capabilities: {}` never does, and in a native image each one needs reflection metadata.
EDITOR_CAPABILITIES = {
    "general": {"markdown": {"parser": "marked"}},
    "textDocument": {
        "completion": {
            "completionItem": {
                "snippetSupport": True,
                "documentationFormat": ["plaintext", "markdown"],
                "insertReplaceSupport": False,
            },
            "completionList": {"itemDefaults": ["commitCharacters", "editRange", "insertTextFormat"]},
            "completionItemKind": {"valueSet": []},
            "contextSupport": True,
        },
        "hover": {"contentFormat": ["markdown", "plaintext"]},
        "formatting": {},
        "rename": {},
        "signatureHelp": {
            "contextSupport": True,
            "signatureInformation": {
                "documentationFormat": ["markdown", "plaintext"],
                "parameterInformation": {"labelOffsetSupport": True},
                "activeParameterSupport": True,
            },
        },
        "definition": {},
        "declaration": {},
        "implementation": {},
        "typeDefinition": {},
        "references": {},
        "diagnostic": {},
        "publishDiagnostics": {"versionSupport": True},
    },
    "window": {"showMessage": {}},
}


def initialize_params(locale):
    return {
        "processId": None,
        "clientInfo": {"name": "protocol-smoke", "version": "1"},
        "rootUri": None,
        "capabilities": EDITOR_CAPABILITIES,
        "locale": locale,
    }


def smoke_lsp(command):
    peer = Peer(command + ["lsp"])

    response, _ = peer.response_to(
        peer.request("initialize", initialize_params("en"))
    )
    capabilities = response["result"]["capabilities"]
    check(
        peer,
        response["result"]["serverInfo"]["name"] == "arabicbasic",
        "lsp: initialize returns server info",
    )
    check(
        peer,
        capabilities["textDocumentSync"] == {"openClose": True, "change": 1},
        "lsp: full document sync advertised",
    )
    check(
        peer,
        all(
            key in capabilities
            for key in (
                "completionProvider",
                "hoverProvider",
                "definitionProvider",
                "referencesProvider",
                "documentSymbolProvider",
                "semanticTokensProvider",
            )
        ),
        "lsp: features advertised",
    )

    peer.notify("initialized", {})
    uri = "file:///smoke.bas"
    document = {"uri": uri}
    peer.notify(
        "textDocument/didOpen",
        {
            "textDocument": {
                "uri": uri,
                "languageId": "arabicbasic",
                "version": 1,
                "text": "صار ن = ١\nدالة مربع(س) = س * س\nاطبع ن + ز\nاط\n",
            }
        },
    )

    published = wait_for_notification(peer, "textDocument/publishDiagnostics")["params"]
    check(peer, published["uri"] == uri and published["version"] == 1, "lsp: diagnostics published")
    messages = [d["message"] for d in published["diagnostics"]]
    check(
        peer,
        any("'ز'" in m for m in messages),
        "lsp: undefined name is reported (got %r)" % messages,
    )
    undefined = [d for d in published["diagnostics"] if "'ز'" in d["message"]][0]
    check(
        peer,
        undefined["range"] == {"start": {"line": 2, "character": 9}, "end": {"line": 2, "character": 10}}
        and undefined["severity"] == 2,
        "lsp: diagnostic has an exact range and warning severity",
    )

    response, _ = peer.response_to(
        peer.request(
            "textDocument/completion",
            {"textDocument": document, "position": {"line": 3, "character": 2}},
        )
    )
    result = response["result"]
    items = result["items"] if isinstance(result, dict) else result
    labels = [item["label"] for item in items]
    check(
        peer,
        "اطبع" in labels and "ن" in labels and "مربع" in labels,
        "lsp: completion offers keywords and names in scope",
    )

    response, _ = peer.response_to(
        peer.request(
            "textDocument/hover",
            {"textDocument": document, "position": {"line": 2, "character": 6}},
        )
    )
    check(
        peer,
        "`ن`" in response["result"]["contents"]["value"],
        "lsp: hover describes a variable",
    )

    response, _ = peer.response_to(
        peer.request(
            "textDocument/definition",
            {"textDocument": document, "position": {"line": 2, "character": 6}},
        )
    )
    check(
        peer,
        response["result"][0]["range"]["start"] == {"line": 0, "character": 4},
        "lsp: go to definition",
    )

    response, _ = peer.response_to(
        peer.request(
            "textDocument/references",
            {
                "textDocument": document,
                "position": {"line": 2, "character": 6},
                "context": {"includeDeclaration": True},
            },
        )
    )
    check(peer, len(response["result"]) == 2, "lsp: find references")

    response, _ = peer.response_to(
        peer.request("textDocument/documentSymbol", {"textDocument": document})
    )
    check(
        peer,
        [symbol["name"] for symbol in response["result"]] == ["ن", "مربع"],
        "lsp: document symbols",
    )

    response, _ = peer.response_to(
        peer.request("textDocument/semanticTokens/full", {"textDocument": document})
    )
    data = response["result"]["data"]
    check(peer, len(data) > 0 and len(data) % 5 == 0, "lsp: semantic tokens")

    peer.notify(
        "textDocument/didChange",
        {
            "textDocument": {"uri": uri, "version": 2},
            "contentChanges": [{"text": "صار ز = ١\nاطبع ز\n"}],
        },
    )
    published = wait_for_notification(peer, "textDocument/publishDiagnostics")["params"]
    check(peer, published["diagnostics"] == [], "lsp: fixing the text clears the diagnostics")

    unsupported, _ = peer.response_to(
        peer.request(
            "textDocument/rename",
            {"textDocument": document, "position": {"line": 0, "character": 4}, "newName": "ي"},
        )
    )
    check(peer, "error" in unsupported, "lsp: a request without a feature gets an error response")

    peer.response_to(peer.request("shutdown"))
    peer.notify("exit")
    try:
        code = peer.proc.wait(timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        fail(peer, "lsp did not exit")
    check(peer, code == 0, "lsp: exits 0 after shutdown and exit")


def smoke_lsp_arabic(command):
    peer = Peer(command + ["lsp"])

    peer.response_to(
        peer.request("initialize", initialize_params("ar"))
    )
    peer.notify(
        "textDocument/didOpen",
        {
            "textDocument": {
                "uri": "file:///arabic.bas",
                "languageId": "arabicbasic",
                "version": 1,
                "text": "اطبع س\n",
            }
        },
    )
    published = wait_for_notification(peer, "textDocument/publishDiagnostics")["params"]
    check(
        peer,
        published["diagnostics"] and "declared" not in published["diagnostics"][0]["message"],
        "lsp: the editor's language is used for messages",
    )

    peer.response_to(peer.request("shutdown"))
    peer.notify("exit")
    peer.proc.wait(timeout=TIMEOUT)


def main():
    if len(sys.argv) < 2:
        sys.stderr.write(__doc__)
        return 2
    # Arabic in the child's stderr must not crash the report on a console with a legacy code page.
    sys.stderr.reconfigure(errors="backslashreplace")
    # The checks print Arabic text; a Windows console would otherwise encode stdout as cp1252.
    sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    command = sys.argv[1:]
    smoke_session(command)
    smoke_session_debug(command)
    smoke_lsp(command)
    smoke_lsp_arabic(command)
    print("protocol smoke test passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
