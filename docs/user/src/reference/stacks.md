# مكدس — stacks

`مكدس` ("stack") is a pile of values: the last one you put on is the first one you take off.

## Syntax

```arabicbasic
صار <name> = مكدس()
ادفع(<stack>, <expression>)
اسحب(<stack>)
انظر(<stack>)
فارغ؟(<stack>)
```

| Keyword | Also accepted | Gives back |
|---|---|---|
| `مكدس()` | | A new, empty stack |
| `ادفع(س, قيمة)` | `إدفع` | The new size of the stack |
| `اسحب(س)` | `إسحب` | The top value, which is removed |
| `انظر(س)` | `أنظر` | The top value, which stays |
| `فارغ؟(س)` | `فارغة؟` | `صحيح` if the stack is empty, `خطأ` if not |

The question mark must be the Arabic `؟`.

## Behaviour

- The stack argument is the name of a variable that holds a stack, and the value pushed may be an
  expression. A value is copied when it is pushed.
- Stacks are shared, not copied; see [Values and types](../language/values-and-types.md#copying).
- The operations are **expressions**: they give back a value. Use them inside `اطبع` or `صار`.
- Giving something that is not a stack, such as a number, is an error.

## Example

```arabicbasic
{{#include ../../../../examples/STACK_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/STACK_Ar.out}}
```

## Limitations

- `ادفع(س, ١)` on a line by itself is a syntax error, because the stack operations are expressions.
  Write `صار حجم = ادفع(س, ١)` or `اطبع ادفع(س, ١)`.
- Taking from, or looking at, an **empty stack is not an error.** It gives back a value that is
  nothing at all. Printing it prints nothing, and using it in arithmetic or a comparison fails.
  Test with `فارغ؟` first.
- There is no way to give a stack a size limit, and printing a stack prints nothing.
