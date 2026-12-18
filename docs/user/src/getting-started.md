# Install and run

## Install

Download an installer from the project's
[releases page](https://github.com/mgatto/ArabicBASIC/releases/latest). You do not need Java.

| You want | Download | Notes |
|---|---|---|
| The desktop app, macOS | `ArabicBASIC-Desktop-<version>-macos-arm64.dmg` | Apple Silicon Macs only. Drag the app to Applications. |
| The desktop app, Windows | `ArabicBASIC-Desktop-<version>-windows-x64-setup.exe` | |
| The desktop app, Linux | `ArabicBASIC-Desktop-<version>-linux-amd64.deb` (or `arm64`) | Also installs the `arabicbasic` command. |
| The command line only, macOS | `ArabicBASIC-<version>-macos-arm64.pkg` | Apple Silicon Macs only. Puts `arabicbasic` on the PATH. |
| The command line only, Windows | `ArabicBASIC-<version>-windows-x64-setup.exe` | |

The installers are not signed yet, so the first time you open one your system may warn you. On
macOS, right-click the file and choose **Open**. On Windows choose **More info**, then **Run
anyway**. Each release has a `sha256sums.txt` you can compare your download against.

## What is installed

Besides the program, the installers put these next to it:

- **`examples/`**, the sample programs from [Sample programs](samples.md). The desktop app also has
  them in **File → Open example**.
- **`docs/`**, this guide, readable without a network. Open it from the desktop app's **Help**
  menu, or with the `arabicbasic docs` command.

`arabicbasic examples` lists the samples and shows where they are. Add a folder name to copy them
there: `arabicbasic examples my-programs`.

## Write a program

A program is a text file saved as **UTF-8**, with the extension `.bas`. Create `hello.bas`:

```arabicbasic
{{#include ../../../examples/HELLO_Ar.bas}}
```

## Run it

From a terminal:

```bash
arabicbasic hello.bas
```

The program's output appears in the terminal. If it reads input with `ادخل`, type your answers
when asked; they come from the terminal's standard input.

You can also give the program on standard input, with `cat hello.bas | arabicbasic`. A program
read this way uses up the input, so it cannot ask questions with `ادخل`.

Two options are handy:

| Option | Meaning |
|---|---|
| `--locale en` | Print the interpreter's error messages in English. The default is Arabic. |
| `--debug` | Show what the interpreter is doing, and the variables at the end. |
| `--version`, `--help` | The version and the usage. |

## The terminal has no interactive mode

Terminals draw text from left to right, which breaks right-to-left typing. The interactive session
lives in the [desktop app](desktop-app.md). Running `arabicbasic` with no program in a terminal
opens the app, if it is installed and the computer has a display.
