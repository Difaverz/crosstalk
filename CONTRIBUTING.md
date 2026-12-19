# Working on Crosstalk

For anyone changing the code, person or AI. Read `README.md` first for what the app does.

Built on Windows 10 with Python 3.14, standard library only: no npm and no build step. Python 3.11 is the oldest that works (`tomllib`). Runs on macOS too.

## Where things are

| What | Where |
|---|---|
| Source | this folder |
| Installed copy that runs | `~/.crosstalk/app` (`hub.py`, `web/`, `skills/`) |
| Data | `~/.crosstalk/crosstalk.db` (SQLite), `known.json` (models and limits), `key` (window login: never print or share it) |
| Chats without a project folder | `~/Crosstalk/Chat N` |
| Per-project memory | `<project>\.crosstalk\memory.md` |
| Running app | `http://127.0.0.1:4517`, an Edge `--app` window (on a Mac: Chrome or Edge `--app`, started by `~/Applications/Crosstalk.app`) |

Files:
- `hub.py`: everything on the server side. HTTP server, SQLite, scheduling, prompts and the charter for the AIs, parsing of each CLI's output, Git commit and push, the list of changed files, limits, install. Modes: `python hub.py` opens the app, `serve` runs without a window, `stop`, `install`, `mcp`.
- `web/index.html`, `web/app.js`, `web/app.css`: the whole interface in plain JS.
- `test_hub.py`: fakes the AI tools, so running it costs no usage.
- `skills/`: built-in skills the AIs can use.
- `README.md`: user documentation. Keep it in step with changes.

## Workflow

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

## Design rules

- **Minimal UI, like Claude and ChatGPT.** Features are good, extra buttons are not. The AI decides and asks the user when it's unsure. Never add a control that duplicates an existing one. Example: "Just one AI" was removed because unticking the other two does the same.
- **No help text or explanations in the UI.** It feels patronising. No hints under the input, no descriptions under headings, no tooltips that explain the obvious.
- Copy the look and behaviour of Claude and ChatGPT: slim input, attachments as tiles, a big image preview, thin chat rows, side panels that resize and close by dragging their edge.
- Make it work without the user doing anything by hand. Installs restart the app by themselves.
- Never publish to GitHub, push or send anything without the user's yes. Never turn off the AIs' safety checks (no `--dangerously-*` flags), and keep writes outside the project blocked.
- Talk to the user plainly and briefly.

## How the main parts work

- **Grok** (xAI's Grok Build, `grok`) is the fourth AI. Like the others, it is shown and joins new teams only when its tool is installed and it is on in Settings (`usable()`). One turn is `grok --prompt-file <file> --output-format streaming-messages-json --permission-mode dontAsk --verbatim`, with `--allow Edit(<folder>/**)` and `Write(...)` for editors, `--disallowed-tools run_terminal_cmd,Agent`, and `MCPTool(crosstalk__run_command)` for the sandboxed terminal. `dontAsk` refuses anything not allowed at once. Never `--trust` (a project's `.grok/` hooks and servers would run) and never `--yolo`. Its stream is Claude's, so `parse_grok()` renames its tools and hands over to `parse_claude()`. `install` adds Crosstalk with `grok mcp add`, with `${CROSSTALK_RUN_IN:-}` that Grok fills in when it starts the server. Not checked against a real `grok` yet: the flags and stream come from xAI's docs for 1.0.116, and whether an `Edit(C:/...)` rule matches Windows paths is open.

- **Team:** one lead, set in Chat options, reports to the user. Others are woken by @mentions. The lead hands out work with `TASK @name:`, closes tasks with `DONE #n`, and can also write `CHECK:` (a test command), `REMEMBER:` (project memory), `COMMIT:` (the app makes a git commit), `PUSH` (upload to GitHub, only after the user's yes) and `ASK` (a question to the user). The charter text the AIs get is in `hub.py`: search for `"Beyond text"` or `TEAM`.
- **Limits:** usage is read from each CLI (`claude /usage` plus `claude auth status`, Codex `app-server` with `account/rateLimits/read`, `agy usage`). Grok's `grok usage` answers only through its background service, so Grok has none yet; `grok models` gives its models. An AI below the share the user keeps for themselves (`keep` %) rests. If the lead runs out, the AI with the most left takes over. A signed-out CLI shows in red under Plan usage (`SIGNED_OUT`).
- **Pause:** after `reply_limit` replies without a finished task. A DONE or a passing check resets the count.
- **Media:** the `MEDIA` dict, plus `SEES` read from Codex's `model/list` `inputModalities`. GPT-6.3-Astra currently reports only text and images through the Codex CLI, so video and audio go to Gemini (`agy` reads video and audio).
- **Memory:** the CLI session's context is compacted at `memory_limit`. The AI writes itself a note (`HANDOFF` prompt). `/compact` and `/clear` work in the input box.
- **Updates:** `install()` uses `ask_to_quit()`, then restarts with `serve` if a window was open (it reconnects) or with `open` if not.

## Windows and macOS

`WIN` and `MAC` in `hub.py` say where it runs. The parts that differ:
- `show()` opens the window as an Edge `--app` window on Windows and `maximize()` maximizes it through Win32 (`ctypes.windll`). On a Mac and Linux `app_browser()` finds Chrome, Edge or another Chromium browser for `--app`; without one it falls back to the default browser.
- `open_file()` opens files with Notepad or their own program and shows them in Explorer (`explorer.exe /select`). On a Mac: `open`, `open -t` for text (plain `open` would run a `.command` or `.py`) and `open -R` to show a file in Finder. A folder with an extension can be an app on a Mac, so it is only shown.
- `pick_folder()` uses a tkinter folder dialog; on a Mac the system's own one through `osascript`, because Homebrew's Python often has no tkinter.
- `install()` makes the desktop shortcut with PowerShell (`Crosstalk.lnk`); on a Mac `mac_app()` writes `~/Applications/Crosstalk.app`, a shell script that starts `hub.py open` in the background and quits, with an icon made from `icon.ico` by `sips`.
- `full_path()`: an app started from the Dock gets a bare PATH, so at start the PATH of the user's own shell is added (Homebrew, npm, nvm).
- `git_exe()`: a Mac has `/usr/bin/git` even without Git, and that one only asks to install the developer tools.
- `box_env()` sets up Git and package caches for Codex's Windows sandbox, which runs as another Windows user.
- `run_command()` runs `codex sandbox`, which picks the system's own sandbox: Windows' own, Seatbelt on a Mac, Landlock on Linux. The line goes to `cmd.exe` on Windows, to `sh` elsewhere.
- `find_cli()` looks for the `claude`, `codex` and `agy` commands, including Windows install folders.

## Safety notes

- `/api/picture` serves only real picture types from inside the project folder. Keep it that way.
- The page's CSP allows `img-src 'self' data: blob:` and nothing more.
- Never write the user's email or the `key` into files, URLs or messages.
