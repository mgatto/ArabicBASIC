# Sample programs

These programs are installed with the app and the command-line tools, in the `examples` folder, and
are listed in the desktop app's **File → Open example** menu. Each one below is shown with exactly
what it prints. Every sample is run by the project's tests, so what you see here is what the
interpreter does.

Remember that a number ends its line when printed and text does not: see
[اطبع — output](reference/output.md).

## Hello

Variables and `اطبع`. A string and a number printed together. (`HELLO_Ar.bas`)

```arabicbasic
{{#include ../../../examples/HELLO_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/HELLO_Ar.out}}
```

## Arithmetic

Every operator, including `MOD`, `^`, brackets and a real number. (`ARITHMETIC_Ar.bas`)

```arabicbasic
{{#include ../../../examples/ARITHMETIC_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/ARITHMETIC_Ar.out}}
```

## Math functions

`SQR`, `ABS`, `INT` and `LOG`. (`MATH_Ar.bas`)

```arabicbasic
{{#include ../../../examples/MATH_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/MATH_Ar.out}}
```

## Text functions

`LEFT`, `RIGHT` and `LEN`. (`STRINGS_Ar.bas`)

```arabicbasic
{{#include ../../../examples/STRINGS_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/STRINGS_Ar.out}}
```

## A decision

`اذا` with a block and `ختام اذا`. (`CONDITIONAL_Ar.bas`)

```arabicbasic
{{#include ../../../examples/CONDITIONAL_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/CONDITIONAL_Ar.out}}
```

## Several cases

`وإلا اذا` and `وإلا`, with a number typed by the user. Run with the answer `85`. (`GRADE_Ar.bas`)

```arabicbasic
{{#include ../../../examples/GRADE_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/GRADE_Ar.out}}
```

## Combining conditions

`ايضاً`, `ام` and `ليس`, and a Boolean variable. (`BOOLEAN_Ar.bas`)

```arabicbasic
{{#include ../../../examples/BOOLEAN_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/BOOLEAN_Ar.out}}
```

## Counting

`لكل` from zero to nine. (`LOOP_Ar.bas`)

```arabicbasic
{{#include ../../../examples/LOOP_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/LOOP_Ar.out}}
```

## Counting with a step

`لكل` with `درجة`. (`FOR_STEP_Ar.bas`)

```arabicbasic
{{#include ../../../examples/FOR_STEP_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/FOR_STEP_Ar.out}}
```

## Loops inside loops

A multiplication table, with a loop in a loop. (`TABLE_Ar.bas`)

```arabicbasic
{{#include ../../../examples/TABLE_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/TABLE_Ar.out}}
```

## Repeating while true

`طالما` adding up the numbers one to five. (`WHILE_Ar.bas`)

```arabicbasic
{{#include ../../../examples/WHILE_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/WHILE_Ar.out}}
```

## An array

`مصفوفة`, filling it in a loop and printing its slots. (`ARRAY_Ar.bas`)

```arabicbasic
{{#include ../../../examples/ARRAY_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/ARRAY_Ar.out}}
```

## A function

`دالّة` and `اجري`. (`FUNCTION_Ar.bas`)

```arabicbasic
{{#include ../../../examples/FUNCTION_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/FUNCTION_Ar.out}}
```

## A stack

`مكدس`, `ادفع`, `انظر`, `اسحب` and `فارغ؟`. (`STACK_Ar.bas`)

```arabicbasic
{{#include ../../../examples/STACK_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/STACK_Ar.out}}
```

## Asking for a number

`ادخل`, then an array as big as the answer. Run with the answer `3`. (`INPUT_Ar.bas`)

```arabicbasic
{{#include ../../../examples/INPUT_Ar.bas}}
```

Prints:

```text
{{#include ../../../src/test/resources/examples/INPUT_Ar.out}}
```
