# اطبع — output

`اطبع` ("print") shows one or more values.

Also accepted: `إطبع`.

## Syntax

```arabicbasic
اطبع <expression>
اطبع <expression> , <expression> ; <expression>
```

Separators may be `,` `،` `;` or `؛`.

## Behaviour

Numbers are printed with Eastern Arabic–Indic digits, `٫` as the decimal separator and `٬` between
thousands. A Boolean prints as `صحيح` or `خطأ`. Text prints as it is.

**Where the line ends depends on the type of the last value printed:**

| Value | After it |
|---|---|
| A number | A line break. |
| Text or a Boolean, followed by `,` `،` or at the end of the statement | One space, and no line break. |
| Text or a Boolean, followed by `;` or `؛` | Nothing at all. |

So `اطبع "أ"` followed by `اطبع "ب"` gives `أ ب ` on a single line, and only printing a number
ends a line. When you print a label and a number together, the line ends where you want it:

```arabicbasic
اطبع "الجواب هو"، ٤٢
```

shows `الجواب هو ٤٢` and a line break. The separator between two values matters only after text
or a Boolean; after a number the line has already ended.

```arabicbasic
{{#include ../../../../examples/ARITHMETIC_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/ARITHMETIC_Ar.out}}
```

## Limitations

- A separator at the end of the statement (`اطبع ١;`) is a syntax error.
- Printing a whole array prints each slot on its own line in its raw form (for example `5.0`), and
  skips the rest of the statement. Print the slots one at a time instead.
- Printing an array slot that was never set, or a value taken from an empty stack, prints nothing.
- Printing a stack prints nothing.
- Integer-typed values print without a fraction; see
  [Integer or real](../language/values-and-types.md#integer-or-real).
