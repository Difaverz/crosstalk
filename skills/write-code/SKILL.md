---
name: write-code
description: How to add or change code so it works, fits the project and stays small. Use for any new feature, script, refactor or change to existing code.
---

# Write code

1. Read before you write. Open the files the change touches, find who calls them, and look for something in the project that already does part of the job. Use it.
2. Say in one sentence what will be different for the user when it works. Build that and nothing around it: no options, layers or files "for later".
3. Prefer, in this order: what the project already has, the standard library, a feature of the platform, a dependency that is already installed, a few new lines. Add a dependency only when writing it yourself would be long or risky.
4. Match the project: its names, structure, formatting and way of handling errors, even where you would choose differently.
5. Handle what can really go wrong at the edges: user input, files, network, other programs. Do not guard against things that cannot happen.
6. Run it. Use it the way the user will, including one wrong input and one empty case. Run the existing tests.
7. Read your own change once more as a stranger would. Remove debug output, dead code and comments that repeat the code. Comment only why something surprising is the way it is.

Hand over with: what changed, in which files, how you checked it, what you did not check.
