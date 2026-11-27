# Error messages

When something is wrong, the interpreter prints a message that starts with the position:

```text
line 3, column 7: Variable 'X' has not been declared yet.
```

The position is a line (counted from 1) and a column (counted from 0, in characters, with the
direction marks removed). In the desktop app, a message with a position is a link that selects the
text it points to. Messages are in Arabic by default, and in English with `--locale en` or when the
app's window is in English. The numbers in Arabic messages are written in Arabic–Indic digits.

## Syntax errors

A message that begins *Syntax error:* means the program is not written correctly. The interpreter
reports every syntax error it finds, and runs **nothing** until they are all fixed. The rest of
the message is the parser's own description, in English, such as:

| Message contains | Usually means |
|---|---|
| `missing EOL at …` | A statement is not finished, or something follows it that should not: a comment after a statement, or a second statement on a line. |
| `mismatched input 'X' expecting …` | A word is in the wrong place. `X` is what was found. |
| `extraneous input 'X'` | There is something extra on the line. |
| `no viable alternative at input …` | The line does not match any statement. |
| `token recognition error at: 'X'` | A character that cannot start anything, such as a Latin letter in a name, a stray quote, or a number such as `١٢٫٥`. |

## Errors while the program runs

A run error stops the program. Statements before it have already run, and their output stays.

| Message | Cause |
|---|---|
| Variable 'X' has not been declared yet. | `X` is used before it was given a value. |
| A number was expected here; got: 'X' | Arithmetic on text, a Boolean, or an array slot. |
| Cannot divide by zero. | Division by `٠`. |
| 'X' is not a function. | `اجري` with a name that is not a function. |
| 'X' is not an array. | A subscript used on something that is not an array. |
| 'X' is not a stack. | A stack operation on something that is not a stack. |
| Array index N is out of range for 'X' (valid indices are 0 through M). | A position past the end of an array. |
| Array size must be an integer; got: 'X' | `مصفوفة(٢٫٥)` or the size is not a number. |
| Array subscript must be an integer; 'X' is not an integer. | A variable used as a position that does not hold a whole number. |
| FOR loop upper bound must be an integer; got: 'X' | `لكل ص = ١ حتى ٢٫٥`. |
| FOR loop closes with NEXT variable 'B', but control variable is 'A'. | The name before `التالي` is not the loop's variable. |
| This type cannot be used in a comparison (type: T). | A Boolean, array or function in `=` and the like. |
| Ordering comparisons (<, >, <=, >=) require two numeric values. | `<` and its relatives on text. |
| Cannot compare a string to a number with '=' or '<>'; use two strings or two numbers. | |
| Comparison operands must be variables or literals, not a boolean subexpression. | A chained comparison, or a comparison inside a comparison. |
| Strings may not be subtracted. / Arrays may not be subtracted. | `-` on those types. |
| String function argument must be a string; got: 'X' | `LEN(٥)` and the like. |
| This string function expects a number here; got: 'X' | The second argument of `LEFT` or `RIGHT`. |
| LEFT requires a second numeric argument. / RIGHT … | `LEFT("س")`. |
| LEFT length is greater than the string length (N). / RIGHT … | Asking for more characters than there are. |
| Math function argument must be a number; got: 'X' | `ABS("س")`. |
| LOG argument must not be zero. | `LOG(٠)`. |
| Input ended before a value could be read for INPUT. | `ادخل` ran out of answers. |
| Could not read INPUT: … | The input could not be read. |

## Messages without a position

A few mistakes are reported by the Java runtime underneath, in English, with no line and column:
for example `Index 3 out of bounds for length 3` (an array position equal to its size),
`Illegal Capacity: -1` (an array of negative size), `Cannot format given Object as a Number`
(printing `EXP(...)`), and messages that mention `ClassCastException` (mixing types in an array, or
using `CHR` as text). They indicate a [known limitation](limitations.md) rather than a mistake you can
fix by reading the message.
