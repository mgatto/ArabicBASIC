# ArabicBASIC examples

UTF-8 **`.bas`** programs in Arabic syntax. They are the sample programs that ship with the
installers, the ones in the desktop app's **File → Open example** menu, and the ones quoted in the
[user guide](../docs/user/src/samples.md). Every one of them runs, and a test checks that each one
prints what `src/test/resources/examples/NAME.out` says.

| Program | Shows |
|---|---|
| `HELLO_Ar.bas` | variables and `اطبع` |
| `ARITHMETIC_Ar.bas`, `MATH_Ar.bas`, `STRINGS_Ar.bas` | operators, math and text functions |
| `CONDITIONAL_Ar.bas`, `GRADE_Ar.bas`, `BOOLEAN_Ar.bas` | `اذا`, `وإلا اذا`, `ايضاً`, `ام`, `ليس` |
| `LOOP_Ar.bas`, `FOR_STEP_Ar.bas`, `TABLE_Ar.bas`, `WHILE_Ar.bas` | `لكل` and `طالما` |
| `ARRAY_Ar.bas`, `STACK_Ar.bas` | `مصفوفة`, `مكدس` |
| `FUNCTION_Ar.bas` | `دالّة` and `اجري` |
| `INPUT_Ar.bas`, `GRADE_Ar.bas` | `ادخل` (their answers are in `NAME.in` next to the expected output) |

Run one from the repository root after `mvn package`:

```bash
java -jar target/ArabicBASIC-*-jar-with-dependencies.jar examples/HELLO_Ar.bas
```

(The glob matches the fat JAR whose version follows `<version>` in `pom.xml`.)

The old programs that use Latin keywords (`LET`, `IF`, …) do not parse any more and are kept in
[`admin/archive/`](../admin/archive/). They are not shipped.
