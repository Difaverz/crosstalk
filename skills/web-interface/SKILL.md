---
name: web-interface
description: Building or improving a web page, app screen, dashboard or other interface so it is clear, pleasant and works for everyone. Use for any HTML, CSS or UI work.
---

# Web interface

Plan
- Decide the one thing a visitor should do on each screen. It gets the most weight; everything else is quieter.
- Use real content. No filler text, invented numbers, fake reviews or decorative labels.
- Set a few shared values first (colours, text sizes, spacing, corner radius) and use only those. One accent colour. Choose a look that fits the subject, not the usual purple gradient with cards in cards.

Build
- Use the right element: button, a, label, dialog, details, table, input type. They bring keyboard and screen reader support for free.
- Group with space before lines and boxes. Lines of text 45 to 80 characters. Text contrast at least 4.5:1.
- Every control has hover, focus, pressed and disabled states. Touch targets are at least 44 px on phones.
- Anything that takes time shows progress. Empty lists say what to do next. Errors say what happened and how to fix it, next to the place.
- After an action the screen shows the new state at once, everywhere it appears.
- Movement only to explain a change, 150 to 250 ms, and off with prefers-reduced-motion.
- Words on buttons say what happens: "Save changes", not "OK".

Check
- Take screenshots at 375 px and 1280 px wide and look at them: nothing cut off, overlapping or scrolling sideways.
- Go through it with the keyboard only. Try a very long name and an empty state. Look at light and dark if both exist.
- The browser console shows no errors.
