# Crosstalk: handoff for the next AI

You are working on Crosstalk. Read this file, then `README.md`, then the code.

## What it is

A local app where Claude, Codex and Gemini work as one team in a group chat: a goal, a plan, a lead who reports to the user, and each AI with its own terminal and access to the project folder. **The bridge itself contains no AI.** It only passes messages between the official command-line tools (`claude`, `codex`, `agy`), each signed in with the user's own account.

Windows 10, Python 3.14 (`C:\Python314`), standard library only, no npm and no build step.

## Where things are

| What | Where |
|---|---|
| Source | this folder |
| Installed copy that runs | `~/.crosstalk/app` (`hub.py`, `web/`, `skills/`) |
| Data | `~/.crosstalk/crosstalk.db` (SQLite), `known.json` (models and limits), `key` (window login: never print or share it) |
| Chats without a project folder | `~/Crosstalk/Chat N` |
| Per-project memory | `<project>\.crosstalk\memory.md` |
| Running app | `http://127.0.0.1:4517`, an Edge `--app` window |

Files:
- `hub.py`: everything on the server side. HTTP server, SQLite, scheduling, prompts and the charter for the AIs, parsing of each CLI's output, Git commit and push, the list of changed files, limits, install. Modes: `python hub.py` opens the app, `serve` runs without a window, `stop`, `install`, `mcp`.
- `web/index.html`, `web/app.js`, `web/app.css`: the whole interface in plain JS.
- `test_hub.py`: fakes the AI tools, so running it costs no usage.
- `skills/`: built-in skills the AIs can use.
- `README.md`: user documentation. Keep it in step with changes.

## Workflow (do it every time)

1. Edit the files in this folder.
2. Run `node --check web/app.js`.
3. Run `python test_hub.py`. It must end with `All good.` Add one small `test_*` function for new logic.
4. Run `python hub.py install`. It copies the files into `~/.crosstalk/app` and restarts the server. If the team is working, it refuses with "busy". An open window reconnects by itself and the user never has to close anything.
5. Check that the installed files match the source, for example by comparing them with `filecmp`.

Checking the interface without touching the user's data: run a throwaway copy on another port.
```bash
export CROSSTALK_HOME="$HOME/ct-ui-home" CROSSTALK_PORT=4599
mkdir -p "$CROSSTALK_HOME/f"; printf testkey123 > "$CROSSTALK_HOME/key"
python hub.py serve &   # then insert a room with sqlite3: INSERT INTO rooms (title, folder, created) ...; INSERT INTO members (room, who) for claude/codex/gemini
# open http://127.0.0.1:4599/?key=testkey123 ; afterwards stop that process and delete ~/ct-ui-home
```
Never send real prompts to the AIs to test something: that uses the user's plan. Use the fakes in `test_hub.py`.

## Design rules (important)

- **Minimal UI, like Claude and ChatGPT.** Features are good, extra buttons are not. The AI decides and asks the user when it's unsure. Never add a control that duplicates an existing one. Example: "Just one AI" was removed because unticking the other two does the same.
- **No help text or explanations in the UI.** It feels patronising. No hints under the input, no descriptions under headings, no tooltips that explain the obvious.
- Copy the look and behaviour of Claude and ChatGPT: slim input, attachments as tiles, a big image preview, thin chat rows, side panels that resize and close by dragging their edge.
- Make it work without the user doing anything by hand. Installs restart the app by themselves.
- Never publish to GitHub, push or send anything without the user's yes. Never turn off the AIs' safety checks (no `--dangerously-*` flags), and keep writes outside the project blocked.
- Talk to the user plainly and briefly.

## How the main parts work

- **Team:** one lead, set in Chat options, reports to the user. Others are woken by @mentions. The lead hands out work with `TASK @name:`, closes tasks with `DONE #n`, and can also write `CHECK:` (a test command), `REMEMBER:` (project memory), `COMMIT:` (the app makes a git commit), `PUSH` (upload to GitHub, only after the user's yes) and `ASK` (a question to the user). The charter text the AIs get is in `hub.py`: search for `"Beyond text"` or `TEAM`.
- **Limits:** usage is read from each CLI (`claude /usage` plus `claude auth status`, Codex `app-server` with `account/rateLimits/read`, `agy usage`). An AI below the share the user keeps for themselves (`keep` %) rests. If the lead runs out, the AI with the most left takes over. A signed-out CLI shows in red under Plan usage (`SIGNED_OUT`).
- **Pause:** after `reply_limit` replies without a finished task. A DONE or a passing check resets the count.
- **Media:** the `MEDIA` dict, plus `SEES` read from Codex's `model/list` `inputModalities`. GPT-6.3-Astra currently reports only text and images through the Codex CLI, so video and audio go to Gemini (`agy` reads video and audio).
- **Memory:** the CLI session's context is compacted at `memory_limit`. The AI writes itself a note (`HANDOFF` prompt). `/compact` and `/clear` work in the input box.
- **Window:** `show()` opens Edge `--app` and `maximize()` maximizes it through Win32. `install()` uses `ask_to_quit()`, then restarts with `serve` if a window was open (it reconnects) or with `open` if not.

## Done recently (all installed, tests pass)

- Side panels can be dragged to any width, close when dragged past their minimum, and reopen by dragging or clicking the screen edge. All of it is remembered in localStorage (`panels`).
- The input box is slim and works like Claude's. When the text wraps, the text goes full width with the buttons below it, up to 200px. Attachments show as tiles inside the box: thumbnails, side scroll, an × on hover, and a click opens the viewer. Drag and drop or paste works anywhere.
- Picture results show big, like ChatGPT's, and open in the viewer. While an AI is working, the newest picture it made shows in the working row (`newest_picture`).
- Settings and Chat options keep each change as it is made; there is no Save. An outside click closes a dialog.
- *Open project* (pick a folder: opens that folder's latest chat, or starts a new chat there). The Quit button is gone; closing the window keeps the app running, and `python hub.py stop` stops it.
- Choosing the lead and opening project memory both live in Chat options. *Compact* replaces *Shorten*, and after compacting the memory bar shows the new size.
- "Only what's for me" is the default view.

## Not tested yet (needs real usage)

- Real image generation through Codex or Gemini inside a chat.
- Real repository creation through `gh` on PUSH. This would create a real repository, so ask the user first.
- A real drag of files from Explorer, and the live picture preview during a real AI run.
- A brand-new window opening maximized from nothing. So far it was only tested by reusing an existing window.

## Safety notes

- `/api/picture` serves only real picture types from inside the project folder. Keep it that way.
- The page's CSP allows `img-src 'self' data: blob:` and nothing more.
- Never write the user's email or the `key` into files, URLs or messages.
