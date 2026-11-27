# لكل — counting loop

`لكل` ("for each") repeats statements while a variable counts up.

## Syntax

```arabicbasic
لكل <name> = <whole number> حتى <expression>
    <statements>
<name> التالي
```

With a step:

```arabicbasic
لكل <name> = <whole number> حتى <expression> درجة = <whole number>
    <statements>
<name> التالي
```

`حتى` means "up to" and `درجة` means "step" (the default is one). `التالية` may be written in place
of `التالي`.

## Behaviour

- The variable starts at the first number, and the loop runs while it is **less than or equal to**
  the last value. `لكل ص = ١ حتى ٣` runs for 1, 2 and 3.
- If the first number is already beyond the last value the loop does not run.
- The last value is worked out once, before the loop starts, and must be a whole number.
- The name before `التالي` must be the loop's variable. Using a different name is an error, and
  the editor underlines it.
- The variable is an ordinary variable. It keeps its last value after the loop (`٣`, not `٤`) and
  setting it inside the loop does not change how the loop counts.
- Loops can be put inside one another, with different variables.

## Examples

```arabicbasic
{{#include ../../../../examples/FOR_STEP_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/FOR_STEP_Ar.out}}
```

```arabicbasic
{{#include ../../../../examples/TABLE_Ar.bas}}
```

## Limitations

- The first number and the step must be **positive whole-number literals**. You cannot write a
  variable or a negative number, so a loop cannot count down.
- `درجة = ٠` repeats forever. Use **Stop** in the desktop app.
- The upper limit must be a whole number: `حتى ٢٫٥` is an error.
