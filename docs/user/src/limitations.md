# Known limitations

ArabicBASIC is young. This page lists what does not work as you might expect, so that you do not
have to find out the hard way. The keyword pages explain each one in context.

If something not listed here surprises you, it is worth reporting.

## Not working yet

| What | What happens |
|---|---|
| `EXP` | Gives back nothing. Printing it fails. |
| `MID` | Gives back empty text, and cannot take the usual three arguments. |
| Counting down | A `لكل` loop starts at a positive literal and steps by a positive literal. |
| Functions of more than one parameter | A function has exactly one parameter. |
| Functions with their own variables | The body shares the program's variables. |
| Early exit in `ايضاً` and `ام` | Both sides are always worked out. |

## Numbers

- Real numbers are written with `٫`, with **one** digit in front: `٣٫٥` works; `١٢٫٥` is an error
  and `3.5` becomes `٣`.
- Two single digits with a comma and no space, `١،٥`, read as one decimal number: write
  `اطبع ١ ، ٥` with spaces.
- Integer-typed results print without a fraction (`١٠ / ٤` prints `٢`), and print no higher than
  `٢٬١٤٧٬٤٨٣٬٦٤٧`.
- `INT` cuts towards zero, `RND(n)` is a whole number from 0 to `n`, and `LOG` is base 10.
- Numbers cannot have leading zeros, and Persian digits cannot be used in them.

## Text

- There are no escape sequences. `\"` keeps the backslash.
- `CHR(n)` can be printed but not stored, joined or compared.
- A function's argument must be a single literal or name, which rules out nesting `LEN(LEFT(…))`.
- `LEN` counts UTF-16 units, so some characters count as two.

## Arrays

- A slot's value cannot be used in arithmetic or a comparison.
- An array holds one type, the type last stored.
- The position must be a literal or a name.
- Reading a position equal to the size gives a raw Java message.
- Printing a whole array prints raw values.

## Stacks

- `ادفع`, `اسحب`, `انظر` and `فارغ؟` are expressions, so they cannot be statements by themselves.
- Taking from or looking at an empty stack gives back nothing and does not stop the program.

## Output and input

- Text and Booleans do not end the line; numbers do.
- `ادخل` takes the digits at the start of an answer and drops the rest. It cannot read input when
  the program itself arrives on standard input.

## Writing programs

- One statement per line.
- A comment must be on its own line.
- `ختام إذا` and `والا` are rejected; write `ختام اذا` and `وإلا`.
- A condition that is not a Boolean is true, so `طالما ٥` never ends.
- A Boolean cannot be compared with `=`.
- A function parameter with the same name as a variable overwrites it: the variable is lost when the
  function is called.
- Syntax error messages are in English even when the rest of the interpreter is in Arabic.
