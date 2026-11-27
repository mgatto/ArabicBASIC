// The list of sample programs, in a modal dialog. A native <dialog> gives the focus handling, Escape
// and the inert page behind it; the page adds only what is specific to the list.

export interface PickerItem {
  id: string;
  label: string;
  detail: string;
}

export interface PickerText {
  title: string;
  close: string;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

export class SamplePicker {
  private readonly dialog = element("dialog", "picker");
  private waiting: ((id: string | null) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly text: PickerText,
    private readonly items: () => PickerItem[],
  ) {
    this.dialog.setAttribute("aria-labelledby", "picker-title");
    // click outside closes it where the browser supports it; Escape and the button work everywhere
    this.dialog.setAttribute("closedby", "any");
    this.dialog.addEventListener("close", () => {
      const chosen = this.dialog.returnValue || null;
      this.dialog.returnValue = ""; // a stale value must not leak into the next time
      const done = this.waiting;
      this.waiting = null;
      done?.(chosen);
    });
    parent.append(this.dialog);
  }

  /** Shows the list; resolves with the id of the item chosen, or null if it was dismissed. */
  choose(): Promise<string | null> {
    if (this.dialog.open) {
      return Promise.resolve(null);
    }
    this.render();
    return new Promise((resolve) => {
      this.waiting = resolve;
      this.dialog.showModal();
    });
  }

  private render(): void {
    const heading = element("h1", undefined, this.text.title);
    heading.id = "picker-title";

    const list = element("ul", "picker-list");
    for (const [index, item] of this.items().entries()) {
      const row = element("li");
      const choose = element("button", "picker-item");
      choose.type = "button";
      // the first sample is the primary control: focus starts there, not on Close below the list
      choose.autofocus = index === 0;
      choose.addEventListener("click", () => this.dialog.close(item.id));
      const label = element("span", "picker-label", item.label);
      label.dir = "auto";
      const detail = element("span", "picker-detail", item.detail);
      detail.dir = "auto";
      choose.append(label, detail);
      row.append(choose);
      list.append(row);
    }

    const form = element("form");
    form.method = "dialog";
    const close = element("button", undefined, this.text.close);
    close.value = "";
    form.append(close);

    this.dialog.replaceChildren(heading, list, form);
  }
}
