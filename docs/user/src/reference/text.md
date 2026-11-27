# Text functions

The names are upper case and have no Arabic spelling. Each argument is a single **literal or
name**, not an expression, so these cannot be nested: `LEN(LEFT(س، ٢))` is a syntax error.

| Function | Gives |
|---|---|
| `LEN(s)` | The number of characters in `s`. |
| `LEFT(s, n)` | The first `n` characters. |
| `RIGHT(s, n)` | The last `n` characters. |
| `ORD(s)` | The code number of the first character of `s`: `ORD("A")` is `٦٥`. |
| `CHR(n)` | The character with code number `n`. |
| `MID(s, …)` | Not working yet; see below. |

```arabicbasic
{{#include ../../../../examples/STRINGS_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/STRINGS_Ar.out}}
```

To keep the result, use `صار`: `صار أول = LEFT(الكلمة، ٢)`.

## Errors

- The first argument of `LEN`, `LEFT`, `RIGHT` and `ORD` must be text.
- The second argument of `LEFT` and `RIGHT` must be a whole number, and not more than the length of
  the text.

## Limitations

- **`MID` does nothing yet.** It gives back empty text, and it accepts only one or two arguments,
  so the usual three-argument form `MID(s, ١, ٢)` is a syntax error.
- `CHR` gives a character that can be printed but not stored with `صار`, joined with `+` or
  compared. `CHR("a")` is an error, and `ORD("")` is too.
- `LEN` counts UTF-16 units. A character outside the basic Unicode plane, such as an emoji, counts
  as two.
- A negative number cannot be given as an argument.
