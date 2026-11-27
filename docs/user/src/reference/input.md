# ادخل — input

`ادخل` ("enter") reads what the person running the program types.

Also accepted: `أدخل`.

## Syntax

```arabicbasic
ادخل <name>
ادخل <name>, <name>
ادخل "<prompt>", <name>
```

A prompt, if there is one, is followed by `,` `،` `;` or `؛` before the first name.

## Behaviour

- Each name reads **one line**, so `ادخل أ، ب` asks for two lines.
- Before each question the program prints an empty line and then the prompt. The prompt text is
  shown only for the first name; later names are asked with `?`. Without a prompt every name is
  asked with `?`.
- The answer decides the type. A whole number becomes an Integer, a number with the Arabic
  decimal separator (`٣٫٥`) a Real, and anything else a String. Western and Eastern Arabic–Indic
  digits both work.
- When there is no more input the program stops with *Input ended before a value could be read
  for INPUT.* In the desktop app the session waits for you to type an answer. On the command line
  the answers come from standard input, so a program given **on** standard input cannot ask
  questions.

## Example

```arabicbasic
{{#include ../../../../examples/GRADE_Ar.bas}}
```

With the answer `85` it prints:

```text
{{#include ../../../../src/test/resources/examples/GRADE_Ar.out}}
```

## Limitations

- Reading a number is generous: it takes the digits at the start of the answer and drops the rest,
  so `12abc` becomes `١٢` and `3.5` becomes `٣`. An answer with spaces around a number, or an empty
  answer, stays text.
- A prompt without a separator after it (`ادخل "س" س`) is a syntax error.
- `درجة` is a keyword, so it cannot be used as a name: it is a loop word.
