# Grammar

This page summarises how a program is built. It is written in a loose notation: `[ … ]` is optional
and `…*` means "zero or more times". Words in `<angle brackets>` stand for another part of the
grammar. Everything that is not in angle brackets is written exactly.

## Program

A program is a list of statements, one per line. A blank line, or a line that is only a comment, is
a statement that does nothing.

```text
<program>   = <statement>*
<statement> = <assignment>
            | <array assignment>
            | <if>
            | <for>
            | <while>
            | <function definition>
            | <call>
            | <print>
            | <input>
```

## Statements

```text
<assignment>          = صار <name> [, <name>]* = <expression>
<array assignment>    = <name> [ <subscript> ] = <expression>
<print>               = اطبع <expression> [ <separator> <expression> ]*
<input>               = ادخل [ <text> <separator> ] <name> [, <name>]*
<function definition> = دالّة <name> ( <name> ) = <expression>
<call>                = اجري <name> ( <value> )
```

`<separator>` is `,`, `،`, `;` or `؛`.
`<subscript>` is a whole number or a name.
`<value>` is a name, a number, a text or `صحيح` / `خطأ`.

## Decisions

```text
<if, one line> = اذا <condition> ثم <statement>

<if, block>    = اذا <condition> ثم
                     <statement>*
                 [ وإلا اذا <condition> ثم
                     <statement>* ]*
                 [ وإلا
                     <statement>* ]
                 ختام اذا
```

`ثم` ends its line in the block form.

## Loops

```text
<for>   = لكل <name> = <whole number> حتى <expression> [ درجة = <whole number> ]
              <statement>*
          <name> التالي

<while> = طالما <condition>
              <statement>*
          ختام طالما
```

The name after `لكل` and the name before `التالي` must be the same. `التالية` may be written in
place of `التالي`.

## Conditions

```text
<condition> = <condition> <comparison> <condition>
            | ليس <condition>
            | <condition> ايضاً <condition>
            | <condition> ام <condition>        (also او and أو)
            | ( <condition> )
            | <expression>

<comparison> = =  <>  <  >  <=  >=
```

From tightest to loosest: comparison, `ليس`, `ايضاً`, `ام`.

## Expressions

```text
<expression> = <math function> ( <expression> )
             | <text function> ( <value> [, <value>] )
             | مكدس ( )
             | ادفع ( <value>, <expression> )
             | اسحب ( <value> )
             | انظر ( <value> )
             | فارغ؟ ( <value> )
             | <name> [ <subscript> ]
             | مصفوفة ( <expression> )
             | اجري <name> ( <value> )
             | - <expression>
             | <expression> ^ <expression>
             | <expression> MOD <expression>
             | <expression> * <expression>   | <expression> / <expression>
             | <expression> + <expression>   | <expression> - <expression>
             | ( <expression> )
             | <value>
```

`<math function>` is one of `ABS COS SIN TAN LOG EXP INT SQR RND`, and `<text function>` is one of
`LEFT RIGHT MID LEN CHR ORD`.

## Alternative spellings

These forms mean the same as the first spelling in each row. The [Keyword index](../reference/index.md)
lists them with the keywords.

| Written | Also accepted |
|---|---|
| `اذا` | `إذا` |
| `اطبع` | `إطبع` |
| `ادخل` | `أدخل` |
| `اجري` | `إجري` |
| `ام` | `او`, `أو` |
| `دالّة` | `دالة` |
| `مصفوفة` | `مصفوفه` |
| `التالي` | `التالية` |
| `فارغ؟` | `فارغة؟` |
| `ادفع`, `اسحب`, `انظر` | `إدفع`, `إسحب`, `أنظر` |
| `وإلا اذا` | `وإلا إذا` |
| `,` | `،` |
| `;` | `؛` |

The closing words `ختام اذا` and `ختام طالما` have one spelling each.
