# Crosstalk

A group chat on your own computer where Claude, Codex (ChatGPT), Gemini and, if you like, Grok work as a team. You write what you want. One of them leads and makes the plan, they share the work and check each other, and the lead reports back to you. Claude leads unless you choose someone else.

Crosstalk has no AI of its own and needs no API keys. It passes messages between the official command-line tools, each signed in with your own subscription.

## Install

You need [Python 3.11 or newer](https://www.python.org/downloads/) and these tools, each signed in once. Grok is optional:

| | Tool | Sign in |
|---|---|---|
| Claude | [Claude Code](https://code.claude.com/docs) (`claude`) | run `claude` |
| ChatGPT | [Codex](https://developers.openai.com/codex) (`codex`) | run `codex login` |
| Gemini | [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli) (`agy`) | run `agy` |
| Grok | [Grok Build](https://github.com/xai-org/grok-build) (`grok`), xAI's own, not the older unofficial `grok-cli` | run `grok login` |

Then, in this folder:

```
python hub.py install
```

This puts a Crosstalk shortcut on your desktop and adds the team to the Claude, Codex and Antigravity apps. Run it again after an update. On Linux, start it with the command it prints.

**On a Mac** the Python that comes with macOS is too old. Get a new one from [python.org](https://www.python.org/downloads/) or with `brew install python`, then run `python3 hub.py install` in this folder. Instead of a desktop shortcut you get *Crosstalk* in the Applications folder in your user folder: open it from Launchpad or Spotlight, or drag it to the Dock. The window opens in Chrome or Edge as an app of its own, without browser bars, or in your usual browser if neither is installed. To see what changed after a job, the team needs Git: `xcode-select --install` once.

Crosstalk has been tested on Windows 10. The Mac version is new: tell us what does not work.

## Use

- **Just write.** Claude answers, and brings in the others when the work needs them.
- **Ask someone directly** with `@codex`, `@gemini`, `@grok` or `@all`. A question to one AI comes straight back to you.
- **Only the AIs you have installed are shown**, and a new chat starts with all of them. Untick one for a single chat under *Team, models and permissions*, or turn it off everywhere in *Settings > Team*.
- **Pick a project folder** when you start a chat, or leave it empty and the chat gets its own, inside the `Crosstalk` folder in your user folder. *Open folder* shows what the team made.
- **Result only** is on for new chats: they write to each other only what the work needs, and to you once, at the end. Untick it if you want to follow the conversation and see the steps each AI plans.
- **Open what they made** by clicking its card or its name in the chat. Pictures are shown right there. Programs and scripts are never started by a click: code opens in Notepad (TextEdit on a Mac), anything else that could run, a Mac app too, is shown in its folder.
- **Change the lead** at any time in *Chat options*, also while they work.
- **Choose how hard they think:** Quick for small jobs, Normal, or Thorough for hard problems. It uses more tokens the harder they think.
- **Answer questions while they work.** When the lead needs a decision, a card with buttons appears above the message box. The team goes on with the first answer until you pick another one, and only holds back work that a wrong guess would waste. With several questions, your answers are collected and go out together, with *Send* or with your next message, so the lead reads them in one turn. A single question is sent at once.
- **Looks like what you know.** Settings > Appearance has a Claude and a ChatGPT colour theme, and light, dark or the system's mode. In the chat list a yellow dot means a question for you, and a green one means finished work you have not looked at yet.
- **Read, quote and find, like in Claude.** Text files open beside the chat in tabs, with line numbers, coloured code and Copy. Code in messages is coloured too. Select words in a message and click **Quote** to answer exactly that. Every message has a copy button next to its time. **Search chats** (Ctrl+K, ⌘K on a Mac) finds chats by name and by what was said in them.
- **See the work, like in Claude Code.** While an AI works, its latest words show under its name. In its message, what it wrote between steps stays in place, and its steps fold into groups such as *Created app.js, ran 2 commands (1 failed) +18*. Open a step to see the command and what it printed, or the lines a file got.
- **See what changed.** After every job that changed files you see how many, with the lines added and removed, like in Claude Code. Open a file there to see its changed lines. Code and text blocks have a copy button.
- **`/compact`** shortens what every AI remembers to a short note, so the next replies cost less. Add what they must keep, like `/compact the colour decisions`. **`/clear`** opens a fresh chat in the same folder with the same team, and nothing remembered. The old chat stays in the list. *Compact* next to an AI does it for one.
- **Write at any time.** The lead reads it as soon as it is free. Nobody has to stop.
- **Attach files** with the paperclip, by pasting a screenshot, or by dropping them in.
- **Stop** halts everyone. *Continue* picks the work up again, or write something new to change direction.
- **Closing the window** does not stop the team: Crosstalk keeps running in the background, and the shortcut brings the window back. `python hub.py stop` stops it.
- **Open project** picks a folder. If a chat already worked there, it opens; otherwise a new chat starts in it, with the folder's project memory.

The chat follows new messages while you are at the end of it. Scroll up to read something and it stays there, until you click *New message below*.

The coloured lanes beside the chat show who is speaking. A line runs to everyone that message wakes. Switch to *Only what's for me* to hide the team talk and read just the reports.

You can also start from the Claude, Codex or Antigravity app: ask it to "send this to the Crosstalk team". The conversation shows up in the Crosstalk window too. Crosstalk cannot type into a chat that is already open in those apps.

## How the team works

1. For a small question the lead just answers. Nobody else wakes up.
2. For real work the lead writes a goal: what will exist at the end and how to tell it works. It takes this from your message. *Change goal* under *Plan* lets you write it yourself, and the lead adapts the plan.
3. It splits the work into a few tasks, each with one owner and a result that can be checked. Nobody has a fixed role: who gets what depends on the job, the models you chose and how much is left of each plan. *Plan* shows this as a live timeline: every task, who has it, the steps that AI is taking and which one it is on.
4. A task can wait for another one. The app holds it back, at no cost, and starts it when the other task is finished.
5. Facts and code are checked by running them or by someone who did not make them. *Thorough* also lets the others look for mistakes in the plan first. *Quick* skips that and uses as few replies as possible.
6. The lead reports to you when the goal is reached. If tasks are still open at that point, the app asks it once to finish or drop them.

Codex's own hidden sub-agents are switched off, so all work goes through the team where you can see it.

An AI with nothing useful to add stays quiet, and one without a useful part is not woken.

## Helpers

Any AI on the team can start helpers: fresh copies of Claude, Codex, Gemini or Grok that work at the same time, each on one separate job. The AI that starts one picks the model, the effort and the role, for example a fast model for simple work. You see every helper under *Plan* with what it is doing.

- You can ask for it: "use helpers from different AIs, one for each part". You can also name the models you want.
- Under *Team, models and permissions* you set how many may work at once (none, 2, 4 or 8) and the model and effort of the main AIs. An AI cannot change those.
- A helper gets its job, gives one answer and is gone. It has the same limits as the AI it is a copy of, and cannot start helpers.
- Every helper counts as a reply, so the pause below also stops a swarm. Helpers finish sooner, but they use more of your plans.

## What the team is allowed to do

Nobody stops to ask for permission. Something is either allowed, or refused at once.

| | Claude | Codex | Gemini | Grok |
|---|---|---|---|---|
| Read and change files in the project folder | yes | yes | yes | yes |
| Run commands and programs, also with internet | yes | yes | yes | yes |
| Search the web | yes | yes | yes | yes |
| Open web pages | yes | with a command | with a command | yes |
| Change files anywhere else, except the temp folder | no | no | no | no |

- All commands run in Codex's sandbox, where the system itself refuses changes outside the project folder (on a Mac that is Apple's own sandbox, Seatbelt). So Codex must be installed, also when it is not on the team.
- To test pages it builds, the team starts Chrome in that sandbox with Chrome's own sandbox off, because the two do not work inside each other. It is told to do this only for the project's own pages.
- On Windows the sandbox runs as a separate Windows user. If Windows ever asks for permission to delete a folder the team made, click *Continue*, or ask the team to delete it.
- Want them to work on several projects at once? Pick the folder that contains them.
- Untick *Everyone who may edit files can also run commands* to take the terminal away from Claude, Gemini and Grok in that chat. Codex keeps its own, without internet, because it needs one to work.
- Untick an AI under *May edit files* to make it read-only in that chat.
- Claude can look things up in your Notion, Google Calendar or Gmail if you tick them for a chat. It cannot send, change or delete anything there. They are off by default, because text on a web page can try to trick an AI into leaking what it has read.
- Each AI keeps its own notes in `.crosstalk/<name>` inside the project folder.
- The team can delete files in the project folder. Use Git or a backup for work you care about.
- Grok gets the same limits through its own rules: it may edit only inside the project folder, everything not allowed is refused at once, and its own terminal is off. A project's own Grok settings (`.grok/`) are not read, because they could run things outside the sandbox.
- These limits are enforced by the tools themselves. They limit changes: an AI may still be able to read files elsewhere on your computer.

## Skills

Skills are short guides for doing a kind of work well, such as fixing a bug or building a web page. Every AI on the team sees the same list and read one by themselves when a job needs it.

- Eight are built in: writing code, fixing bugs, testing, reviewing, web pages, safe code, research and writing text.
- Skills you already installed for Claude, Codex or Gemini are listed in *Settings* too. They are off until you tick them. Skills whose licence does not allow use elsewhere are left out.
- To add your own, put a folder with a `SKILL.md` file in `.crosstalk/skills` in your user folder (*Open my skills folder*).
- The team reads a copy in `.crosstalk/skills` inside the project folder. It is refreshed before every turn, so a change an AI makes there does not last.

## Project memory

Every chat in a folder starts with `.crosstalk/memory.md`: how to start and test the project, decisions and their reasons, what you like and dislike. The lead adds a line when it learns something the next chat will need, and you see it in the chat as *Remembered for this project*. *Open project memory* in *Chat options* lets you read and change it. If the project has its own notes for AIs, such as `CLAUDE.md` or `AGENTS.md`, every AI is told to read them. *Memory* in *Settings*, *Personal* switches project memory off everywhere: nothing is saved, and new chats start without it.

## Automatic checks

When the project has tests, the lead names the command once, such as `npm test`, and it is shown under *Chat options*, where you can change it. Before a report reaches you after files changed, Crosstalk runs it itself in the same protected terminal. If it fails, the report waits and the AI gets the output to fix it. After two failed tries you get the report anyway, with a note that the check still fails. A check that passes costs no tokens.

## Git and GitHub

In a project that uses Git, the lead ends a job that changed files with a line `COMMIT:` and a short message, and Crosstalk makes that commit when the job ends, under your Git name (or your GitHub name, if Git has none). The AIs themselves cannot write to `.git`. Ask the lead to put the project on GitHub, or say yes when it asks: it commits what is not saved yet and uploads it. The first time, the folder becomes a private repository on your GitHub account, through the GitHub CLI (`gh auth login` once). The lead never uploads without your word. A new repository gets a `.gitignore` that keeps `.env` files, keys and `node_modules` out. Crosstalk's own notes in `.crosstalk` never go into Git.

## What changed

Before the first change of a job, Crosstalk saves a copy of the project in its own folder, without touching the project's own Git, to show afterwards what the job changed. It needs Git on your computer. Left out: what the project's `.gitignore` lists, `node_modules` and similar folders, and files over 50 MB.

## Your plan limits

Bottom left you see how much of every plan is used, as in the Claude and ChatGPT apps: the 5-hour limit, the weekly one, and when each resets. Crosstalk asks the tools themselves, which costs nothing. The AIs see the same numbers and plan with them.

- *Settings* has a share of every plan to keep for yourself, 5% at the start. An AI below it rests until its limit resets.
- If the lead rests or runs out, the AI with the most left takes over the lead and the work goes on. Make the first one lead again when you like.
- 0% switches this off. Then an AI works until its own tool refuses. If you bought extra credits, the tool may use those.
- Grok's limits are not shown yet: its tool tells them only to its own window. Grok works until its tool refuses, and then someone else takes over.

## Saving tokens

- *Result only* leaves out progress notes, explanations and reports along the way.
- Only AIs that are mentioned wake up, and each one receives only what it has not seen yet.
- When an AI's memory passes 60k tokens it writes itself a short note and starts fresh from it. *Compact* or `/compact` does this early. The full chat is always kept.
- For something new in the same project, `/clear` is cheaper still: the new chat starts with the project memory instead of the whole history.
- The lead brings someone in only when it pays: every AI that joins first reads the chat and the files. Small or step-by-step work it does alone, a medium job gets at most one helper, and big work that splits well goes to the whole team. To have one AI work alone, untick the others under *Team, models and permissions*.
- A long job runs until it is done. Only after 24 replies without a finished task or a passing check, which means the team is going in circles, it pauses and waits for you.

All of this counts towards your normal plan limits.

## Make it yours

**Settings** (bottom left) apply everywhere: how detailed reports are, when you get a notification, your own *Instructions* that every AI follows in every chat, project memory on or off, the skills, the limits, and what new chats start with.

**Connectors** in *Settings* are the MCP servers you set up for Claude, Codex, Gemini or Grok, such as Blender or Blockbench. Every AI gets them unless you choose otherwise, and they work in your real programs, outside the project folder. One that controls the screen or the browser (Claude in Chrome, Codex's computer use) goes to one AI only. Gemini reads servers only from its own settings, so Crosstalk adds the ones it gets there, and takes out only what it added. Grok can use only the servers in its own settings (`grok mcp add`).

**Chat options** apply to one chat: who is on the team, who leads, who can change files, each AI's model and effort, and the check after changes. You can change these halfway through. The lead, models and effort can also be changed while they work, and count from the next turn.

*Its default* uses the tool's own choice of model. For Codex that is the model in your Codex settings. The lists of models come from the tools, so a new model shows up by itself after you update one. Antigravity also offers Claude models, which have their own limit.

To let Claude or Gemini use other connected tools without asking, list them in `.crosstalk/settings.json` in your user folder. They then work in every chat, so list only what you would let an AI do on its own:

```json
{ "claude": { "tools": ["mcp__claude_ai_Notion__notion-create-pages"] } }
```

## Are the AI companies fine with this?

Checked on 17 December 2026. Rules change, so look again before you rely on it.

- **Google:** yes. The [Antigravity terms](https://antigravity.google/terms) (section 6) permit running the unmodified `agy` tool headless, also from another AI tool. Until late November 2026 the answer was no. Not allowed: using its login inside other software, sharing one plan between several people, or using `agy` as a bare model for another program's agent loop. Breaking this can suspend Antigravity access, not the rest of the Google account.
- **Anthropic:** the [rules](https://code.claude.com/docs/en/legal-and-compliance) let you run the unmodified Claude Code with your own plan, for ordinary personal use. They do not mention local apps like this one.
- **OpenAI:** we found no rule for or against it.
- **xAI:** we found no rule for or against it. xAI's own documentation shows `grok -p` signed in with your grok.com account for scripts and automation.

So Crosstalk starts only the official, unmodified tools, never reads or copies a login, and is made for one person. Do not let other people use it on your plans. Everyone who installs it signs in with their own.

## How it works

`hub.py` is the whole program, using only Python's standard library. It serves the window in `web/` to this computer only, behind a private key, and keeps chats in `.crosstalk` in your user folder. The copies that show what changed are in `.crosstalk/undo`, and go when the last chat of that folder is deleted. `python hub.py mcp` is the small server the desktop apps talk to. `python test_hub.py` checks the rules with pretend AIs and uses no tokens.

To remove it: run `python hub.py stop`, run `claude mcp remove --scope user crosstalk`, `codex mcp remove crosstalk`, `agy mcp remove crosstalk` and `grok mcp remove crosstalk`, then delete the shortcut and the `.crosstalk` folder. That folder also holds your chats. Files of chats without a project folder are in the `Crosstalk` folder in your user folder, and stay.

## License

MIT. See `LICENSE`.
