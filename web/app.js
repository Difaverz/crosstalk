"use strict";
const $ = id => document.getElementById(id);
const AI = { claude: "Claude", codex: "Codex", gemini: "Gemini", grok: "Grok" };
const PACES = { quick: ["Quick", "Small jobs, light on your limits"], normal: ["Normal", "Most work"], thorough: ["Thorough", "Hard problems, heavy on your limits"] };
const EFFORTS = { "": "Team setting", low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Maximum", ultra: "Ultra" };
let LANES = [];
// Only the AIs this computer has are shown, and the ones already in a chat
const usable = k => state.installed[k] && !state.preferences.off.includes(k);
const lanesFor = s => ["you", ...Object.keys(AI).filter(k => usable(k) || s.rooms.some(r => r.crew.includes(k)))];

// The look is kept in this browser, and set before anything is drawn
const look = () => Object.assign(document.documentElement.dataset, { theme: localStorage.theme || "", mode: localStorage.mode || "" });
look();

let room = Number(localStorage.room) || 0, state = null, rev = 0, shown = 0, first = true, poll = null, sending = false, version = null;

// Everything an AI writes goes through here as text, never as HTML.
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k !== null && k !== undefined && k !== false));
  return e;
}

/* ---------- talking to the hub ---------- */

async function call(path, body) {
  const r = await fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const out = await r.json();
  if (!r.ok) throw new Error(out.error);
  return out;
}

function fail(message) {
  $("error").textContent = message || "";
  $("error").hidden = !message;
}

const act = (path, body) => call(path, body).then(() => fail(""), x => fail(x.message));

async function listen() {
  for (;;) {
    poll = new AbortController();
    try {
      const r = await fetch(`/api/state?room=${room}&rev=${rev}`, { signal: poll.signal });
      const s = await r.json();
      if (r.status === 401) return fail(s.error);
      if (state === null) fail("");
      version ??= s.version;
      if (version !== s.version && !text.value && !files.length) return location.reload();     // Crosstalk was updated
      const back = state === null;
      state = s;
      rev = s.rev;
      const p = s.preferences;      // the look is kept with Crosstalk, so every window and browser shows the same
      if (p.theme !== null && !prefs.open) { localStorage.theme = p.theme; localStorage.mode = p.mode || ""; look(); }
      if (back) ask();
      if (room && s.room !== room) { open(0); continue; }
      render();
      if (!document.hidden) await new Promise(ok => setTimeout(ok, 150));     // browsers slow timers down in the background
    } catch (x) {
      if (x.name === "AbortError") continue;
      fail("Crosstalk is not running. Start it again from its shortcut, and this page will reconnect.");
      state = null;
      rev = 0;
      await new Promise(ok => setTimeout(ok, 2000));
    }
  }
}

// Search finds chats by name and by what was said in them. Ctrl+K jumps here, Escape clears it.
let found = null, searching = 0, seenAt = JSON.parse(localStorage.seenAt || "null");
const marked = (text, words) => {
  const at = text.toLowerCase().indexOf(words.toLowerCase());
  return at < 0 || !words ? [text] : [text.slice(0, at), el("mark", {}, text.slice(at, at + words.length)), text.slice(at + words.length)];
};
$("search").oninput = () => {
  clearTimeout(searching);
  const words = $("search").value.trim();
  if (!words) { found = null; return state && render(); }
  searching = setTimeout(async () => {
    try {
      const r = await call("search", { words });
      if ($("search").value.trim() === words) { found = new Map(r.found.map(x => [x.room, x.snippet])); if (state) render(); }
    } catch (x) { fail(x.message); }
  }, 150);
};
$("search").onkeydown = e => {
  if (e.key === "Escape" && $("search").value) { e.stopPropagation(); $("search").value = ""; $("search").oninput(); }
  if (e.key === "Enter") $("chat-list").querySelector("button")?.click();
};

function open(id) {
  room = id;
  setQuote(null);
  if (!id) newTeam = null;
  localStorage.room = id;
  rev = shown = 0;
  first = stick = true;
  peek = null;
  top_ = 0;
  $("latest").hidden = true;
  $("messages").replaceChildren();
  $("working").replaceChildren();
  drawer(null);
  showReading();
  $("goal-form").hidden = true;
  $("edit-goal").hidden = false;
  fail("");
  if (state) { state = { ...state, room: 0, messages: [], members: [], tasks: [], questions: [] }; render(); }
  poll?.abort();
  $("text").focus();
}

/* ---------- scrolling ---------- */

// The chat follows what is new while you are near the end. Scroll up to read, and it leaves you there.
const box = $("scroll");
let stick = true, top_ = 0;
function toEnd() { box.scrollTop = box.scrollHeight; top_ = box.scrollTop; }
function follow(on) {
  stick = on;
  if (on) { toEnd(); $("latest").classList.remove("news"); }
  $("latest").hidden = on || !room;
}
function where() {
  if (box.scrollHeight - box.scrollTop - box.clientHeight < 120) { if (!stick) { stick = true; $("latest").hidden = true; $("latest").classList.remove("news"); } }
  else if (box.scrollTop < top_ - 1) { stick = false; $("latest").hidden = !room; }     // only the user moves it up
  top_ = box.scrollTop;
}
box.addEventListener("scroll", where);
const grown = new ResizeObserver(() => { if (stick && room) toEnd(); });     // a new message, a longer status line, or a question card that takes room
for (const e of [box, $("messages"), $("working")]) grown.observe(e);
$("latest").onclick = () => { follow(true); text.focus(); };

/* ---------- drawing ---------- */

const asked = {};       // open questions per chat, to notice a new one
const working = {};     // chats where the team is at work, to notice when one finishes
function announce(now, title) {
  if (document.hasFocus() || !("Notification" in window) || Notification.permission !== "granted") return;
  const n = new Notification(title, { body: now.title, icon: "/icon.svg", tag: "chat-" + now.id });
  n.onclick = () => { window.focus(); if (room !== now.id) open(now.id); n.close(); };
}

const aside = m => m.sender in AI && m.wakes.length > 0;     // the team talking among themselves

function day(seconds) {
  const d = new Date(seconds * 1000), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

const memo = {};
function changed(name, value) {
  const now = JSON.stringify(value);
  return memo[name] !== now && (memo[name] = now, true);
}

function redraw(where, ...kids) {       // keeps the keyboard where it was
  const at = [...where.querySelectorAll("button")].indexOf(document.activeElement);
  where.replaceChildren(...kids);
  if (at >= 0) where.querySelectorAll("button")[at]?.focus({ preventScroll: true });
}

function note(words) {
  $("note").textContent = words;
  $("note").hidden = false;
  clearTimeout(note.timer);
  note.timer = setTimeout(() => { $("note").hidden = true; }, 4000);
}

function render() {
  const wanted = lanesFor(state);
  if (wanted.join() !== LANES.join()) { LANES = wanted; document.documentElement.style.setProperty("--lanes", LANES.length); }
  if (changed("models", [state.models, state.default_models])) for (const f of [newTeam, editTeam, defaultTeam]) f?.models();
  if (changed("limits", [state.limits, state.preferences.keep, state.preferences.off, new Date().toDateString()])) $("limits").replaceChildren(...plans());
  const now = state.rooms.find(r => r.id === room);
  seenAt ||= Object.fromEntries(state.rooms.map(r => [r.id, r.last || r.created]));      // first time: everything counts as seen
  if (now && state.room === room && (now.last || 0) > (seenAt[room] || 0)) { seenAt[room] = now.last; localStorage.seenAt = JSON.stringify(seenAt); }
  const unseen = r => r.id !== room && !r.active && !r.busy.length && !r.asks && (r.last || 0) > (seenAt[r.id] || 0);
  if (changed("rooms", [room, state.rooms.map(r => [r.id, r.title, r.busy, r.asks, unseen(r), day(r.last || r.created)]), found && [...found]])) {
    const list = found ? state.rooms.filter(r => found.has(r.id)) : state.rooms;
    $("chat-list").replaceChildren(...list.map(r => {
      const b = el("button", { type: "button", title: `${r.title || "Untitled"}\n${day(r.last || r.created)}` }, el("span", { class: "label" }, r.title || "Untitled"),
        r.asks ? el("i", { class: "state ask", role: "img", "aria-label": "Has a question for you" }) : unseen(r) ? el("i", { class: "state done", role: "img", "aria-label": "Finished, not looked at yet" }) : "");
      if (found?.get(r.id)) b.append(el("small", { class: "snippet" }, ...marked(found.get(r.id), $("search").value.trim())));
      if (r.busy.length) b.append(el("span", { class: "dots", title: r.busy.map(w => AI[w]).join(", ") + " working" }, ...r.busy.map(w => el("i", { class: w }))));
      if (r.id === room) b.setAttribute("aria-current", "page");
      b.onclick = () => open(r.id);
      return b;
    }), ...found && !list.length ? [el("p", { class: "none" }, "No chats found")] : []);
  }
  $("title").textContent = now ? now.title || "Untitled" : "New chat";
  $("folder").textContent = now ? now.folder : "";
  $("start").hidden = !!now;
  $("view").hidden = !now || state.room !== room || !state.messages.some(aside);     // nothing to hide, no switch
  if (changed("on", [state.preferences.off, state.installed])) newTeam = null;
  if (changed("defaults", state.preferences.defaults) || !newTeam) newTeam = teamForm($("new-team"), newTeam?.touched() ? newTeam.read() : { ...state.preferences.defaults, editors: Object.keys(AI), lookup: [], commands: true }, true, newTeam?.touched());
  $("options").hidden = $("open-folder").hidden = $("team").hidden = $("show-team").hidden = !now;
  $("stop").hidden = !now || !now.busy.length;
  $("paused").hidden = !now || !now.paused || now.busy.length > 0;
  $("why").textContent = now?.paused === 2 ? "You stopped the team. Continue, or write something new." : "The team is waiting for your go-ahead.";
  const wants = state.preferences.notify;
  for (const r of state.rooms) {
    if (r.asks > asked[r.id] && wants !== "off") announce(r, AI[r.lead] + " has a question");
    else if (working[r.id] && !r.active && wants !== "off") announce(r, r.paused || r.asks ? "The team needs you" : "The team is done");
    working[r.id] = r.active;
    asked[r.id] = r.asks;
  }
  $("messages").dataset.empty = !room ? "" : !now || state.room !== room ? "Opening the chat" : "";
  if (!now || state.room !== room) { $("questions").replaceChildren(); delete memo.questions; return; }
  show(now);
  if (!first) where();        // the browser may not have told us yet that the user scrolled
  for (const k in replies) if (k.startsWith(room + "/") && !state.questions.some(x => key(x) === k)) delete replies[k];     // answered elsewhere
  if (changed("questions", [room, state.questions, now.active, state.questions.map(x => replies[key(x)])])) questions(now);

  const fresh = state.messages.filter(m => m.id > shown);
  for (const m of fresh) {
    const row = message(m);
    if (!first) row.classList.add("fresh");
    $("messages").append(row);
    shown = m.id;
  }
  const busy = [...state.members.filter(m => m.run), ...state.tasks.filter(t => t.run).map(t => ({ who: t.owner, run: t.run, n: t.n }))];
  if (changed("working", [room, busy.map(m => [m.who, m.n, m.run])])) {
    $("working").replaceChildren(...busy.map(m => el("li", { class: "msg " + m.who }, lanes(m.who, []),
      el("div", { class: "head" }, el("span", { class: "name" }, called(m.who, m.n))), m.run.said && el("div", { class: "said" }, m.run.said), el("div", { class: "doing" }, m.run.activity), m.run.picture && preview(m.run.picture))));
  }
  if (changed("side", { ...state, rev: 0, messages: state.messages.length })) {
    redraw($("members"), ...state.members.filter(m => now.crew.includes(m.who)).map(m => member(m, now)));
    const done = state.tasks.filter(t => t.done_by).length;
    $("progress").textContent = state.tasks.length ? `${done} of ${state.tasks.length} done` : "";
    $("goal").hidden = !now.goal || !$("goal-form").hidden;
    $("edit-goal").textContent = now.goal ? "Change goal" : "Write a goal yourself";
    $("goal").replaceChildren(el("b", {}, "Goal: "), ...inline(now.goal));
    redraw($("tasks"), ...timeline(now));
  }
  if (first || fresh.some(m => m.sender === "you")) follow(true);
  else if (stick) toEnd();
  else if (fresh.length) $("latest").classList.add("news");          // a dot on the arrow: something new below
  if (!first && document.hidden && fresh.length) document.title = "New message - Crosstalk";
  const report = fresh.findLast(m => m.sender in AI && !m.wakes.length);
  if (!first && now.active && wants === "reports" && report) announce(now, AI[report.sender] + " wrote to you");
  first = false;
  tick();
}

/* How much is left of every plan, and when it fills up again */
function plans() {
  const when = t => { const d = new Date(t * 1000); return t - Date.now() / 1000 < 43200 ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { weekday: "short" }); };
  const rows = Object.keys(AI).filter(k => usable(k) && (state.limits[k].length || state.signed_out[k])).map(k => el("div", { class: "plan " + k }, el("span", { class: "name" }, AI[k]),
    state.signed_out[k] && el("small", { class: "out" }, state.signed_out[k]),
    ...state.limits[k].map(x => {
      const low = x.left < Math.max(state.preferences.keep, 1), used = 100 - x.left, words = `${used}% of the ${x.name} limit used${x.reset ? ", resets " + new Date(x.reset * 1000).toLocaleString([], { weekday: "long", hour: "2-digit", minute: "2-digit" }) : ""}${low ? `. ${AI[k]} rests until then` : ""}`;
      return el("div", { class: "limit" + (low ? " low" : ""), title: words }, el("span", {}, x.name === "weekly" ? "Week" : x.name.replace("-hour", " h")), el("meter", { min: 0, max: 100, value: used, "aria-label": AI[k] + ": " + words }), el("b", {}, used + "%"), el("small", {}, x.reset ? when(x.reset) : ""));
    })));
  return rows.length ? [el("h2", {}, "Plan usage"), ...rows] : [];
}
const ask = () => { if (!document.hidden && state) call("refresh", {}).catch(() => {}); };     // the hub asks at most once a minute
setInterval(ask, 300000);

// Answers wait here until you send them together, so the lead reads them in one go. A single question goes out at once.
const replies = JSON.parse(localStorage.replies || "{}"), key = x => room + "/" + x.n;
const mine = () => state.questions.filter(x => key(x) in replies);
function reply(x, words) {
  replies[key(x)] = words;
  localStorage.replies = JSON.stringify(replies);
  if (state.questions.length === 1) sendAnswers().catch(e => fail(e.message));
  else render();
}
async function sendAnswers(words = "") {
  const these = mine();
  await call("answer", { room, answers: these.map(x => [x.n, replies[key(x)]]), text: words });
  for (const x of these) delete replies[key(x)];
  localStorage.replies = JSON.stringify(replies);
  fail("");
}
function questions(now) {
  const cards = new Map([...$("questions").children].map(c => [c.dataset.key, c]));      // keep a half-typed answer
  const next = state.questions.find(x => !(key(x) in replies)), total = state.questions.length;
  const rows = state.questions.map((x, i) => {
    if (!(key(x) in replies)) {
      const card = cards.get(key(x))?.classList.contains("done") === false ? cards.get(key(x)) : question(x, now);
      card.hidden = x !== next;
      card.querySelector(".more").textContent = total > 1 ? `Question ${i + 1} of ${total}` : "";
      return card;
    }
    const change = el("button", { type: "button", class: "plain" }, "Change");
    change.onclick = () => { delete replies[key(x)]; localStorage.replies = JSON.stringify(replies); render(); };
    return el("li", { class: "done" }, el("span", {}, ...inline(x.text)), el("b", {}, replies[key(x)] || "You decide"), change);
  });
  const ready = mine().length;
  if (ready) {
    const send = el("button", { type: "button", class: next ? "" : "primary" }, `Send ${ready === 1 ? "this answer" : ready + " answers"}`);
    send.onclick = () => { send.disabled = true; sendAnswers().catch(e => { fail(e.message); send.disabled = false; }); };
    rows.push(el("li", { class: "send" }, send));
  }
  const had = $("questions").contains(document.activeElement);
  $("questions").replaceChildren(...rows);
  if (had) ($("questions").querySelector("li:not([hidden]):not(.done) button, .send button"))?.focus({ preventScroll: true });
}

function question(x, now) {
  const own = el("input", { "aria-label": "Your own answer", placeholder: "Or type your own answer", autocomplete: "off" });
  const send = words => reply(x, words);
  const card = el("li", { class: now.lead }, el("small", { class: "more" }), el("p", {}, el("b", { class: "name" }, AI[now.lead] + " asks: "), ...inline(x.text)),
    el("div", { class: "answers" }, ...x.options.map((o, i) => {
      const b = el("button", { type: "button", class: i ? "" : "first" }, o);
      b.onclick = () => send(o);
      return b;
    }), (() => { const b = el("button", { type: "button" }, "You decide"); b.onclick = () => send(""); return b; })()),
    x.options.length && el("small", {}, `Until you answer, they go on with “${x.options[0]}”.`));
  const form = el("form", { class: "row" }, own, el("button", {}, "Answer"));
  form.onsubmit = e => { e.preventDefault(); if (own.value.trim()) send(own.value.trim()); else own.focus(); };
  card.append(form);
  card.dataset.key = room + "/" + x.n;
  return card;
}

function goalForm(show) {
  const now = state?.rooms.find(r => r.id === room);
  $("goal-form").hidden = !show;
  $("edit-goal").hidden = show;
  $("goal").hidden = show || !now?.goal;
  if (show) { $("new-goal").value = now?.goal || ""; $("new-goal").focus(); }
}
$("edit-goal").onclick = () => goalForm(true);
$("goal-cancel").onclick = () => { goalForm(false); $("edit-goal").focus(); };
$("goal-form").onsubmit = async e => {
  e.preventDefault();
  const goal = $("new-goal").value.trim(), now = state.rooms.find(r => r.id === room);
  if (goal && goal !== now.goal) await act("goal", { room, goal });
  goalForm(false);
};

/* The plan as a timeline: every task, the steps its AI is taking, and the report at the end. What is done, and what comes
   after the next task, fold away, so a long plan shows what happens now. */
const unfolded = new Set(), shown_ = JSON.parse(localStorage.folds || "{}");
function timeline(now) {
  const nodes = state.tasks.map(t => {
    const run = t.run || state.members.find(m => m.who === t.owner && m.run?.task === t.n)?.run;
    const how = t.done_by === "dropped" ? "dropped" : t.done_by ? "done" : run ? "working" : t.waits.length ? "waits for " + t.waits.map(n => "#" + n).join(", ") : t.roadmap ? "not finished" : "up next";
    return node({ key: room + "/" + t.n, who: t.owner, name: `#${t.n} ${called(t.owner)}${t.helper ? " helper" : ""}`, how, run, road: run ? run.roadmap : t.roadmap, what: t.text,
      brain: t.helper ? [t.role, brain(t.owner, now, t)].filter(Boolean).join(", ") : "" });
  });
  for (const m of state.members) if (m.run && !state.tasks.some(t => t.n === m.run.task && t.owner === m.who)) nodes.push(node({ who: m.who, name: AI[m.who], how: "working", run: m.run, road: m.run.roadmap }));
  if (!nodes.length) return [el("li", { class: "none" }, "No plan yet")];
  const done = nodes.filter(n => n.classList.contains("done")), next = nodes.filter(n => n.classList.contains("next")), current = nodes.filter(n => n.classList.contains("now"));
  const out = [...fold("done", done, `${done.length} done`), ...current, ...next.slice(0, 1), ...fold("later", next.slice(1), `${next.length - 1} more after that`)];
  if (state.tasks.length) out.push(node({ who: now.lead, name: AI[now.lead] + " reports to you", how: now.active || now.paused || state.tasks.some(t => !t.done_by) ? "last" : "done" }));
  return out;
}
function fold(name, nodes, words) {
  if (nodes.length < 2) return nodes;               // one line is not worth a fold
  const open = !!shown_[name], b = el("button", { type: "button", "aria-expanded": open }, el("span", { class: "top" }, el("span", { class: "name" }, words), el("small", {}, open ? "Hide" : "Show")));
  b.onclick = () => {
    shown_[name] = !open;
    localStorage.folds = JSON.stringify(shown_);
    redraw($("tasks"), ...timeline(state.rooms.find(r => r.id === room)));
  };
  return [el("li", { class: "fold " + name }, b), ...(open ? nodes : [])];
}

function node({ key, who, name, how, run, road, what, brain }) {
  const kind = { done: "done", dropped: "done dropped", working: "now" }[how] || "next", li = el("li", { class: who + " " + kind });
  const head = [el("span", { class: "name" }, name), how === "last" ? "" : el("small", {}, how), run && el("time", { "data-since": run.started })];
  const steps = road && el("ol", { class: "steps" }, ...road.steps.map((s, i) => {
    const step = el("li", { class: i + 1 < road.at ? "done" : i + 1 === road.at ? "now" : "next" }, s);
    if (i + 1 === road.at) step.setAttribute("aria-current", "step");
    return step;
  }));
  if (!what) li.append(el("div", { class: "top" }, ...head));
  else {
    const b = el("button", { type: "button", title: "Show all of it" }, el("span", { class: "top" }, ...head), brain && el("span", { class: "brain" }, brain), el("span", { class: "what" }, ...inline(what)));
    const show = () => { li.classList.toggle("open", unfolded.has(key)); b.setAttribute("aria-expanded", unfolded.has(key)); };
    b.onclick = () => { unfolded.has(key) ? unfolded.delete(key) : unfolded.add(key); show(); };
    li.append(b);
    show();
  }
  if (steps) li.append(steps);
  if (run) li.append(el("p", { class: "doing" }, run.activity));
  return li;
}

function lanes(who, wakes) {
  wakes = wakes.filter(w => LANES.includes(w) && w !== who);
  const g = el("div", { class: "lanes", "aria-hidden": "true" }, ...LANES.map(l => el("span", { class: "lane " + l })));
  if (!LANES.includes(who)) who = null;
  if (who) {
    const at = [who, ...wakes].map(w => LANES.indexOf(w)), from = Math.min(...at), span = Math.max(...at) - from;
    if (span) {
      const wire = el("span", { class: "wire " + who });
      wire.style.setProperty("--from", from);
      wire.style.setProperty("--span", span);
      g.append(wire);
    }
    g.append(...wakes.map(w => el("span", { class: "ring " + w })), el("span", { class: "dot " + who }));
  }
  return g;
}

function message(m) {
  const app = m.sender.startsWith("app:");
  const kind = app ? "you" : m.sender;
  const name = app ? m.sender.slice(4) + " (desktop app)" : m.sender in AI ? called(m.sender, m.helper) : m.sender === "you" ? "You" : "";
  const when = new Date(m.created * 1000);
  const to = m.sender === "system" ? "" : m.wakes.length ? "to " + m.wakes.map(w => AI[w] || w).join(", ").replace(/, (?=[^,]*$)/, " and ") : m.sender in AI ? "to you" : "";
  const row = el("li", { class: "msg " + kind }, lanes(kind, m.wakes));
  if (aside(m)) row.dataset.aside = "";
  const time = el("time", { dateTime: when.toISOString(), title: when.toLocaleString() }, when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  const [own, notes] = split((m.changed ? m.text.replace(/^\d+ files? changed\.\s*/, "") : m.text), m.sender === state.rooms.find(r => r.id === room)?.lead);
  let cost = "";
  if (m.sender in AI) {
    const helper = m.helper && state.tasks.find(t => t.n === m.helper), by = helper && brain(m.sender, state.rooms.find(r => r.id === room), helper);
    cost = `${by ? by + ", " : ""}${Math.round(m.secs)} s, ${kilo(m.tokens)} tokens`;
  }
  if (name) row.append(el("div", { class: "head" }, el("span", { class: "name" }, name), el("small", {}, to), el("small", {}, time),
    cost && el("small", { class: "cost" }, cost), own && copyButton(() => own, "Copy message")));
  names = new Map(m.files.flatMap(f => f.as.map(n => [n, f.path])));
  pictures = new Set(m.files.filter(f => f.card && f.picture).flatMap(f => f.as));
  if (m.steps.length) row.append(work(m));
  if (own) row.append(el("div", { class: "body" }, ...markdown(own)));
  else if (m.changed) row.classList.add("joined");                // just the list of changed files, right below the work
  if (notes.length) row.append(noted(notes));
  names = new Map(); pictures = new Set();
  const cards = m.files.filter(f => f.card);
  if (cards.length) row.append(el("ul", { class: "results", "aria-label": "Files" }, ...cards.map(fileCard)));
  if (m.changed) row.append(changes(m));
  return row;
}

// What an AI notes for the app (memory, the check, Git) folds into one row like a step. The lead's question has its own card.
const NOTE = /^[\s>*-]*(REMEMBER|CHECK|COMMIT|ASK)\W*:[ \t*`]*(.+?)[ \t*`]*$|^[\s>*-]*(PUSH)\W*$/;
function split(text, lead) {
  const keep = [], notes = [];
  let code = false;
  for (const l of text.split("\n")) {
    if (/^\s*```/.test(l)) code = !code;
    const n = !code && l.match(NOTE);
    if (!n || n[1] === "ASK" && !lead) keep.push(l);
    else if (n[1] !== "ASK" && n[1] !== "REMEMBER") notes.push([n[1] || n[3], n[2] || ""]);       // memory is kept quietly
  }
  return [keep.join("\n").replace(/\n{3,}/g, "\n\n").trim(), notes];
}
function noted(notes) {
  const kinds = { CHECK: ["Check after changes", "set the check"], COMMIT: ["Saving in Git", "saving in Git"], PUSH: ["Uploading to GitHub", "uploading to GitHub"] };
  const words = [...new Set(notes.map(([k]) => k))].map(k => kinds[k][1]).join(", ");
  return el("details", { class: "steps-group" }, el("summary", {}, words[0].toUpperCase() + words.slice(1)),
    el("ul", {}, ...notes.map(([k, v]) => el("li", {}, el("div", { class: "row note" }, el("span", { class: "label" }, kinds[k][0]), k === "CHECK" ? el("code", {}, v) : el("span", {}, ...inline(v)))))));
}

// The work before the answer, folded into one row like Claude's "Worked for 13m": inside, what the AI wrote between its steps and the steps in groups.
const took = s => s < 60 ? `${Math.max(1, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;
function work(m) {
  const out = el("div", { class: "work" });
  let group = [];
  const close = () => { if (group.length) out.append(steps(m, group)); group = []; };
  m.steps.forEach((s, n) => { if (s.say) { close(); out.append(el("div", { class: "say" }, ...markdown(s.say))); } else group.push([s, n]); });
  close();
  return el("details", { class: "steps-group worked" }, el("summary", {}, m.secs ? "Worked for " + took(m.secs) : "The work"), out);
}
const lines = (plus, minus) => [plus ? el("span", { class: "plus" }, "+" + plus) : "", minus ? el("span", { class: "minus" }, "−" + minus) : ""];
function steps(m, group) {
  // "Created app.js, ran 2 commands (1 failed) +18 −3"
  const count = new Map(), file = ["Read", "Edited", "Wrote", "Created"], plural = { Ran: ["ran a command", "commands"], Read: ["", "files"], Edited: ["", "files"],
    Wrote: ["", "files"], Created: ["", "files"], Searched: ["searched", "times"], Found: ["found files", "times"], Listed: ["listed a folder", "folders"] };
  for (const [s] of group) { const verb = plural[s.do.split(" ")[0]] ? s.do.split(" ")[0] : "other"; count.set(verb, [...(count.get(verb) || []), s]); }
  const parts = [...count].map(([verb, all]) => verb === "other" ? `${all.length} other ${all.length === 1 ? "step" : "steps"}`
    : all.length === 1 ? (file.includes(verb) ? all[0].do : plural[verb][0]) : `${verb.toLowerCase()} ${all.length} ${plural[verb][1]}`);
  const words = parts.map((x, i) => i ? x[0].toLowerCase() + x.slice(1) : x).join(", "), failed = group.filter(([s]) => s.failed).length;
  const sum = k => group.reduce((t, [s]) => t + (s[k] || 0), 0);
  const rows = group.map(([s, n]) => {
    const head = [el("span", { class: "what" }, s.do), ...lines(s.plus, s.minus), s.failed ? el("span", { class: "failed" }, "Failed") : ""];
    if (!s.more) return el("li", {}, el("div", { class: "row" }, ...head));
    const d = el("details", {}, el("summary", { class: "row" }, ...head));
    d.ontoggle = async () => {
      if (!d.open || d.children.length > 1) return;
      try { d.append(detail((await call("step", { room, message: m.id, n })).detail)); fail(""); } catch (x) { d.open = false; fail(x.message); }
    };
    return el("li", {}, d);
  });
  return el("details", { class: "steps-group" }, el("summary", {}, words[0].toUpperCase() + words.slice(1), failed ? ` (${failed} failed)` : "", ...lines(sum("plus"), sum("minus"))), el("ul", {}, ...rows));
}
// A step's details: lines a file got, as green and red rows, or a command and what it printed
function detail(text) {
  const all = text.split("\n");
  if (all.every(l => /^[+-]/.test(l))) {
    let n = 0;
    return el("div", { class: "diff", tabIndex: 0 }, ...all.map(l => el("div", { class: l[0] === "+" ? "add" : "del" }, el("span", { class: "ln" }, String(l[0] === "+" ? ++n : "")), l.slice(1) || " ")));
  }
  return codeBlock(text);
}

// Which files one job changed and how many lines, like Claude Code. Opening a file shows its changed lines.
function changes(m) {
  const c = m.changed, n = (v, k) => v ? el("span", { class: k }, (k === "plus" ? "+" : "−") + v) : "";
  const row = ([, f, plus, minus]) => {
    if (plus == null) return el("li", { class: "changed-file" }, el("span", { class: "path" }, f));      // not text, or from before line counts
    const d = el("details", {}, el("summary", {}, el("span", { class: "path" }, f), n(plus, "plus"), n(minus, "minus")));
    d.ontoggle = async () => {
      if (!d.open || d.children.length > 1) return;
      try { d.append(diffView((await call("diff", { room, message: m.id, file: f })).diff)); fail(""); } catch (x) { d.open = false; fail(x.message); }
    };
    return el("li", { class: "changed-file" }, d);
  };
  return el("details", { class: "changes" },
    el("summary", {}, `${c.count} ${c.count === 1 ? "file" : "files"} changed`, n(c.plus, "plus"), n(c.minus, "minus")),
    el("ul", {}, ...c.files.map(row), c.count > c.files.length && el("li", { class: "changed-file" }, `and ${c.count - c.files.length} more`)));
}
// Git's diff as rows: line number, then the line, green when added and red when removed.
function diffView(text) {
  const rows = [];
  let old = 0, now = 0, started = false;
  for (const l of text.replace(/\r/g, "").split("\n")) {
    const hunk = l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if (hunk) { if (started) rows.push(el("div", { class: "gap" }, "⋯")); [old, now, started] = [+hunk[1], +hunk[2], true]; continue; }
    if (!started || !l || l[0] === "\\") continue;                  // Git's header, and its "No newline at end of file"
    const kind = { "+": "add", "-": "del" }[l[0]] || "";
    rows.push(el("div", { class: kind }, el("span", { class: "ln" }, String(kind === "del" ? old : now)), l.slice(1) || " "));
    if (kind !== "add") old++;
    if (kind !== "del") now++;
  }
  return el("div", { class: "diff", tabIndex: 0 }, ...rows);
}

// A block of text or code, with a button to copy it.
function copyButton(get, label = "Copy") {
  const b = el("button", { type: "button", class: "copy", "aria-label": label, title: label });
  b.innerHTML = '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/></svg><svg viewBox="0 0 20 20"><path d="m4 10.5 4 4 8-9"/></svg>';
  b.onclick = async () => {
    const text = get();
    try { await navigator.clipboard.writeText(text); } catch {                  // where the clipboard API is refused, the copy command still works
      const put = e => { e.clipboardData.setData("text/plain", text); e.preventDefault(); };
      document.addEventListener("copy", put);
      const ok = document.execCommand("copy");
      document.removeEventListener("copy", put);
      if (!ok) return fail("Could not copy.");
    }
    b.classList.add("done");
    setTimeout(() => b.classList.remove("done"), 1500);
  };
  return b;
}
function codeBlock(text, lang) {
  return el("div", { class: "code" }, el("pre", { tabIndex: 0 }, el("code", {}, ...spans(paint(text, lang)))), copyButton(() => text));
}

// Code in colour, like Claude's: comments, strings, numbers and keywords. Plain text stays plain.
const KEYWORDS = new Set(("and as async await break case catch class const continue def default defer del do elif else enum except export extends false " +
  "finally fn for from func function global go if impl import in interface is lambda let match mut new nil none None not null or package pass pub raise " +
  "return self static struct switch this throw true True False try type typeof undefined use var void while with yield fi then done esac echo").split(" "));
const EXT = { py: "py", ps1: "ps1", sh: "sh", bash: "sh", yml: "yaml", yaml: "yaml", toml: "toml", ini: "ini", rb: "rb", r: "r", txt: "text", md: "text", log: "text", csv: "text",
  html: "html", htm: "html", xml: "html", svg: "html", vue: "html" };
function paint(code, lang = "") {
  lang = (EXT[lang.toLowerCase()] ?? lang).toLowerCase();
  if (code.length > 300000 || /^(text|plain|txt|markdown|md|log|csv|output)$/.test(lang)) return [["", code]];
  const hash = /^(py|python|sh|bash|zsh|shell|console|ps1|powershell|pwsh|yaml|toml|ini|rb|ruby|r|dockerfile|makefile|conf)$/.test(lang);
  const slash = !hash && lang && lang !== "html";
  const comment = [slash && String.raw`\/\*[\s\S]*?\*\/|\/\/[^\n]*`, hash && String.raw`(?<![\w$])#[^\n]*`, lang === "html" && String.raw`<!--[\s\S]*?-->`,
    !lang && String.raw`^[ \t]*(?:\/\/|# )[^\n]*`].filter(Boolean).join("|") || "(?!)";
  const string = String.raw`"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|` + "`(?:\\\\.|[^`\\\\])*`";
  const rule = new RegExp(`(${comment})|(${string})|` + String.raw`(\b0x[\da-fA-F]+\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_$][\w$]*)`, "gm");
  const out = [];
  let at = 0;
  for (const m of code.matchAll(rule)) {
    const kind = m[1] ? "t-c" : m[2] ? "t-s" : m[3] ? "t-n" : KEYWORDS.has(m[4]) ? "t-k" : "";
    if (!kind) continue;
    if (m.index > at) out.push(["", code.slice(at, m.index)]);
    out.push([kind, m[0]]);
    at = m.index + m[0].length;
  }
  if (at < code.length) out.push(["", code.slice(at)]);
  return out;
}
const spans = parts => parts.map(([c, t]) => c ? el("span", { class: c }, t) : t);

let names = new Map(), pictures = new Set();     // what the message being drawn calls its files -> where they are, and which pictures show big below it
// Text files open beside the chat in tabs, with line numbers, colours and Copy, like in Claude. Other files open in their own program.
let reading = [], readingAt = 0;
async function showFile(path) {
  try {
    const r = await call("read", { room, path });
    if (r.open) return openFile(path, false);
    fail("");
    reading = reading.filter(f => f.path !== path).slice(-7);
    reading.push({ path, text: r.text, room });
    readingAt = reading.length - 1;
    showReading();
    $("reader-body").focus({ preventScroll: true });
  } catch (x) { fail(x.message); }
}
function showReading() {
  reading = reading.filter(f => f.room === room);
  $("reader").hidden = !reading.length;
  if (!reading.length) return;
  readingAt = Math.min(readingAt, reading.length - 1);
  const f = reading[readingAt], ext = f.path.includes(".") ? f.path.split(".").pop() : "text";
  $("reader").querySelector(".tabs").replaceChildren(...reading.map((t, i) => {
    const tab = el("button", { type: "button", role: "tab", "aria-selected": i === readingAt, title: t.path }, t.path.split("/").pop());
    tab.onclick = () => { readingAt = i; showReading(); };
    const x = el("button", { type: "button", class: "x", "aria-label": "Close " + t.path.split("/").pop(), title: "Close" }, "×");
    x.onclick = () => { reading.splice(i, 1); if (readingAt >= i && readingAt) readingAt--; showReading(); if (!reading.length) text.focus(); };
    return el("span", { class: "tab" }, tab, x);
  }));
  $("reader-path").textContent = f.path;
  $("reader-path").title = f.path;
  $("reader-copy").replaceChildren(copyButton(() => f.text, "Copy file"));
  $("reader-open").onclick = () => openFile(f.path, false);
  const lines = [];
  let line = [];
  for (const [c, t] of paint(f.text, ext)) t.split("\n").forEach((piece, i) => {
    if (i) { lines.push(line); line = []; }
    if (piece) line.push(c ? el("span", { class: c }, piece) : piece);
  });
  lines.push(line);
  const body = $("reader-body");
  body.style.setProperty("--gut", String(lines.length).length + "ch");
  body.classList.toggle("wrap", EXT[ext.toLowerCase()] === "text" || ext === "text");
  body.replaceChildren(el("pre", {}, el("code", {}, ...lines.map(l => el("span", { class: "l" }, ...l)))));
  body.scrollTo(0, 0);
}
async function openFile(path, show) {
  try { const r = await call("open", { room, path, show }); fail(""); if (r.note) note(r.note); } catch (x) { fail(x.message); }
}
const size = n => n < 1000 ? n + " bytes" : n < 1e6 ? Math.round(n / 1000) + " KB" : (n / 1e6).toFixed(1) + " MB";
function fileCard(f) {
  const name = f.path.split("/").pop(), kind = f.size < 0 ? "Folder" : name.includes(".") ? name.split(".").pop().toUpperCase() : "File";
  if (f.picture) {          // shown big, like a picture in ChatGPT; a click shows it full size here
    const src = `/api/picture?room=${room}&path=${encodeURIComponent(f.path)}`, img = el("img", { src, alt: name, loading: "lazy" });
    const big = el("button", { type: "button", class: "shot", "aria-label": "Show " + name }, img), chip = (words, show) => {
      const b = el("button", { type: "button", class: "chip", "aria-label": words, title: words });
      b.innerHTML = show ? '<svg viewBox="0 0 20 20"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H8l1.5 1.5h6A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z"/></svg>' : '<svg viewBox="0 0 20 20"><path d="M11.5 4H16v4.5M16 4l-7 7M14 12.5V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h2.5"/></svg>';
      b.onclick = () => openFile(f.path, show);
      return b;
    };
    big.onclick = () => { $("viewer").querySelector("img").src = src; $("viewer").showModal(); };
    const li = el("li", { class: "picture" }, big, el("div", { class: "chips" }, chip("Open in its own program", false), chip("Show in folder", true)));
    img.onerror = () => li.replaceWith(fileCard({ ...f, picture: false }));
    return li;
  }
  // like Claude's: an icon in a tile, the name, and below it only the type
  const tile = el("span", { class: "tile" });
  tile.innerHTML = f.size < 0 ? '<svg viewBox="0 0 20 20"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H8l1.5 1.5h6A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z"/></svg>'
    : '<svg viewBox="0 0 20 20"><path d="M11.5 3H6a1.5 1.5 0 0 0-1.5 1.5v11A1.5 1.5 0 0 0 6 17h8a1.5 1.5 0 0 0 1.5-1.5V7z"/><path d="M11.5 3v4h4M7.5 11h5M7.5 13.5h3.5"/></svg>';
  const open = el("button", { type: "button", class: "open", title: `Open ${f.path}${f.size >= 0 ? " (" + size(f.size) + ")" : ""}` }, tile, el("span", { class: "words" }, el("b", {}, name), el("small", {}, kind)));
  open.onclick = () => showFile(f.path);
  const where = el("button", { type: "button", class: "where-is", title: "Show in folder", "aria-label": "Show " + name + " in its folder" });
  where.innerHTML = '<svg viewBox="0 0 20 20"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H8l1.5 1.5h6A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z"/></svg>';
  where.onclick = () => openFile(f.path, true);
  return el("li", {}, open, f.size >= 0 && where);
}
function preview([path, at]) {      // the newest picture an AI made while it is still working
  const b = el("button", { type: "button", class: "peek", "aria-label": "Open " + path }, el("img", { src: `/api/picture?room=${room}&path=${encodeURIComponent(path)}&v=${at}`, alt: "" }));
  b.onclick = () => openFile(path, false);
  return b;
}
function fileLink(label, name) {
  const b = el("button", { type: "button", class: "file", title: "Open " + names.get(name) }, label), path = names.get(name);
  b.onclick = () => showFile(path);
  return b;
}

/* "Codex helper #4", and which model and effort it uses */
const called = (who, helper) => AI[who] + (helper ? " helper #" + helper : "");
const modelName = (who, id) => ((id ? state?.models[who].find(([k]) => k === id)?.[1] || id : state?.default_models[who]) || "").split(",")[0];
// How hard a model can think. If we do not know which one the tool takes by itself: what all of them can do.
function efforts(who, id) {
  const known = state.models[who].find(([k, n]) => id ? k === id : n === state.default_models[who]), lists = known ? [known[2]] : state.models[who].map(m => m[2]).filter(l => l.length);
  return Object.entries(EFFORTS).filter(([k]) => !k || !lists.length || lists.every(l => l.includes(k)));
}
function brain(who, now, t) {
  const model = t?.model || now.models[who], effort = t?.effort || now.efforts[who] || { quick: "low", thorough: "high" }[now.pace];
  return [modelName(who, model), effort && EFFORTS[effort].toLowerCase() + " effort"].filter(Boolean).join(", ");
}

const kilo = n => n < 1000 ? String(n) : (n / 1000).toFixed(n < 10000 ? 1 : 0) + "k";

function member(m, now) {
  // its helpers are one-off jobs with their own memory, so they show here as a count, not in the memory bar
  const mine = state.tasks.filter(t => t.owner === m.who && t.helper), busy = mine.filter(t => t.run).length, did = mine.filter(t => t.done_by && t.done_by !== "dropped").length;
  const box = el("div", { class: "member " + m.who + (m.run || busy ? " busy" : "") });
  const top = el("div", { class: "top" }, el("i"), el("span", { class: "name" }, AI[m.who]));
  if (m.run) top.append(el("time", { "data-since": m.run.started }));
  const doing = state.preferences.off.includes(m.who) ? "Turned off in Settings" : !state.installed[m.who] ? "Its command-line tool is not installed" : m.run ? (m.run.task ? `Working on #${m.run.task}` : "Working") : m.waiting || state.tasks.some(t => t.owner === m.who && !t.helper && t.waits.length) || state.tasks.some(t => t.giver === m.who && t.run) ? "Waiting for the others" : now.lead === m.who ? "Leads and reports to you"
    : busy ? `${busy} ${busy === 1 ? "helper" : "helpers"} working` : !m.active && !m.condensed && did ? `Did ${did} helper ${did === 1 ? "job" : "jobs"}`
    : !m.active && !m.condensed && state.messages.some(x => x.sender === now.lead) ? "Not needed so far" : "Ready";
  box.append(top, el("p", {}, doing));
  if (brain(m.who, now)) box.append(el("p", {}, brain(m.who, now)));
  if (m.active || m.condensed) {
    const tidy = el("button", { type: "button", disabled: !!m.run || !m.active }, "Compact");
    tidy.onclick = () => act("clean", { room, who: m.who });
    box.append(el("meter", { min: 0, max: state.preferences.memory_limit, value: m.memory, "aria-label": "Memory in use" }),
      el("div", { class: "memory" }, el("span", { class: "label" }, `Memory ${kilo(m.memory)} of ${kilo(state.preferences.memory_limit)}`), tidy));
  }
  return box;
}

function tick() {
  for (const t of document.querySelectorAll("[data-since]")) {
    const s = Math.max(0, Math.floor(Date.now() / 1000 - t.dataset.since));
    t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { document.title = "Crosstalk"; ask(); } });

/* ---------- a small, safe subset of Markdown ---------- */

const ALIAS = { chatgpt: "codex", gpt: "codex", xai: "grok" };

function inline(text) {
  const out = [], rule = /`([^`\n]+)`|\*\*(.+?)\*\*|!?\[([^\]\n]*)\]\(<?([^)\n>]+)>?\)|(https?:\/\/[^\s<>)\]]+[^\s<>)\].,;:!?])|(?<![\w@./-])@(\w+)/g;
  let at = 0;
  for (const m of text.matchAll(rule)) {
    const who = m[6] && (ALIAS[m[6].toLowerCase()] || m[6].toLowerCase());
    if (m[6] && !(who in AI) && !["all", "team", "everyone"].includes(who)) continue;
    out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    const url = m[4] || m[5];
    if (m[1]) out.push(names.has(m[1]) ? fileLink(m[1], m[1]) : el("code", {}, m[1]));
    else if (m[2]) out.push(el("strong", {}, ...inline(m[2])));
    else if (url && /^https?:/i.test(url)) out.push(el("a", { href: url, target: "_blank", rel: "noreferrer noopener" }, m[3] || url));
    else if (url) out.push(names.has(url) ? fileLink(m[3] || url, url) : el("code", {}, m[3] || url));
    else out.push(el("span", { class: "name " + (who in AI ? who : "you") }, m[0]));
  }
  out.push(text.slice(at));
  return out;
}

const FILE = /^[\s>*-]*FILE\W*:[ \t`*"]*(.+?)[`*"]*[ \t]*$/;      // shown as a card below the message
function markdown(text) {
  const out = [], lines = text.replace(/\r/g, "").split("\n");
  const cells = l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
  const bullet = /^\s*[-*+]\s+/, number = /^\s*\d+[.)]\s+/, special = /^\s*(```|#{1,6}\s|>|[-*+]\s|\d+[.)]\s|\|)/;
  const list = (tag, mark, i, start) => {
    const items = [];
    while (i < lines.length && mark.test(lines[i]) && !FILE.test(lines[i])) {
      let item = lines[i++].replace(mark, "");
      while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !special.test(lines[i])) item += " " + lines[i++].trim();
      items.push(el("li", {}, ...inline(item)));
    }
    out.push(el(tag, tag === "ol" ? { start } : {}, ...items));
    return i;
  };
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    const task = l.match(/^[\s>*-]*(?:TASK|HELPER)\W+@(\w+)/), finished = l.match(/^[\s>*-]*(DONE|DROP)\W+(#?\d+(?:[\s,&#]|and|\d)*)\W*(.*)$/), goal = l.match(/^[\s>*#-]*GOAL\W*:[\s*]*(.+)$/), ask = l.match(/^[\s>*#-]*ASK\W*:[\s*]*(.+?)[\s*]*(?:\[[^\]]+\])?[\s*]*$/), remember = l.match(/^[\s>*-]*REMEMBER\W*:[\s*]*(.+)$/), check = l.match(/^[\s>*-]*CHECK\W*:[ \t*`]*(.+?)[ \t*`]*$/), commit = l.match(/^[\s>*-]*COMMIT\W*:[ \t*`]*(.+?)[ \t*`]*$/);
    if (!l.trim() || /^\s*([-*_]\s*){3,}$/.test(l) || names.has(l.match(FILE)?.[1]) || pictures.has(l.match(/^\s*!\[[^\]\n]*\]\(<?([^)\n>]+?)>?\)\s*$/)?.[1])) i++;
    else if (FILE.test(l)) { out.push(el("p", {}, "File: ", el("code", {}, l.match(FILE)[1]))); i++; }
    else if (finished) { out.push(el("p", { class: "finished" }, `${finished[1] === "DONE" ? "Finished" : "Dropped"}: ${finished[2].match(/\d+/g).map(n => "#" + n).join(", ")}${finished[3] ? ". " + finished[3] : ""}`)); i++; }
    else if (goal) { out.push(el("p", {}, el("strong", {}, "Goal: "), ...inline(goal[1].replace(/\*\*/g, "")))); i++; }
    else if (ask) { out.push(el("p", {}, el("strong", {}, "Question: "), ...inline(ask[1]))); i++; }
    else if (remember) i++;
    else if (check) { out.push(el("p", { class: "finished" }, "Check after changes: ", el("code", {}, check[1]))); i++; }
    else if (commit) { out.push(el("p", { class: "finished" }, "To save in Git: ", ...inline(commit[1]))); i++; }
    else if (/^[\s>*-]*PUSH\W*$/.test(l)) { out.push(el("p", { class: "finished" }, "Uploading to GitHub")); i++; }
    else if (/^\s*```/.test(l)) {
      const code = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      out.push(codeBlock(code.join("\n"), l.trim().slice(3).trim().split(/\s/)[0]));
    } else if (task) {
      const who = ALIAS[task[1].toLowerCase()] || task[1].toLowerCase();
      out.push(el("p", { class: "task " + (who in AI ? who : "system") }, ...inline(l.replace(/^[\s>*-]+/, "").replace(/^TASK\W+(?=@)/, "").replace(/^HELPER\W+(?=@)/, "Helper ").replace(/\*\*/g, ""))));
      i++;
    } else if (/^\s*#{1,6}\s/.test(l)) { out.push(el("h3", {}, ...inline(l.replace(/^\s*#+\s+/, "").replace(/\*\*/g, "")))); i++; }
    else if (/^\s*>/.test(l)) {
      const quote = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(el("blockquote", {}, ...markdown(quote.join("\n"))));
    } else if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+$/.test(lines[i + 1] || "")) {
      const table = el("table", {}, el("tr", {}, ...cells(l).map(c => el("th", {}, ...inline(c)))));
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) table.append(el("tr", {}, ...cells(lines[i]).map(c => el("td", {}, ...inline(c)))));
      out.push(el("div", { class: "scrollx", tabIndex: 0 }, table));
    } else if (bullet.test(l)) i = list("ul", bullet, i);
    else if (number.test(l)) i = list("ol", number, i, parseInt(l, 10));
    else {
      const p = el("p", {}, ...inline(l));
      for (i++; i < lines.length && lines[i].trim() && !special.test(lines[i]) && !/^[\s*]*((TASK|HELPER)\W+@|(DONE|DROP)\W+#?\d|(GOAL|ASK|FILE|REMEMBER|CHECK)\W*:)/.test(lines[i]); i++) p.append(el("br"), ...inline(lines[i]));
      out.push(p);
    }
  }
  return out;
}

/* ---------- writing ---------- */

const text = $("text"), suggest = $("suggest");
let picked = 0;

let tallAt = 0;          // how long the text was when it got too long for one line; a little shorter and it goes back
function grow() {
  if (!CSS.supports("field-sizing", "content")) { text.style.height = "auto"; text.style.height = text.scrollHeight + "px"; }
  const box = text.closest(".box"), n = text.value.length;
  if (!tallAt && text.scrollHeight > 40) tallAt = n;
  else if (tallAt && n < tallAt * .9 && !text.value.includes("\n")) tallAt = 0;
  box.classList.toggle("tall", !!tallAt);
}

const COMMANDS = { compact: "Compact every AI's memory. Add what they must keep", clear: "A fresh chat: same folder and team, nothing remembered" };
function offer() {
  const typed = text.value.slice(0, text.selectionStart), command = typed.match(/^\/([\w-]*)$/);
  if (command) return list([...room ? Object.entries(COMMANDS) : [], ...(state?.skills || []).map(x => [x.name, x.about])]
    .filter(([k]) => k.startsWith(command[1].toLowerCase())).map(([k, r]) => [k, "/" + k, r, "/" + k + " "]));
  const m = typed.match(/(?:^|\s)@(\w*)$/);
  const crew = state?.rooms.find(r => r.id === room)?.crew || newTeam?.read().crew || Object.keys(AI);
  const all = [...Object.entries(AI).filter(([k]) => crew.includes(k)).map(([k, n]) => [k, n, modelName(k, (state?.rooms.find(r => r.id === room) || newTeam?.read())?.models[k])]), ["all", "Everyone", "The whole team answers"]];
  return list(m ? all.filter(([k]) => k.startsWith(m[1].toLowerCase())).map(([k, n, r]) => [k, n, r, "@" + k + " "]) : []);
}
function list(hits) {
  suggest.hidden = !hits.length;
  picked = Math.min(picked, Math.max(hits.length - 1, 0));
  suggest.replaceChildren(...hits.map(([k, n, r, put], i) => {
    const b = el("button", { type: "button", role: "option", tabIndex: -1, id: "pick-" + k }, el("span", { class: "name " + (k in AI ? k : "you") }, n), el("small", {}, r));
    b.setAttribute("aria-selected", i === picked);
    b.onmousedown = e => { e.preventDefault(); mention(put); };
    return b;
  }));
  if (hits.length) text.setAttribute("aria-activedescendant", "pick-" + hits[picked][0]); else text.removeAttribute("aria-activedescendant");
  suggest.children[picked]?.scrollIntoView({ block: "nearest" });
  return hits;
}

function mention(put) {
  const at = text.selectionStart, before = text.value.slice(0, at).replace(/[@/][\w-]*$/, put);
  text.value = before + text.value.slice(at);
  text.setSelectionRange(before.length, before.length);
  picked = 0;
  offer();
}

text.oninput = () => { if (state) fail(""); picked = 0; grow(); offer(); };
text.onblur = () => { suggest.hidden = true; };
text.onkeydown = e => {
  if (!suggest.hidden) {
    const hits = offer();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); picked = (picked + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; return offer(); }
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); return mention(hits[picked][3]); }
    if (e.key === "Escape") { suggest.hidden = true; return; }
  }
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("composer").requestSubmit(); }
};

// Select words in a message and Quote puts them above your reply, so the team knows what you answer
let quoted = null;
function setQuote(q) {
  quoted = q;
  $("quote").hidden = !q;
  $("quote").querySelector("p").replaceChildren(...q ? [el("b", {}, q.who + ": "), q.text] : []);
}
$("quote").querySelector(".x").onclick = () => { setQuote(null); text.focus(); };
function chosen() {
  const s = getSelection(), words = s.toString().trim();
  if (!words || !s.rangeCount) return null;
  const r = s.getRangeAt(0), msg = r.commonAncestorContainer.parentElement?.closest("#messages .msg");
  return msg && { who: msg.querySelector(".head .name")?.textContent || "", text: words.slice(0, 2000), at: r.getBoundingClientRect() };
}
const quoteIt = $("quote-it");
document.addEventListener("selectionchange", () => { if (!chosen()) quoteIt.hidden = true; });
$("messages").addEventListener("pointerup", () => setTimeout(() => {
  const c = chosen();
  quoteIt.hidden = !c;
  if (c) {
    quoteIt.style.left = Math.min(Math.max(c.at.left + c.at.width / 2 - 36, 8), innerWidth - 90) + "px";
    quoteIt.style.top = (c.at.top > 60 ? c.at.top - 44 : c.at.bottom + 8) + "px";
  }
}));
$("scroll").addEventListener("scroll", () => { quoteIt.hidden = true; }, { passive: true });
quoteIt.onpointerdown = e => e.preventDefault();               // keeps the selection
quoteIt.onclick = () => {
  const c = chosen();
  if (c) setQuote(c);
  getSelection().removeAllRanges();
  quoteIt.hidden = true;
  text.focus();
};

$("composer").onsubmit = async e => {
  e.preventDefault();
  const words = text.value.trim();
  if (sending) return;
  if (!words && !files.length) { fail("Write what you need first."); return text.focus(); }
  if (state?.preferences.notify !== "off" && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  sending = $("send").disabled = true;
  try {
    const command = room && !files.length && words.match(/^\/(compact|clear)(?:\s+([\s\S]*))?$/i);
    if (command) {
      if (command[1].toLowerCase() === "compact") note((await call("compact", { room, keep: command[2] || "" })).note);
      else await fresh(command[2]);
      text.value = "";
      grow();
      return;
    }
    let to = room;
    if (!to) to = (await call("new", { folder: $("new-folder").value.trim(), ...newTeam.read() })).room;
    const saved = [];
    for (const f of files) saved.push(await upload(to, f));
    const quote = quoted ? (quoted.who + ": " + quoted.text).split("\n").map(l => "> " + l).join("\n") + "\n\n" : "";
    const all = quote + [words || (mine().length ? "" : "Have a look at this."), ...saved.map(p => "Attached file: `" + p + "`")].join("\n").trim();
    if (room && mine().length) await sendAnswers(all);         // your answers and the message go out as one
    else await call("say", { room: to, text: all });
    text.value = "";
    files = [];
    setQuote(null);
    showFiles();
    grow();
    fail("");
    if (!room) {
      $("new-folder").value = "";
      newTeam = null;
      open(to);
    }
  } catch (x) { fail(x.message || "The message was not sent. Is Crosstalk still running?"); } finally {
    sending = $("send").disabled = false;
    text.focus();
  }
};

// Start over in the same folder with the same team. The old chat stays in the list.
async function fresh(words) {
  const r = state.rooms.find(x => x.id === room);
  if (!state.messages.length) return note("This chat is already empty.");
  const id = (await call("new", { folder: r.folder, editors: r.editors, lookup: r.lookup, commands: r.commands, lead: r.lead, crew: r.crew, pace: r.pace,
    models: r.models, efforts: r.efforts, helpers: r.helpers, quiet: r.quiet })).room;
  if (words?.trim()) await call("say", { room: id, text: words.trim() });
  open(id);
  note("A fresh chat in the same folder. The old one is still in the list.");
}

/* ---------- attachments: button, paste or drop ---------- */

let files = [];

function showFiles() {
  $("files").hidden = !files.length;
  $("files").replaceChildren(...files.map((f, i) => {
    const x = el("button", { type: "button", class: "x", "aria-label": "Remove " + f.name, title: "Remove" }, "×");
    x.onclick = () => { URL.revokeObjectURL(f.url); files.splice(i, 1); showFiles(); text.focus(); };
    if (!f.type.startsWith("image/")) return el("li", { title: f.name }, el("div", { class: "face" }, (f.name.split(".").pop() || "File").slice(0, 5).toUpperCase()), el("small", {}, f.name), x);
    const face = el("button", { type: "button", class: "face", "aria-label": "Show " + f.name }, el("img", { src: f.url ||= URL.createObjectURL(f), alt: "" }));
    face.onclick = () => { $("viewer").querySelector("img").src = f.url; $("viewer").showModal(); };
    return el("li", {}, face, x);
  }));
}
$("viewer").onclick = () => $("viewer").close();

function add(list) {
  for (const f of list) {
    if (f.size >= 30e6) fail(`${f.name} is over 30 MB. Put it in the project folder instead.`);
    else files.push(f);
  }
  showFiles();
}

async function upload(to, f) {
  const r = await fetch(`/api/attach?room=${to}&name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: f });
  const out = await r.json();
  if (!r.ok) throw new Error(out.error);
  return out.path;
}

$("attach").onclick = () => $("file").click();
$("file").onchange = e => { add(e.target.files); e.target.value = ""; text.focus(); };
document.onpaste = e => { if (e.clipboardData.files.length && !e.target.closest?.("dialog")) { e.preventDefault(); add(e.clipboardData.files); text.focus(); } };
const drop = document.querySelector(".box");
document.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
document.ondragleave = e => { if (!e.relatedTarget) drop.classList.remove("over"); };
document.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); add(e.dataTransfer.files); };

/* ---------- buttons and settings ---------- */

let newTeam = null, editTeam = null, defaultTeam = null, forms = 0;

// One form for the team, used for a new chat, an existing chat and the defaults.
function teamForm(box, v, folded, changed = false) {
  const id = "t" + forms++, input = {}, tick = (on, label) => el("input", { type: "checkbox", checked: on, "aria-label": label });
  const fill = (s, options, value) => {
    s.replaceChildren(...options.map(([k, n]) => el("option", { value: k }, n)));
    if (value && !options.some(([k]) => k === value)) s.append(el("option", { value }, EFFORTS[value] || value));
    s.value = value || "";
    return s;
  };
  const choose = (options, value, label) => fill(el("select", { "aria-label": label }), options, value);
  const models = k => [["", state.default_models[k] ? `Its default (${state.default_models[k]})` : "Its default"], ...state.models[k].map(m => m.slice(0, 2))];
  const pace = el("fieldset", { class: "pace" }, ...Object.entries(PACES).map(([k, [n, why]]) =>
    el("label", {}, el("input", { type: "radio", name: id, value: k, checked: k === v.pace }), el("b", {}, n), el("small", {}, why))));
  pace.setAttribute("aria-label", "How hard the team thinks");
  const here = Object.entries(AI).filter(([k]) => v.crew.includes(k) || (v.lookup ? usable(k) : state.installed[k]));      // Settings shows the ones turned off too
  for (const [k, n] of Object.entries(AI)) {
    const i = input[k] = { on: tick(v.crew.includes(k), n + " is on the team"), edit: tick(v.editors.includes(k), n + " can change files"),
      model: choose(models(k), v.models[k], "Model for " + n), effort: choose(efforts(k, v.models[k]), v.efforts[k], "Effort for " + n) };
    i.model.onchange = () => { const can = efforts(k, i.model.value); fill(i.effort, can, can.some(([e]) => e === i.effort.value) ? i.effort.value : ""); };
    const cell = (label, ...kids) => el("td", { "data-label": label }, ...kids);
    i.row = el("tr", {}, el("td", {}, el("span", { class: "name " + k }, n)), cell("On the team", el("label", {}, i.on)),
      cell("May edit files", el("label", {}, i.edit)), cell("Model", i.model), cell("Effort", i.effort));
  }
  const lead = choose(here, v.lead, "Who leads");
  const look = ["Notion", "Google Calendar", "Gmail"].map(n => [n, tick(v.lookup?.includes(n), "Claude can look things up in " + n)]);
  const helpers = choose([["0", "None"], ["2", "Up to 2 at once"], ["4", "Up to 4 at once"], ["8", "Up to 8 at once"]], String(v.helpers ?? 4), "Helpers");
  const quiet = el("input", { type: "checkbox", checked: v.quiet });
  const commands = tick(v.commands, "Everyone who may edit files can also run commands");
  const details = el("details", { open: !folded || !!box.querySelector("details")?.open },
    el("summary", {}, "Team, models and permissions"),
    el("table", {}, el("thead", {}, el("tr", {}, ...["", "On the team", "May edit files", "Model", "Effort"].map(h => el("th", {}, h)))), el("tbody", {}, ...here.map(([k]) => input[k].row))),
    el("div", { class: "pair" }, el("span", {}, "Who leads, makes the plan and reports to you"), lead),
    el("div", { class: "pair" }, el("span", {}, "Helpers the AIs may start for separate jobs"), helpers),
    v.lookup && el("fieldset", {}, el("legend", {}, "Terminal"), el("label", {}, commands, "Everyone who may edit files can also run commands")),
    v.lookup && el("fieldset", {}, el("legend", {}, "Claude can look things up in your"), ...look.map(([n, i]) => el("label", {}, i, n))));
  const read = () => ({ pace: pace.querySelector(":checked").value, lead: lead.value, helpers: Number(helpers.value), quiet: quiet.checked, crew: Object.keys(AI).filter(k => input[k].on.checked),
    editors: Object.keys(AI).filter(k => input[k].edit.checked), lookup: look.filter(([, i]) => i.checked).map(([n]) => n), commands: commands.checked,
    models: Object.fromEntries(Object.keys(AI).map(k => [k, input[k].model.value])), efforts: Object.fromEntries(Object.keys(AI).map(k => [k, input[k].effort.value])) });
  const sync = () => {
    for (const k in AI) {
      input[k].row.classList.toggle("off", !input[k].on.checked);
      input[k].row.hidden = !v.lookup && !input[k].on.checked;
      input[k].on.disabled = lead.value === k;
      input[k].on.title = lead.value === k ? "The lead is always on the team" : "";
      for (const x of ["edit", "model", "effort"]) input[k][x].disabled = !input[k].on.checked;
    }
  };
  lead.onchange = () => { input[lead.value].on.checked = true; sync(); if (folded) render(); };
  box.className = "team-form";
  box.replaceChildren(pace, el("label", { class: "quiet" }, quiet, el("span", {}, el("b", {}, "Result only"), el("small", {}, "One report at the end. Saves tokens."))), details);
  box.onchange = () => { changed = true; sync(); if (folded) render(); };
  sync();
  return { read, ticks: () => here.map(([k, n]) => [k, n, input[k].on]), touched: () => changed, models() { for (const k in AI) { const i = input[k]; fill(i.model, models(k), i.model.value); fill(i.effort, efforts(k, i.model.value), i.effort.value); } } };
}

let view = localStorage.shown === "all" ? "all" : "me", peek = null;       // peek: chosen for this chat, until another one is opened
function show(now) {       // a "Result only" chat starts with just what is meant for the user
  const which = peek || (now?.quiet ? "me" : view);
  document.body.classList.toggle("only-me", which === "me");
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === which);
}
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => {
  const now = state.rooms.find(r => r.id === room);
  peek = b.dataset.view;
  if (!now?.quiet) view = localStorage.shown = peek;
  show(now);
  follow(true);
};

$("new").onclick = () => open(0);
$("stop").onclick = () => { $("stop").disabled = true; act("stop", { room }).then(() => { $("stop").disabled = false; }); };
$("resume").onclick = () => act("resume", { room });
$("open-folder").onclick = () => act("folder", { room });
$("open-memory").onclick = () => act("memory", { room });

// A folder you or someone else worked in: back to its latest chat, or a new chat there. Its .crosstalk notes come along.
$("open-project").onclick = async () => {
  let r;
  try { r = await call("pick", {}); } catch (x) { return fail(x.message); }
  if (!r.folder) return;
  const same = p => p.replace(/[\\/]+$/, "").replaceAll("\\", "/").toLowerCase() === r.folder.replace(/[\\/]+$/, "").replaceAll("\\", "/").toLowerCase();
  const last = state.rooms.filter(x => same(x.folder)).sort((a, b) => (b.last || b.created) - (a.last || a.created))[0];
  if (last) return open(last.id);
  open(0);
  $("new-folder").value = r.folder;
};

// On narrow windows the chats and the team slide in. Escape, or going back to the conversation, closes them.
const drawers = ["chats", "team"];
function drawer(which) {
  for (const d of drawers) {
    document.body.classList.toggle("show-" + d, d === which);
    $("show-" + d).setAttribute("aria-expanded", d === which);
  }
  if (which) $(which).focus();
}
// On wide windows they sit beside the chat instead: drag an edge to resize, past the smallest size to close. Drag or click the screen edge to open it again.
const PANELS = { chats: [1, "Chats"], team: [-1, "Plan and team"] }, panels = JSON.parse(localStorage.panels || "{}");   // which way widens
function lay() {
  for (const d in PANELS) {
    if (panels[d]?.width) document.body.style.setProperty("--" + d, panels[d].width + "px");
    document.body.classList.toggle("no-" + d, !!panels[d]?.closed);
  }
  localStorage.panels = JSON.stringify(panels);
}
function resize(d, w, last = panels[d]?.closed ? panels[d].width : w) { panels[d] = w < 140 ? { width: last, closed: true } : { width: Math.round(Math.min(Math.max(w, 200), 560)) }; lay(); }
for (const [d, [way, name]] of Object.entries(PANELS)) {
  const grip = el("div", { class: "grip " + d, role: "separator", tabindex: 0, "aria-orientation": "vertical", "aria-label": "Resize " + name });
  document.querySelector("main").append(grip);
  grip.onpointerdown = e => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    grip.classList.add("held");
    const x = e.clientX, w = panels[d]?.closed ? 0 : $(d).offsetWidth, last = panels[d]?.closed ? panels[d].width : w;
    grip.moved = false;
    grip.onpointermove = m => { grip.moved ||= Math.abs(m.clientX - x) > 3; if (grip.moved) resize(d, w + way * (m.clientX - x), last); };
  };
  grip.onclick = () => { if (!grip.moved && panels[d]?.closed) { panels[d].closed = false; lay(); } };
  grip.onlostpointercapture = () => { grip.onpointermove = null; grip.classList.remove("held"); };
  grip.onkeydown = e => {
    const step = { ArrowLeft: -24, ArrowRight: 24 }[e.key];
    if (step) { e.preventDefault(); resize(d, (panels[d]?.closed ? 0 : $(d).offsetWidth) + way * step); }
    if (e.key === "Enter") { grip.moved = false; grip.onclick(); }
  };
}
lay();
for (const d of drawers) $("show-" + d).onclick = () => drawer(document.body.classList.contains("show-" + d) ? null : d);
document.querySelector("main").addEventListener("click", e => { if (!drawers.some(d => e.target.closest("#show-" + d))) drawer(null); });
document.querySelector("main").addEventListener("focusin", e => { if (!drawers.some(d => e.target.id === "show-" + d)) drawer(null); });
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (matchMedia("(max-width: 720px)").matches) drawer("chats"); $("search").focus(); $("search").select(); }
  if (e.key === "Escape" && e.target.closest?.("#reader")) { reading.splice(readingAt, 1); showReading(); if (!reading.length) text.focus(); }
  const open = e.key === "Escape" && drawers.find(d => document.body.classList.contains("show-" + d));
  if (open) { drawer(null); $("show-" + open).focus(); }
});

for (const b of document.querySelectorAll("[data-pick]")) b.onclick = async () => {
  b.disabled = true;
  try { const r = await call("pick", {}); if (r.folder) { $(b.dataset.pick).value = r.folder; $(b.dataset.pick).dispatchEvent(new Event("input", { bubbles: true })); } } catch (x) { fail(x.message); }
  b.disabled = false;
};

const dialog = $("settings"), prefs = $("prefs");
function complain(message, where = "settings-error") { $(where).textContent = message; }      // shown in the button row, always in sight
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
// A click outside a dialog closes it; what was changed is already kept
for (const d of document.querySelectorAll("dialog")) {
  const out = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let down = false;
  d.addEventListener("pointerdown", e => { down = out(e); });
  d.addEventListener("click", e => { if (down && out(e)) d.close(); });
}

$("options").onclick = () => {
  ask();
  const r = state.rooms.find(x => x.id === room);
  $("edit-title").value = r.title;
  $("edit-folder").value = r.folder;
  $("edit-check").value = r.checks;
  editTeam = teamForm($("edit-team"), r);
  $("delete").textContent = "Delete chat";
  complain("");
  dialog.showModal();
};
// Kept as it is changed: lists and switches at once, text when you leave the box or press Enter (so a half-typed folder never moves the chat)
let keeping;
async function saveRoom() {
  clearTimeout(keeping); keeping = null;
  const r = state.rooms.find(x => x.id === room), body = { room, title: $("edit-title").value.trim() }, team = editTeam.read();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), used = o => Object.fromEntries(Object.entries(o).filter(([, x]) => x));
  if ($("edit-folder").value.trim() !== r.folder) body.folder = $("edit-folder").value.trim();
  if ($("edit-check").value.trim() !== r.checks) body.checks = $("edit-check").value.trim();
  for (const k in team) if (!same(["models", "efforts"].includes(k) ? used(team[k]) : team[k], r[k])) body[k] = team[k];
  if (Object.keys(body).length === 2 && body.title === r.title) return;
  try { await call("change", body); complain(""); } catch (x) { dialog.open ? complain(x.message) : note(x.message); }
}
dialog.onchange = () => { clearTimeout(keeping); keeping = setTimeout(saveRoom, 250); };
dialog.addEventListener("close", () => keeping && saveRoom());

$("preferences").onclick = () => {
  if (!state) return;
  ask();
  const p = state.preferences;
  $("report").value = p.report;
  $("notify").value = p.notify;
  $("reply_limit").value = p.reply_limit;
  $("memory_limit").value = Math.round(p.memory_limit / 1000);
  $("keep").value = p.keep;
  $("instructions").value = p.instructions;
  $("memory-on").checked = p.memory;
  $("theme").value = localStorage.theme || "";
  $("mode").value = localStorage.mode || "";
  const who = { everyone: "Everyone", off: "Off", ...AI };
  $("connectors").replaceChildren(...state.connectors.map(c => el("div", { class: "pair" }, el("label", { for: "mcp-" + c.name }, c.name === "node_repl" ? "Computer use and browser (Codex)" : c.name),
    el("select", { id: "mcp-" + c.name, name: c.name }, ...c.choices.filter(x => !(x in AI) || usable(x) || x === c.who).map(x => el("option", { value: x, selected: x === c.who }, who[x]))))));
  const origins = [...new Set(state.skills.map(x => x.from))];
  $("skills").replaceChildren(...origins.map(from => {
    const list = state.skills.filter(x => x.from === from).sort((a, b) => b.on - a.on), on = list.filter(x => x.on).length;
    return el("details", { open: on > 0 && from !== "Crosstalk" }, el("summary", {}, { Crosstalk: "Built in", "Your skills folder": from }[from] || `Installed for ${from}`, el("small", {}, ` ${on} of ${list.length} on`)),
      ...list.map(x => el("div", { class: "skill" }, el("span", {}, el("b", {}, x.name), el("small", {}, x.about)),
        el("span", { class: "seg", role: "radiogroup", "aria-label": x.name }, ...[["off", "Off"], ["on", "Auto"], ["always", "Always"]]
          .map(([v, words]) => el("label", {}, el("input", { type: "radio", name: x.name, value: v, checked: v === (x.always ? "always" : x.on ? "on" : "off") }), words))))));
  }));
  defaultTeam = teamForm($("default-team"), { ...p.defaults, editors: Object.keys(AI) });
  $("ais").replaceChildren(...defaultTeam.ticks().map(([k, n, on]) => { on.role = "switch"; on.ariaLabel = "Use " + n; return el("label", { class: "toggle" }, el("span", { class: "name " + k }, n), on); }));
  $("ais").onchange = $("default-team").onchange;
  for (const c of $("default-team").querySelectorAll(":is(th, td):is(:nth-child(2), :nth-child(3))")) c.hidden = true;   // on or off is above; editing is chosen per chat
  complain("", "prefs-error");
  $("blocked").hidden = !("Notification" in window) || Notification.permission !== "denied";
  pane("pane-general");
  prefs.showModal();
};
// Like Claude's: every change is kept as it is made, there is no Save
let saving;
async function savePrefs() {
  clearTimeout(saving); saving = null;
  if (prefs.querySelector("form :invalid")) return;      // a number out of range is marked red and kept once it is right
  const t = defaultTeam.read();
  try {
    await call("preferences", { theme: $("theme").value, mode: $("mode").value, mcp: Object.fromEntries([...$("connectors").querySelectorAll("select")].map(x => [x.name, x.value])), instructions: $("instructions").value, memory: $("memory-on").checked, report: $("report").value, notify: $("notify").value, reply_limit: Number($("reply_limit").value), memory_limit: Number($("memory_limit").value) * 1000, keep: Number($("keep").value),
      skills: Object.fromEntries([...$("skills").querySelectorAll("input:checked")].map(x => [x.name, x.value === "always" ? "always" : x.value === "on"])), defaults: { lead: t.lead, crew: t.crew, pace: t.pace, models: t.models, efforts: t.efforts, helpers: t.helpers, quiet: t.quiet } });
    complain("", "prefs-error");
  } catch (x) { complain(x.message, "prefs-error"); }
}
prefs.oninput = prefs.onchange = () => { clearTimeout(saving); saving = setTimeout(savePrefs, 500); };      // typing is kept once it pauses
prefs.addEventListener("close", () => saving && savePrefs());
$("theme").onchange = $("mode").onchange = () => { localStorage.theme = $("theme").value; localStorage.mode = $("mode").value; look(); };
$("notify").onchange = () => { if ($("notify").value !== "off" && "Notification" in window && Notification.permission === "default") Notification.requestPermission(); };
// One section of the settings at a time, like Claude's
function pane(id) {
  for (const b of prefs.querySelectorAll("nav button")) b.ariaCurrent = b.dataset.pane === id ? "true" : null;
  for (const s of prefs.querySelectorAll("section")) s.hidden = s.id !== id;
  prefs.querySelector(".panes").scrollTop = 0;
}
for (const b of prefs.querySelectorAll("nav button")) b.onclick = () => pane(b.dataset.pane);
$("skills-folder").onclick = () => call("skills", {}).catch(x => complain(x.message, "prefs-error"));
$("delete").onclick = async () => {
  if ($("delete").textContent === "Delete chat") { $("delete").textContent = "Delete for good?"; return complain("This removes the conversation. Files in its folder stay."); }
  try { await call("delete", { room }); dialog.close(); open(0); } catch (x) { complain(x.message); }
};

text.focus();
listen();
