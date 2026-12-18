---
name: test-work
description: Checking that something really works before saying so, and writing tests worth keeping. Use before handing over any program, page, script or data, and when asked for tests.
---

# Test it

Check the result against the goal, not against the code.

- Run the real thing from a clean start, the way the user will. "It should work" is not a result.
- Try: the normal case, an empty one, a wrong one, a very large or long one, doing it twice, and stopping halfway if it saves anything.
- Look at the output itself: open the file, read the numbers, view a screenshot of the page. An exit code of 0 proves little.
- Compare numbers with a second, independent way of working them out.

Tests worth keeping

- Test what the user relies on, through the same door they use. Not private details that may change.
- One test, one behaviour, with a name that says what should be true.
- See each new test fail once, for the right reason, before you trust it.
- Fixed input, no waiting on the clock, no internet, no order between tests.
- Use the test tool the project already has. No project tool? One plain script that stops with an error is enough.

Report exactly: what you ran, what happened, what you did not check. Never weaken or skip a failing test to make it pass.
