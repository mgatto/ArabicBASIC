# دالّة and اجري — functions

`دالّة` ("function") defines a function in one line, and `اجري` ("run") calls it.

Also accepted: `دالة` without the shadda, and `إجري` with a hamza.

## Syntax

```arabicbasic
دالّة <name>(<parameter>) = <expression>
اجري <name>(<argument>)
```

## Behaviour

- A function has **one parameter**, and its body is **one expression**.
- A call is `اجري` and the name with one argument in brackets. It can be used as a statement (the
  result is thrown away) or inside an expression: `صار ن = اجري مربع(٤)`.
- A function can call another one.
- Defining a function again with the same name replaces it. Variables and functions share their
  names.
- The argument is a single value: a number, a text, `صحيح` or `خطأ`, or the name of a variable.

## Example

```arabicbasic
{{#include ../../../../examples/FUNCTION_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/FUNCTION_Ar.out}}
```

## Limitations

- The argument cannot be an expression: `اجري مربع(٢ + ١)` is a syntax error. Put the value in a
  variable first.
- Functions have no variables of their own. The body uses the program's ordinary variables, at the
  time of the call. While the function runs the parameter is placed among them, and then removed,
  **so a variable that already has the parameter's name is lost**. Give parameters names that you
  use nowhere else.
- No function can take two parameters, or none. Recursion is not practical because the argument
  cannot be an expression.
