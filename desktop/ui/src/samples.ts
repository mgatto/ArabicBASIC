// The sample programs shipped with the app. They are the files of the repository's examples/ folder,
// compiled into the page, so they are there in the desktop app and in a browser tab alike, with no
// access to the file system. (The installers also put the same files in a folder next to the app,
// which "Open samples folder" shows; see desktop/README.md.)
import { t } from "./i18n";

const files = import.meta.glob("../../../examples/*.bas", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/**
 * The order of the list: from the first program to the more involved ones, which is the order of the
 * guide's "Sample programs" page. A new sample has to be placed here (a test checks).
 */
export const ORDER = [
  "HELLO_Ar.bas",
  "ARITHMETIC_Ar.bas",
  "MATH_Ar.bas",
  "STRINGS_Ar.bas",
  "CONDITIONAL_Ar.bas",
  "GRADE_Ar.bas",
  "BOOLEAN_Ar.bas",
  "LOOP_Ar.bas",
  "FOR_STEP_Ar.bas",
  "TABLE_Ar.bas",
  "WHILE_Ar.bas",
  "ARRAY_Ar.bas",
  "FUNCTION_Ar.bas",
  "STACK_Ar.bas",
  "INPUT_Ar.bas",
];

export interface Sample {
  /** The file name, such as `HELLO_Ar.bas`. */
  file: string;
  /** The key of its title in the locale files: `sample.HELLO_Ar`. */
  key: string;
  text: string;
}

function rank(file: string): number {
  const index = ORDER.indexOf(file);
  return index < 0 ? ORDER.length : index;
}

/** The samples in the order of {@link ORDER}; one that is not listed there comes last, by name. */
export function samples(): Sample[] {
  return Object.entries(files)
    .map(([path, text]) => {
      const file = path.slice(path.lastIndexOf("/") + 1);
      return { file, key: `sample.${file.replace(/\.bas$/, "")}`, text };
    })
    .sort((a, b) => rank(a.file) - rank(b.file) || a.file.localeCompare(b.file));
}

/** The title of a sample in the window's language, and the first comment line of the program. */
export function describe(sample: Sample): { title: string; detail: string } {
  const comment = /^\s*\/\/\s*(.*)$/m.exec(sample.text);
  return { title: t(sample.key), detail: comment ? comment[1].trim() : "" };
}
