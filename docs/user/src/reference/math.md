# Math functions

Each takes one number, or an expression that makes one, in brackets. The names are upper case and
have no Arabic spelling.

| Function | Gives |
|---|---|
| `ABS(x)` | The size of `x` without its sign. |
| `SQR(x)` | The square root. A negative `x` gives `ليس رقمًا` ("not a number"). |
| `INT(x)` | The whole-number part of `x`, cut off towards zero: `INT(٧٫٨)` is `٧`, `INT(-٣٫٧)` is `-٣`. |
| `LOG(x)` | The logarithm to base **10**: `LOG(١٠٠)` is `٢`. `LOG(٠)` is an error. |
| `SIN(x)` `COS(x)` `TAN(x)` | Trigonometry, with `x` in radians. |
| `RND(n)` | A random whole number from `٠` up to **and including** `n`. |
| `EXP(x)` | Not working yet; see below. |

```arabicbasic
{{#include ../../../../examples/MATH_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/MATH_Ar.out}}
```

An argument that is not a number is an error: *Math function argument must be a number*.

## Limitations

- **`EXP` does nothing yet.** It gives back no value, so printing it ends with the raw message
  `Cannot format given Object as a Number`.
- `INT` cuts towards zero. For a negative number the result is not the next lower whole number.
- `RND(n)` is a whole number, not a fraction between 0 and 1 as in some other BASICs. A negative
  `n` is an error.
- `LOG` is not the natural logarithm.
