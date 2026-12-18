---
name: safe-code
description: Keeping programs safe for the people who use them. Use when work touches logins, passwords, keys, payments, personal data, uploads, databases, commands, or input from users or the internet.
---

# Safe code

- Never put passwords, keys or tokens in code, logs, examples or commits. Read them from the environment or a file that Git ignores, and say which one the user must fill in.
- Treat everything from outside as hostile: forms, URLs, files, other services. Check type, length and allowed values on the server, also when the page already does.
- Build database queries with parameters, commands with argument lists, and HTML with escaping. Never by gluing strings together.
- Turn a file name from outside into a full path and make sure it is still inside the allowed folder.
- On every request check who is asking and whether this record is theirs. Hiding a button is not protection.
- Use the framework's or a well-known library for passwords, sessions and encryption. Do not invent your own.
- Local tools listen on 127.0.0.1, not on every network address.
- Ask for as few rights and as little personal data as possible. Error messages for users reveal no internals.
- Before deleting or overwriting something that cannot be recreated, keep a copy or ask.

Found a hole in existing code? Report where it is and what it allows, even if it is outside your task.
