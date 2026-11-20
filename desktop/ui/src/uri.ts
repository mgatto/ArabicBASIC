/** A document URI for the language server. It only has to be unique and stable for a file. */
export function documentUri(path: string | null): string {
  if (path === null) {
    return "file:///untitled.bas";
  }
  const slashes = path.replace(/\\/g, "/");
  const rooted = slashes.startsWith("/") ? slashes : `/${slashes}`;
  return `file://${encodeURI(rooted).replace(/[?#]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
