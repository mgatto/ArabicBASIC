# Values and types

You do not declare types. A variable has the type of the value last given to it, and it may change:

```arabicbasic
صار س = ٥
صار س = "خمسة"
```

## The types

| Type | Written like | Notes |
|---|---|---|
| Integer | `٣`, `42` | Whole number. |
| Real | `٣٫٥` | Number with a fraction. See [Source text](lexical.md#numbers). |
| String | `"مرحبا"` | Text. |
| Boolean | `صحيح`, `خطأ` | True and false. |
| Array | `مصفوفة(٥)` | A fixed number of slots. See [arrays](../reference/arrays.md). |
| Stack | `مكدس()` | Last in, first out. See [stacks](../reference/stacks.md). |

## Copying

Numbers, text and booleans are copied when you assign them: after `صار ص = س`, changing `س`
leaves `ص` alone. **Arrays and stacks are shared**: after `صار ب = أ` the two names are one array,
and changing it through one name shows through the other. Giving several names one value in a
single statement (`صار أ, ب = مكدس()`) shares that stack among them.

## What is true

`اذا` and `طالما` need a condition. A Boolean is true or false. **Any other value counts as
true**, including `٠` and `""`.

```arabicbasic
صار ن = ٠
اذا ن ثم اطبع "صحيح"
```

prints `صحيح`, because `٠` is not a Boolean. Write a comparison (`ن <> ٠`) when you mean it.

## Mixing types

- `+` joins two texts: `"أ" + "ب"` is `"أب"`.
- `-`, `*`, `/`, `^` and `MOD` need numbers. Using a text or Boolean in arithmetic is an error.
- `<`, `>`, `<=`, `>=` need two numbers. `=` and `<>` compare two numbers or two texts; comparing
  a text with a number is an error.
- A Boolean cannot be compared with `=`. Test it directly: `اذا عضو ثم …`.

## Integer or real

The result of arithmetic is an Integer only when both sides are Integers, and a Real otherwise.
Division always works out the exact quotient, but a result that is typed Integer is **printed
without its fraction**:

```arabicbasic
اطبع ١٠ / ٤
اطبع ١٠ / ٤٫٠
```

prints `٢` and then `٢٫٥`. Make one side a real number (`٤٫٠`) when you want to see the fraction.

> **Limitation.** Integer-typed values are printed as whole numbers up to ٢٬١٤٧٬٤٨٣٬٦٤٧; larger
> ones are cut off at that number.

## Names that have no value yet

Using a variable before giving it a value is an error. Variables do not start as zero.
