# Expressions

An expression is a calculation that produces a value: `س + ١`, `(أ + ب) * ٢`, `LEN(الاسم)`.

## Operators, from tightest to loosest

| Operator | Meaning | Notes |
|---|---|---|
| `-` (before a value) | Negative | Binds tighter than `^`, so `-٢ ^ ٢` is `٤`. |
| `^` | Power | Right to left: `٢ ^ ٣ ^ ٢` is `٢ ^ ٩`, which is `٥١٢`. |
| `MOD` | Remainder | The sign follows the left side. `x MOD ٠` gives `٠`. |
| `*` `/` | Multiply, divide | Dividing by zero is an error. |
| `+` `-` | Add, subtract | `+` also joins texts. |

Note that `MOD` binds tighter than `*`: `٥ MOD ٣ * ٢` is `(٥ MOD ٣) * ٢`, which is `٤`. Use
parentheses when in doubt.

Comparisons and `ليس`, `ايضاً`, `ام` are in [Logic and comparison](../reference/logic.md).

A comparison cannot be part of arithmetic or stored by `صار`: `صار ص = س > ٣` is a syntax error.
Use `اذا` to act on a comparison.

## Calling things inside expressions

These can all be used where a value is expected:

- the [math functions](../reference/math.md) and [text functions](../reference/text.md)
- an array element, `القائمة[٢]`
- a call to your own function, `اجري مربع(٣)`
- the stack operations `ادفع`, `اسحب`, `انظر` and `فارغ؟`
- creating an array or a stack, `مصفوفة(٣)`, `مكدس()`

The arguments of the text functions and of `اجري` are more limited than an expression: each is a
single literal or a single name. See their pages.
