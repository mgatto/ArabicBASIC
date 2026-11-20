#!/usr/bin/env python3
"""Runs the desktop app's self-test inside its real web view, once per window language.

    npm run selftest          (builds the self-test app first, then runs this)
    python3 scripts/selftest.py [path/to/arabicbasic-desktop]

The app is built with the `selftest` cargo feature and VITE_SELFTEST=1; it runs the checks in
ui/src/selftest.ts against a scratch folder made here, writes a report, and quits. This script
then checks what the app left on disk, and exits non-zero if anything failed.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_APP = HERE.parent / "src-tauri" / "target" / "debug" / ("arabicbasic-desktop.exe" if os.name == "nt" else "arabicbasic-desktop")
TIMEOUT_SECONDS = 180


def make_folder(root: Path) -> Path:
    folder = root / "work"
    (folder / "sub").mkdir(parents=True)
    (folder / "hello.bas").write_text("اطبع ١\n", encoding="utf-8")
    (folder / "مرحبا.bas").write_text('اطبع "مرحبا"\n', encoding="utf-8")
    (folder / "sub" / "inner.bas").write_text("اطبع ٣ + ٤\n", encoding="utf-8")
    (folder / "notes.txt").write_text("not a program\n", encoding="utf-8")
    (folder / ".hidden.bas").write_text("اطبع ٠\n", encoding="utf-8")
    (root / "outside.txt").write_text("secret\n", encoding="utf-8")
    return folder


def run(app: Path, language: str) -> bool:
    with tempfile.TemporaryDirectory(prefix="arabicbasic-selftest-") as scratch:
        root = Path(scratch)
        folder = make_folder(root)
        report = root / "report.json"
        env = dict(
            os.environ,
            ARABICBASIC_SELFTEST_OUT=str(report),
            ARABICBASIC_SELFTEST_LANG=language,
            ARABICBASIC_SELFTEST_FOLDER=str(folder),
        )
        process = subprocess.Popen([str(app)], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        deadline = time.time() + TIMEOUT_SECONDS
        while time.time() < deadline and process.poll() is None:
            time.sleep(0.5)
        timed_out = process.poll() is None
        if timed_out:
            process.kill()
        output = process.stdout.read().decode("utf-8", "replace")

        print(f"--- window language: {language}")
        if timed_out or not report.exists():
            print("FAIL: the app did not report" + (" (timed out)" if timed_out else ""))
            print(output[-2000:])
            return False

        data = json.loads(report.read_text(encoding="utf-8"))
        ok = bool(data["done"])
        for result in data["results"]:
            mark = "ok  " if result["ok"] else "FAIL"
            detail = f" -- {result['detail']}" if result.get("detail") else ""
            print(f"{mark} {result['name']}{detail}")

        # what the app wrote to disk, and what it must not have written
        saved = (folder / "مرحبا.bas").read_text(encoding="utf-8")
        if not saved.startswith("// معدّل\n"):
            print(f"FAIL: the saved file holds {saved!r}")
            ok = False
        if (root / "escaped.bas").exists():
            print("FAIL: the app wrote a file outside the folder")
            ok = False
        if (root / "outside.txt").read_text(encoding="utf-8") != "secret\n":
            print("FAIL: a file outside the folder was changed")
            ok = False
        return ok


def main() -> int:
    app = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_APP
    if not app.exists():
        print(f"no app at {app}: run `npm run selftest:build` in desktop/", file=sys.stderr)
        return 2
    results = [run(app, language) for language in ("ar", "en")]
    print("self-test passed" if all(results) else "self-test FAILED")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
