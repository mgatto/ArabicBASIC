# طالما — conditional loop

`طالما` ("as long as") repeats statements while a condition holds.

## Syntax

```arabicbasic
طالما <condition>
    <statements>
ختام طالما
```

## Behaviour

- The condition is tested before every pass, so the body may never run.
- Make sure something in the body changes the condition; otherwise the loop never ends. Use
  **Stop** in the desktop app to end a loop that does not.
- A condition that is not a Boolean is true, so `طالما ٥` never ends.
- `ختام طالما` is written with exactly one space.

## Example

```arabicbasic
{{#include ../../../../examples/WHILE_Ar.bas}}
```

```text
{{#include ../../../../src/test/resources/examples/WHILE_Ar.out}}
```
