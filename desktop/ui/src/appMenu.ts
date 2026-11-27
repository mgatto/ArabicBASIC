import type { Language } from "./i18n";
import { LANGUAGES, t } from "./i18n";
import type { MenuModel } from "./host";

/** The ids of the menu items that do something; the page maps them to actions. */
export const MENU = {
  newFile: "file-new",
  openFile: "file-open",
  openFolder: "file-open-folder",
  openExample: "file-open-example",
  save: "file-save",
  saveAs: "file-save-as",
  run: "run-run",
  stop: "run-stop",
  reset: "run-reset",
  language: "view-language",
  docs: "help-docs",
  samplesFolder: "help-samples-folder",
} as const;

export interface MenuOptions {
  /** The shell puts an application menu first on macOS and none elsewhere. */
  mac: boolean;
  language: Language;
  /** What the menu offers when there are files (a browser tab has none). */
  files: boolean;
  /** The guide and the samples that were installed next to the app: a Help menu to reach them. */
  share: boolean;
}

/** The native menu, in the current language. */
export function buildMenu(options: MenuOptions): MenuModel {
  const other = LANGUAGES.find((language) => language !== options.language) ?? options.language;
  const modifier = "CmdOrCtrl";

  const menus: MenuModel["menus"] = [];

  if (options.mac) {
    menus.push({
      label: t("app.title"),
      items: [
        { kind: "predefined", item: "hide", label: t("menu.hide") },
        { kind: "predefined", item: "hideOthers", label: t("menu.hideOthers") },
        { kind: "predefined", item: "showAll", label: t("menu.showAll") },
        { kind: "separator" },
        { kind: "predefined", item: "quit", label: t("menu.quit") },
      ],
    });
  }

  if (options.files) {
    menus.push({
      label: t("menu.file"),
      items: [
        { kind: "item", id: MENU.newFile, label: t("menu.file.new"), accelerator: `${modifier}+N` },
        { kind: "item", id: MENU.openFile, label: t("menu.file.openFile"), accelerator: `${modifier}+O` },
        { kind: "item", id: MENU.openFolder, label: t("menu.file.openFolder"), accelerator: `${modifier}+Shift+O` },
        { kind: "item", id: MENU.openExample, label: t("menu.file.openExample") },
        { kind: "separator" },
        { kind: "item", id: MENU.save, label: t("menu.file.save"), accelerator: `${modifier}+S` },
        { kind: "item", id: MENU.saveAs, label: t("menu.file.saveAs"), accelerator: `${modifier}+Shift+S` },
        ...(options.mac
          ? []
          : ([
              { kind: "separator" },
              { kind: "predefined", item: "quit", label: t("menu.quit") },
            ] as const)),
      ],
    });
  }

  // Undo and redo are left out on purpose: the editor handles those keys itself, and a native
  // undo would act on the web view's own history instead.
  menus.push({
    label: t("menu.edit"),
    items: [
      { kind: "predefined", item: "cut", label: t("menu.edit.cut") },
      { kind: "predefined", item: "copy", label: t("menu.edit.copy") },
      { kind: "predefined", item: "paste", label: t("menu.edit.paste") },
      { kind: "predefined", item: "selectAll", label: t("menu.edit.selectAll") },
    ],
  });

  menus.push({
    label: t("menu.run"),
    items: [
      { kind: "item", id: MENU.run, label: t("toolbar.run"), accelerator: `${modifier}+Enter` },
      { kind: "item", id: MENU.stop, label: t("toolbar.stop"), accelerator: `${modifier}+.`, enabled: false },
      { kind: "item", id: MENU.reset, label: t("toolbar.reset") },
    ],
  });

  menus.push({
    label: t("menu.view"),
    items: [{ kind: "item", id: MENU.language, label: t(`language.${other}`) }],
  });

  menus.push({
    label: t("menu.window"),
    items: [
      { kind: "predefined", item: "minimize", label: t("menu.window.minimize") },
      ...(options.mac ? ([{ kind: "predefined", item: "closeWindow", label: t("menu.window.close") }] as const) : []),
    ],
  });

  if (options.share) {
    menus.push({
      label: t("menu.help"),
      items: [
        { kind: "item", id: MENU.docs, label: t("menu.help.docs") },
        { kind: "item", id: MENU.samplesFolder, label: t("menu.help.samplesFolder") },
      ],
    });
  }

  return { menus };
}
