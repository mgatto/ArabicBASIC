# اذا — conditionals

`اذا` ("if") runs statements only when a condition holds.

Also accepted: `إذا` for the opening word, and `وإلا إذا` for the middle one.

## Syntax

On one line:

```arabicbasic
اذا <condition> ثم <statement>
```

As a block:

```arabicbasic
اذا <condition> ثم
    <statements>
وإلا اذا <condition> ثم
    <statements>
وإلا
    <statements>
ختام اذا
```

`وإلا اذا` may be repeated or left out, and so may `وإلا`. In the block form `ثم` ends its line.

## Behaviour

- The conditions are tried from the top; the first that is true runs its statements, and the rest
  are skipped. `وإلا` runs when none was true.
- Blocks can be put inside one another.
- A condition is a comparison, a Boolean, or anything else, which counts as true. See
  [Logic and comparison](logic.md).
- The one-line form has no `وإلا` and no `ختام اذا`.

## Example

```arabicbasic
{{#include ../../../../examples/GRADE_Ar.bas}}
```

```arabicbasic
{{#include ../../../../examples/CONDITIONAL_Ar.bas}}
```

## Limitations

- The closing words must be written `ختام اذا` exactly. `ختام إذا` is a syntax error, and so is
  `والا` without its hamza: write `وإلا`.
- A comment cannot follow `ثم` on the same line.
- A value that is not a Boolean is true, including `٠` and the empty text.
