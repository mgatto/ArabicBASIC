# Introduction

ArabicBASIC is a small programming language in the BASIC tradition whose keywords, variable names
and function names are written in Arabic. It is a working interpreter and an experiment: what
changes when the language of the code is also the language of the programmer?

Here is a whole program:

```arabicbasic
{{#include ../../../examples/HELLO_Ar.bas}}
```

It prints:

```text
{{#include ../../../src/test/resources/examples/HELLO_Ar.out}}
```

- **`صار`** ("became") gives a variable a value.
- **`اطبع`** ("print") shows values.
- A line that starts with `//` is a comment.

## What you can do with it

ArabicBASIC has numbers, text, true and false values, arrays and stacks. It has decisions (`اذا`),
two kinds of loop (`لكل` and `طالما`), one-line functions (`دالّة`), and input from the person
running the program (`ادخل`). It is small on purpose: every part fits in the reference chapter of
this guide.

## How this guide is organised

| If you want to… | Read |
|---|---|
| Run your first program | [Install and run](getting-started.md) |
| Use the editor and interactive session | [The desktop app](desktop-app.md) |
| Learn how programs are written | [The language](language/lexical.md) |
| Look up one keyword | [Keyword index](reference/index.md) |
| See complete programs | [Sample programs](samples.md) |
| Understand a message the interpreter printed | [Error messages](errors.md) |
| Find out what does not work yet | [Known limitations](limitations.md) |

## Reading Arabic code in this guide

Arabic is written from right to left, and ArabicBASIC source is stored in the order it is typed:
the first character you type is the first character in the file. Code samples in this guide are
shown the way the editor shows them: each line starts at the side its first letter belongs to, and
the text can be copied straight into the editor.

Digits may be Western (`0 1 2 3`) or Eastern Arabic–Indic (`٠ ١ ٢ ٣`). The interpreter prints
numbers with Eastern Arabic–Indic digits.

## This guide describes what the interpreter does today

Some behaviour is not what you might expect from other BASICs, and a few things are unfinished. They
are not hidden: each keyword's page has a **Limitations** note, and
[Known limitations](limitations.md) collects them in one place.

## About the project

The [ArabicBASIC home page](https://mgatto.github.io/ArabicBASIC/) describes why the language
exists, and has the draft paper and slides from its PLATEAU 2023 presentation.
