# مصفوفة — arrays

`مصفوفة` ("array") makes an ordered list of slots with a fixed size.

Also accepted: `مصفوفه`.

## Syntax

```arabicbasic
صار <name> = مصفوفة(<size>)
<name>[<position>] = <expression>
<name>[<position>]
```

The position is a whole number or the name of a variable that holds one.

## Behaviour

- Positions start at **zero**. An array of size `٥` has positions `٠` to `٤`.
- The size is an expression, and it must be a whole number.
- A new array has empty slots.
- Reading and setting a slot do not use `صار`.
- Arrays are shared, not copied; see [Values and types](../language/values-and-types.md#copying).

## Example

```arabicbasic
{{#include ../../../../examples/ARRAY_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/ARRAY_Ar.out}}
```

Each pair is a position followed by the value in that slot.

## Limitations

Arrays are the roughest part of the language today. They are reliable for storing and printing
numbers, or text, one at a time. Beyond that:

- **A slot's value cannot be used in a calculation or a comparison.** `القائمة[٠] + ١` and
  `اذا القائمة[٠] = ٥ ثم …` fail. Copy-and-compute does not work either: `صار ك = القائمة[٠]` works,
  but `ك` then fails in arithmetic. Setting a slot from arithmetic on a loop variable
  (`القائمة[ص] = ص * ٢`) works.
- **An array has one type.** It takes the type of the last value stored. Putting a text in one
  slot and a number in another, then reading the first, fails.
- **The position must be a literal or a name**, not an expression: `م[ن - ١]` is a syntax error.
- **Reading just past the end** (position equal to the size) is not caught with the usual message;
  you get the raw text `Index 3 out of bounds for length 3`. Setting a slot past the end, or making an
  array of negative size, fail in the same way.
- Printing a whole array prints raw values; print slots one at a time.
