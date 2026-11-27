# صار — assignment

`صار` ("became") gives a variable a value. It creates the variable if it does not exist yet.

## Syntax

```arabicbasic
صار <name> = <expression>
صار <name>, <name> = <expression>
```

## Behaviour

- The expression is worked out **first**, then the variable is set.
- Names may be separated by `,` or `،`. Every name gets the same value.
- A variable may be given a value of a different type than before.
- To change one slot of an array, write `القائمة[٢] = ٥`, with no `صار`. See [arrays](arrays.md).
- Numbers, text and booleans are copied; arrays and stacks are shared.
  See [Values and types](../language/values-and-types.md#copying).

## Example

```arabicbasic
{{#include ../../../../examples/HELLO_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/HELLO_Ar.out}}
```

```arabicbasic
صار أ, ب = ١٠
صار أ = أ + ١
```

After these lines `أ` is `١١` and `ب` is `١٠`.

## Errors

- Using a variable on the right before it exists: *Variable 'X' has not been declared yet.*
  (`صار س = س + ١` fails if `س` is new).
- A comparison cannot be assigned: `صار ص = س > ٣` is a syntax error.
