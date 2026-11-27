# Source text and names

## Files and encoding

A program is a text file in **UTF-8**, usually with the extension `.bas`. A byte-order mark at
the start is allowed.

Each statement sits on **its own line**. There is no character that separates two statements on
one line. Blank lines and indentation do not matter, so indent the inside of blocks as you like.

## Comments

A comment starts with `//` and runs to the end of its line.

```arabicbasic
// هذا تعليق
صار س = ١
```

> **Limitation.** A comment must be on a line of its own. Writing it after a statement (for
> example `اطبع ١ // ملاحظة`) is a syntax error.

## Numbers

Digits may be Western (`0`–`9`) or Eastern Arabic–Indic (`٠`–`٩`), and the two may be mixed in one
number. A whole number has no leading zeros: `٥` and `0` are fine, `٠٥` is an error.

A real number is written with the Arabic decimal separator `٫`, with one digit in front of it:

```arabicbasic
صار ط = ٣٫١٤
```

> **Limitation.** Only `٫` gives a fraction, and only one digit may come before it (`٣٫١٤` is
> fine, `١٢٫٥` is not). A Western point is read but its fraction is dropped: `3.5` is `٣`. Persian
> digits (`۰`–`۹`) cannot be used in numbers.

Numbers are printed with Eastern Arabic–Indic digits, `٫` for the decimal separator and `٬` between
groups of thousands, for example `١٬٠٢٤`.

## Text

Text is written between double quotes and may hold any Unicode characters:

```arabicbasic
صار الاسم = "مرحبا"
```

A text value can continue over several lines. There are **no escape sequences**: `\n` is a
backslash followed by an `n`. To put a double quote inside a text, write `\"`, but the backslash
stays in the text too, so `"a\"b"` prints `a\"b`.

## Names

The name of a variable or function:

- starts with an **Arabic-script letter** (`ا`–`ي` and the other letters of the Arabic, Persian and
  Urdu alphabets);
- continues with letters, diacritics, digits (Western, Eastern Arabic–Indic or Persian), the
  underscore `_`, the tatweel `ـ`, and the joining characters ZWNJ and ZWJ;
- cannot be a keyword.

```arabicbasic
صار العمر_الأول = ٣٠
صار س٢ = ٧
```

Names are matched exactly. `مَرحبا` with its diacritics and `مرحبا` without are different
variables, and so are spellings that differ only in a hamza (`أ` and `ا`). Latin letters cannot
be used in names.

A variable and a function share one set of names.

## Keywords

A keyword is a word with a meaning in the language, such as `صار`, `اطبع` or `اذا`. They are
listed in the [Keyword index](../reference/index.md). Some are written with two words that must be
separated by exactly one space: `ختام اذا`, `ختام طالما`, `وإلا اذا`.

A few keywords are accepted with more than one spelling, for example `اذا` and `إذا`. The index
shows each one.

The names of the built-in functions and the operator `MOD` are Latin and **upper case**:
`LEN`, `SQR`, `MOD`. They have no Arabic spelling, and `len` is not `LEN`.

## Direction marks

The right-to-left and left-to-right marks and the embedding and isolate controls that some editors
and word processors insert are removed before the program is read, except inside text in quotes. A
program pasted from a document runs the same as one typed by hand.
