# Operators

| Operator | Meaning | Example | Gives |
|---|---|---|---|
| `+` | add, or join texts | `٢ + ٣` | `٥` |
| `-` | subtract, or negative | `٥ - ٢` | `٣` |
| `*` | multiply | `٤ * ٣` | `١٢` |
| `/` | divide | `٧ / ٢٫٠` | `٣٫٥` |
| `^` | power | `٢ ^ ١٠` | `١٬٠٢٤` |
| `MOD` | remainder | `١٧ MOD ٥` | `٢` |

`MOD` is upper case. The order in which operators apply is in
[Expressions](../language/expressions.md#operators-from-tightest-to-loosest).

```arabicbasic
{{#include ../../../../examples/ARITHMETIC_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/ARITHMETIC_Ar.out}}
```

## Notes

- Dividing by zero is an error: *Cannot divide by zero.*
- `x MOD ٠` gives `٠`. The sign of the remainder follows the left side: `-٧ MOD ٣` is `-١`.
- `+` between a text and a number is an error. `-` between texts is an error.
- A result that is typed Integer is printed without its fraction: `١٠ / ٤` prints `٢`. Write one
  side as a real number (`١٠ / ٤٫٠`) to see `٢٫٥`.
