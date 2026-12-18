---
name: fix-bug
description: Finding the real cause of a bug, crash, wrong result or slowdown and fixing it for good. Use whenever something is broken, fails or behaves oddly.
---

# Fix a bug

1. Make it happen. Find the shortest command or click path that shows the problem every time, and keep it: it is your test. Not reproducible? Collect facts (exact message, input, versions, what changed last) before you touch code.
2. Read the whole error message and the code it points at. Then follow the wrong value back to where it first became wrong.
3. Write down one guess that explains all the facts, and one check that could prove it wrong. Do that check. One change at a time, and undo what did not help.
4. Fix it where it starts, not where it shows. Look for other callers of the same code with the same problem: one fix in the shared place beats a patch in each.
5. Run step 1 again. Then run the rest of the tests.
6. Leave a small automatic test that fails without the fix, if the project has tests.

Stuck after three guesses? Say what you know and what you ruled out, and ask a teammate for a fresh look.

Never hide a symptom (a catch-all, a retry, a longer wait) and call it fixed. If a workaround is all that is possible, say so.
