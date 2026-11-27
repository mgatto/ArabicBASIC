# Logic and comparison

## Truth values

`صحيح` is true and `خطأ` is false. They are values like any other and can be stored with `صار`.

## Comparison

| Operator | Meaning |
|---|---|
| `=` | equal |
| `<>` | not equal |
| `<` `>` | less, greater |
| `<=` `>=` | less or equal, greater or equal |

- `<` `>` `<=` `>=` compare **numbers**.
- `=` and `<>` compare two numbers or two texts. Texts are compared exactly, upper and lower case
  or different hamzas being different.
- Either side may be arithmetic: `اذا س * ٢ > ١٠ ثم …`.
- A comparison cannot be stored with `صار`, and cannot be chained: `١ < س < ٣` is an error.
  Combine two comparisons with `ايضاً`.

## ليس, ايضاً, ام

| Keyword | Also accepted | Meaning |
|---|---|---|
| `ليس` | | not |
| `ايضاً` | | and |
| `ام` | `او`, `أو` | or |

From tightest to loosest: comparison, `ليس`, `ايضاً`, `ام`. So `ليس س = ٥` means `ليس (س = ٥)`.
Brackets group conditions as in arithmetic.

```arabicbasic
{{#include ../../../../examples/BOOLEAN_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/BOOLEAN_Ar.out}}
```

## Limitations

- **Both sides of `ايضاً` and `ام` are always worked out.** There is no early exit:
  `اذا ١ < ٢ ام س > ١ ثم …` fails when `س` does not exist, even though the left side is already
  true.
- **Anything that is not a Boolean counts as true**, including `٠`, `""`, and the result of taking
  from an empty stack. `ليس ٥` is false.
- **A Boolean cannot be compared with `=`**: `ص = صحيح` is an error. Use the Boolean itself: `اذا ص
  ثم …` or `اذا ليس ص ثم …`.
