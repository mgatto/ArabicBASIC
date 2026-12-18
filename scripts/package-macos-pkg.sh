#!/bin/sh
# package-macos-pkg.sh -- build the macOS installer (.pkg) from native binaries.
#
#   scripts/package-macos-pkg.sh <version> <output.pkg> <binary> [<binary>...]
#
# Pass one binary per CPU architecture (e.g. arm64 and x86_64). With more than one,
# they are merged into a single universal binary with lipo. The package installs:
#   /usr/local/lib/arabicbasic/arabicbasic        the executable
#   /usr/local/bin/arabicbasic                    symlink, so `arabicbasic` works in Terminal
#   /usr/local/lib/arabicbasic/examples, docs     the sample programs and the user guide, when
#                                                 SHARE_DIR names the folder made by
#                                                 scripts/stage-docs.mjs (the program finds them
#                                                 beside its real path; see ShareDirectory.java)
#
# Signing is optional and controlled by environment variables (CI sets them from secrets):
#   APPLE_APP_SIGN_IDENTITY        "Developer ID Application: Name (TEAMID)"  (binary)
#   APPLE_INSTALLER_SIGN_IDENTITY  "Developer ID Installer: Name (TEAMID)"    (.pkg)
#   APPLE_ID, APPLE_TEAM_ID, APPLE_APP_PASSWORD   notarytool credentials (app-specific password)
#
# Without APPLE_APP_SIGN_IDENTITY the binary is ad-hoc signed ("codesign --sign -"). That gives
# a valid signature (required on Apple Silicon after lipo) but does NOT satisfy Gatekeeper: a
# downloaded unsigned .pkg needs right-click > Open the first time. Only a Developer ID
# signature plus notarization removes that prompt.
set -eu

if [ "$#" -lt 3 ]; then
    echo "usage: $0 <version> <output.pkg> <binary> [<binary>...]" >&2
    exit 2
fi

version=$1
out=$2
shift 2

for tool in pkgbuild codesign lipo; do
    command -v "$tool" >/dev/null || { echo "$0: $tool not found" >&2; exit 1; }
done
for bin in "$@"; do
    [ -f "$bin" ] || { echo "$0: binary not found: $bin" >&2; exit 1; }
done

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

root="$work/root"
mkdir -p "$root/usr/local/lib/arabicbasic" "$root/usr/local/bin"
exe="$root/usr/local/lib/arabicbasic/arabicbasic"

if [ "$#" -gt 1 ]; then
    lipo -create "$@" -output "$exe"
else
    cp "$1" "$exe"
fi
chmod 755 "$exe"
lipo -info "$exe"

# Re-sign unconditionally: lipo (and cp) invalidate the signature native-image applied.
if [ -n "${APPLE_APP_SIGN_IDENTITY:-}" ]; then
    codesign --force --options runtime --timestamp --sign "$APPLE_APP_SIGN_IDENTITY" "$exe"
else
    codesign --force --sign - "$exe"
fi
codesign --verify --verbose=2 "$exe"

if [ -n "${SHARE_DIR:-}" ]; then
    [ -f "$SHARE_DIR/docs/index.html" ] || { echo "$0: no staged user guide in $SHARE_DIR" >&2; exit 1; }
    [ -d "$SHARE_DIR/examples" ] || { echo "$0: no staged examples in $SHARE_DIR" >&2; exit 1; }
    cp -R "$SHARE_DIR/examples" "$SHARE_DIR/docs" "$root/usr/local/lib/arabicbasic/"
fi

# Relative symlink so the layout survives a non-default install root.
ln -s ../lib/arabicbasic/arabicbasic "$root/usr/local/bin/arabicbasic"

set -- --root "$root" \
    --identifier com.lisantra.arabicbasic \
    --version "$version" \
    --install-location /
if [ -n "${APPLE_INSTALLER_SIGN_IDENTITY:-}" ]; then
    set -- "$@" --sign "$APPLE_INSTALLER_SIGN_IDENTITY" --timestamp
fi
mkdir -p "$(dirname "$out")"
pkgbuild "$@" "$out"

if [ -n "${APPLE_ID:-}" ] && [ -n "${APPLE_TEAM_ID:-}" ] && [ -n "${APPLE_APP_PASSWORD:-}" ]; then
    if [ -z "${APPLE_INSTALLER_SIGN_IDENTITY:-}" ]; then
        echo "$0: notarization requires APPLE_INSTALLER_SIGN_IDENTITY" >&2
        exit 1
    fi
    # notarytool can exit 0 when Apple rejects the package, so read the verdict from its output.
    result="$work/notary.json"
    xcrun notarytool submit "$out" \
        --apple-id "$APPLE_ID" --team-id "$APPLE_TEAM_ID" --password "$APPLE_APP_PASSWORD" \
        --wait --output-format json > "$result" || true
    cat "$result"
    id=$(sed -n 's/.*"id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$result" | head -n 1)
    if ! grep -q '"status"[[:space:]]*:[[:space:]]*"Accepted"' "$result"; then
        echo "$0: notarization was not accepted" >&2
        if [ -n "$id" ]; then
            xcrun notarytool log "$id" \
                --apple-id "$APPLE_ID" --team-id "$APPLE_TEAM_ID" --password "$APPLE_APP_PASSWORD" >&2 || true
        fi
        exit 1
    fi
    xcrun stapler staple "$out"
fi

echo "$0: package ready: $out"
