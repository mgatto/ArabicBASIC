#!/usr/bin/env bash
# Helper for the Maven `release` profile (see pom.xml and AGENTS.md "Releasing").
# Not meant to be run directly; invoked by exec-maven-plugin in this order:
#   check   -> refuse to release with a dirty tree or invalid forced version
#   props   -> after semantic-version: write target/release.properties
#   commit  -> after git-changelog: commit pom.xml + CHANGELOG.md and tag
#
# Set RELEASE_VERSION (Maven -Drelease.version=X.Y.Z) to force a version instead
# of the one semantic-version derives from conventional commits.
set -euo pipefail

cd "$(dirname "$0")/.."

# Latest stable release tag (v<major>.<minor>.<patch>); pre-release tags such as
# v0.2.0-alpha are ignored.
last_tag() {
  git describe --tags --abbrev=0 --match 'v[0-9]*.[0-9]*.[0-9]*' --exclude 'v*-*' 2>/dev/null || true
}

# Project version: first top-level <version> in pom.xml.
pom_version() {
  sed -n 's|^    <version>\(.*\)</version>.*|\1|p' pom.xml | head -1
}

# Replaces the project version (the first top-level <version>) in pom.xml.
set_pom_version() {
  local version="$1" tmp
  tmp="$(mktemp)"
  if ! awk -v version="$version" '
    !done && /^    <version>[^<]*<\/version>$/ {
      sub(/<version>[^<]*<\/version>/, "<version>" version "</version>")
      done = 1
    }
    { print }
    END { if (!done) exit 1 }
  ' pom.xml > "$tmp"; then
    rm -f "$tmp"
    echo "release: could not find the project version in pom.xml" >&2
    exit 1
  fi
  mv "$tmp" pom.xml
}

case "${1:-}" in
  check)
    if [ -z "$(last_tag)" ]; then
      echo "release: no baseline tag found. Tag the current release first, e.g. git tag v0.7.3" >&2
      exit 1
    fi
    if ! git diff --quiet HEAD --; then
      echo "release: tracked files have uncommitted changes; commit or stash them first." >&2
      exit 1
    fi
    if [ -n "${RELEASE_VERSION:-}" ]; then
      if ! printf '%s' "$RELEASE_VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'; then
        echo "release: release.version '${RELEASE_VERSION}' is not semver (X.Y.Z or X.Y.Z-prerelease)" >&2
        exit 1
      fi
      if git rev-parse -q --verify "refs/tags/v${RELEASE_VERSION}" >/dev/null; then
        echo "release: tag v${RELEASE_VERSION} already exists" >&2
        exit 1
      fi
    fi
    ;;
  props)
    if [ -n "${RELEASE_VERSION:-}" ]; then
      # semantic-version still runs in the initialize phase; replace its result.
      version="$RELEASE_VERSION"
      set_pom_version "$version"
    else
      version="$(pom_version)"
    fi
    from="$(last_tag)"
    if [ "v${version}" = "${from}" ]; then
      # semantic-version found nothing to bump; undo its (formatting-only) pom rewrite.
      git checkout -- pom.xml
      echo "release: no feat/fix/breaking commits since ${from}; nothing to release." >&2
      exit 1
    fi
    mkdir -p target
    {
      echo "release.version=${version}"
      echo "release.tag=v${version}"
      echo "release.from=${from}"
      echo "release.date=$(date +%Y-%m-%d)"
    } > target/release.properties
    ;;
  commit)
    version="$(pom_version)"
    git add pom.xml CHANGELOG.md
    git commit -m "chore(release): ${version}"
    git tag -a "v${version}" -m "chore(release): ${version}"
    echo "release: committed and tagged v${version}. Push with: git push --follow-tags"
    ;;
  *)
    echo "usage: $0 check|props|commit" >&2
    exit 2
    ;;
esac
