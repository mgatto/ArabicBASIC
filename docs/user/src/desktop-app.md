# The desktop app

The desktop app is where ArabicBASIC is most comfortable: a code editor that understands
right-to-left text, and an interactive session to run programs and try statements. Open it from
your applications, or run `arabicbasic` with no program in a terminal.

## The window

- **Toolbar.** Run, Stop, Reset session, the status of the session and of the language checking,
  and a button that switches the window between Arabic and English.
- **Files.** A list of the `.bas` files in the folder you opened. It appears once you open a folder
  (**File → Open folder**).
- **Editor.** Where you write a program. It has line numbers, colours for keywords, numbers and
  text, and automatic closing of brackets and quotes.
- **Interactive session.** On the other side of the window. The log shows what ran and what it
  printed. The line at the bottom is where you type statements.

The window follows the language you choose, and so does the text of the interpreter's messages.
Arabic is the default. Switching languages reloads the window; it asks first if you have unsaved
changes.

## Writing in the editor

Each line takes the direction of its first letter: an Arabic line starts at the right, a line of
Latin letters at the left. Your text is stored in the order you type it, with no hidden
characters added, so a program you copy out of the editor runs anywhere.

- **Underlines and the gutter** mark problems as you type: syntax errors, a loop closed with the
  wrong name, a call to something that is not a function. Hover over a marker for the message.
  A name that has not been given a value yet is only a warning, because the session may already
  hold it.
- **Completion** offers keywords, built-in functions and the names in your program as you type
  Arabic letters. `Ctrl+Space` opens it on request.
- **Hover** over a name shows what it is (a variable, a loop variable, a function) and where it
  was first written.
- **F12** goes to where a name was defined; **Shift+F12** finds every use of it.

## Run a program

Press **Run** (`Cmd+Enter` on macOS, `Ctrl+Enter` elsewhere). The session first forgets everything,
then runs the whole editor text. The log shows `Running <file>`, what the program printed, and
whether it finished, finished with errors, or was stopped. An error line that has a position is a
link: click it to select the offending text in the editor.

Variables the program leaves behind stay in the session, so you can inspect them afterwards by
typing statements, for example `اطبع المجموع`.

**Stop** (`Cmd+.` or `Ctrl+.`) asks a running program to stop. If it does not stop within three
seconds the interpreter is ended, and it starts again the next time you run something.

**Reset session** forgets all variables without running anything.

## Type statements in the session

The line at the bottom of the session runs one statement at a time, and the variables persist from
one statement to the next:

```arabicbasic
صار س = ٥
اطبع س * ٢
```

- **Enter** runs the statement. **Cmd/Ctrl+Enter** always runs it.
- A statement that needs more lines (an `اذا` block, a `لكل` loop, a `طالما` loop, a string that
  is not yet closed) makes **Enter** start a new line instead. Finish the block and press Enter on
  its last line.
- **Up** and **Down** walk through earlier statements when the cursor is on the first or last line.
  The history is lost when you close the window.
- **Escape** clears the line.

## Programs that ask questions

When a program reaches `ادخل`, the session shows the prompt and waits. The line at the bottom
changes to "Type your answer": type the answer and press Enter. It is added to the log after the
prompt, as in a terminal.

## Files

| Menu item | Shortcut (`Cmd` on macOS, `Ctrl` elsewhere) |
|---|---|
| File → New | `Cmd/Ctrl+N` |
| File → Open file… | `Cmd/Ctrl+O` |
| File → Open folder… | `Cmd/Ctrl+Shift+O` |
| File → Save | `Cmd/Ctrl+S` |
| File → Save as… | `Cmd/Ctrl+Shift+S` |
| File → Open example (also the Examples button) | |
| Run → Run | `Cmd/Ctrl+Enter` |
| Run → Stop | `Cmd/Ctrl+.` |
| Run → Reset session | |
| View → language | |
| Help → Documentation | |
| Help → Open samples folder | |

The app can read and write only the files and the folder you chose in a dialog, and nothing else
on your computer. A new document is kept between sessions until you save it.

## Samples

The **Examples** button in the toolbar, and **File → Open example**, list the sample programs.
Choosing one opens it in a new, untitled document that you can run and change; it never changes the
sample itself. Saving it asks where to put your copy.

**Help → Open samples folder** opens the folder the installer put next to the program, as a folder
you can read, so the samples appear in the file list. They are read-only; use **Save as…** to keep
a changed copy.

When the app opens, the editor holds a short starter program (or the draft you were working on), and
the session shows a one-line hint about Run, Examples and the Help menu.

## Documentation

**Help → Documentation** opens this guide, which is installed with the app, in your web browser.

## Keyboard summary

| Keys | What it does |
|---|---|
| `Cmd/Ctrl+Enter` | Run the program (in the editor) or the statement (in the session) |
| `Cmd/Ctrl+.` | Stop |
| `Ctrl+Space` | Completion |
| `F12`, `Shift+F12` | Go to definition, find references |
| `Up`, `Down` | Earlier statements, in the session line |
| `Escape` | Clear the session line |
