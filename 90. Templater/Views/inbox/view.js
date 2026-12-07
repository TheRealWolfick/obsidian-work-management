/*
 * Inbox: everything still under "## Capture" in your daily notes, with tools
 * to process it.
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/inbox", { days: 14 })
 *   ```
 *
 * - Grouped by day (newest first), with each day's active task. Click the
 *   active task chip to change it for that day.
 * - Filter by range (7 / 14 / 30 days / all), type (tasks / notes) and text.
 *   Range and type are remembered on this device.
 * - Per item:  → <day's active task>   send straight to that task
 *              Send…                     choose a task
 *              Done                      tasks are completed, notes ticked off
 *                                        (both move to the day's "## Sorted")
 *              ☐ / •                     switch between task and note
 *              Open                      open the daily note at that line
 *              ✕                         delete (click twice to confirm)
 * - Tick items to Send / Done / Delete several at once.
 * - Header buttons: Quick capture and Today's note.
 *
 * Moving and editing is done by 90. Templater/Lib/dailyInbox.js (shared with
 * the Send to Task button). Styling: view.css in this folder.
 */

const LIB = "90. Templater/Lib/dailyInbox.js";
const RANGES = [[7, "7 days"], [14, "14 days"], [30, "30 days"], [null, "All"]];
const TYPES = [["all", "All"], ["task", "Tasks"], ["note", "Notes"]];
const OLD_DAYS = 7;

const moment = window.moment;
const inbox = new Function("app", "moment", await app.vault.adapter.read(LIB))(app, moment);
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const store = {
    get(k, d) { try { const v = localStorage.getItem(`nb-inbox-${k}`); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(`nb-inbox-${k}`, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};

const state = {
    days: store.get("days", (input && input.days !== undefined) ? input.days : 14),
    type: store.get("type", "all"),
    search: "",
    selected: new Set(),
    groups: [], // [{ file, date, task, items: [item] }]
};

function runTemplate(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}

async function openToday() {
    const path = `${inbox.DAILY_ROOT}/${moment().format("YYYY-MM-DD")}.md`;
    const file = app.vault.getFileByPath(path);
    if (file) return app.workspace.getLeaf(false).openFile(file);
    if (app.commands.commands["daily-notes"]) return app.commands.executeCommandById("daily-notes");
    return app.workspace.openLinkText(path, "", false);
}

const key = (file, it) => `${file.path}#${it.start}`;

// ---- Data -----------------------------------------------------------------------
async function load() {
    const groups = [];
    for (const file of inbox.dailyNotes(state.days)) {
        const items = inbox.captureItems((await app.vault.cachedRead(file)).split("\n"));
        if (!items.length) continue;
        const t = inbox.dailyActiveTask(file);
        groups.push({ file, date: inbox.dailyDate(file), task: t && !t.stale ? t : null, items });
    }
    state.groups = groups;
    const live = new Set(groups.flatMap(g => g.items.map(it => key(g.file, it))));
    for (const k of [...state.selected]) if (!live.has(k)) state.selected.delete(k);
}

function visible(it) {
    if (state.type === "task" && !it.isTask) return false;
    if (state.type === "note" && it.isTask) return false;
    if (state.search && !it.lines.join(" ").toLowerCase().includes(state.search.toLowerCase())) return false;
    return true;
}

// ---- Task picker ----------------------------------------------------------------
function pickTask(title, preferred) {
    return new Promise(resolve => {
        const tasks = inbox.activeTasks();
        if (preferred) tasks.sort((a, b) => (a.root === preferred.root ? -1 : b.root === preferred.root ? 1 : 0));
        const overlay = document.body.createDiv({ cls: "task-modal-overlay" });
        const dialog = overlay.createDiv({ cls: "task-modal-dialog ib-picker" });
        dialog.createDiv({ cls: "task-modal-title", text: title });
        const filter = dialog.createEl("input", { cls: "task-modal-input", attr: { type: "text", placeholder: "Filter tasks…" } });
        const list = dialog.createDiv({ cls: "ib-picker-list" });
        const close = v => { overlay.remove(); resolve(v); };
        let shown = [];
        let active = 0;
        const draw = () => {
            list.empty();
            const q = filter.value.trim().toLowerCase();
            shown = tasks.filter(t => t.name.toLowerCase().includes(q));
            active = Math.min(active, Math.max(0, shown.length - 1));
            if (!shown.length) list.createDiv({ cls: "ib-muted", text: "No matching active tasks" });
            shown.forEach((t, i) => {
                const row = list.createDiv({ cls: "ib-picker-item" + (i === active ? " is-active" : "") });
                row.createSpan({ text: t.name });
                if (preferred && t.root === preferred.root) row.createSpan({ cls: "ib-muted", text: "  day's active task" });
                row.addEventListener("click", () => close(t));
            });
        };
        filter.addEventListener("input", () => { active = 0; draw(); });
        filter.addEventListener("keydown", e => {
            if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, shown.length - 1); draw(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); draw(); }
            else if (e.key === "Enter") { e.preventDefault(); if (shown[active]) close(shown[active]); }
            else if (e.key === "Escape") { e.preventDefault(); close(null); }
        });
        overlay.addEventListener("click", e => { if (e.target === overlay) close(null); });
        draw();
        setTimeout(() => filter.focus(), 0);
    });
}

// ---- Actions --------------------------------------------------------------------
/** Change a day's active task (its daily note's active-task property) */
async function setDayTask(g) {
    const task = await pickTask(`Active task for ${moment(g.date).format("ddd D MMM")}`, g.task);
    if (!task) return;
    const dash = app.vault.getFileByPath(`${task.root}/${task.name}.md`) || app.vault.getFileByPath(`${task.root}/Dashboard.md`);
    const target = dash ? dash.path.replace(/\.md$/, "") : `${task.root}/${task.name}`;
    await app.fileManager.processFrontMatter(g.file, fm => { fm[inbox.ACTIVE_FIELD] = `[[${target}|${task.name}]]`; });
    // The metadata cache updates a moment later; show the change straight away
    g.task = task;
    renderList();
    notice(`Active task for ${moment(g.date).format("D MMM")}: ${task.name}`);
}

// ---- Actions (items) ------------------------------------------------------------
/** Run fn(file, items) once per daily note for a list of [group, item] pairs */
async function perFile(pairs, fn) {
    const byFile = new Map();
    for (const [g, it] of pairs) {
        if (!byFile.has(g.file.path)) byFile.set(g.file.path, { g, items: [] });
        byFile.get(g.file.path).items.push(it);
    }
    let n = 0;
    for (const { g, items } of byFile.values()) n += (await fn(g, items)) || 0;
    return n;
}

async function act(label, pairs, fn) {
    try {
        const n = await perFile(pairs, fn);
        if (n) notice(`${label} ${n} item${n === 1 ? "" : "s"}`);
        else notice("Nothing changed: the note was edited meanwhile. Refresh and try again.");
    } catch (error) {
        console.error("inbox", error);
        notice(`Couldn't finish: ${error.message}`);
    }
    await refresh();
}

const sendTo = (pairs, task) => act(`Sent to ${task.name}:`, pairs, async (g, items) => (await inbox.moveToTask(g.file, items, task)).moved);
async function sendPick(pairs) {
    const preferred = pairs.length ? pairs[0][0].task : null;
    const task = await pickTask(`Send ${pairs.length} item${pairs.length === 1 ? "" : "s"} to…`, preferred);
    if (task) await sendTo(pairs, task);
}
const done = pairs => act("Done:", pairs, (g, items) => inbox.markDone(g.file, items));
const remove = pairs => act("Deleted", pairs, (g, items) => inbox.deleteItems(g.file, items));

function selectedPairs() {
    const out = [];
    for (const g of state.groups) for (const it of g.items) if (state.selected.has(key(g.file, it))) out.push([g, it]);
    return out;
}

// ---- Rendering --------------------------------------------------------------------
const card = dv.el("div", "", { cls: "ib-card" });

function confirmButton(parent, text, cls, onConfirm) {
    const b = parent.createEl("button", { text, cls });
    let armed = null;
    b.addEventListener("click", () => {
        if (armed) { clearTimeout(armed); armed = null; onConfirm(); return; }
        b.setText("Confirm?"); b.addClass("is-armed");
        armed = setTimeout(() => { armed = null; b.setText(text); b.removeClass("is-armed"); }, 3000);
    });
    return b;
}

function segmented(parent, options, current, onPick) {
    const wrap = parent.createDiv({ cls: "ib-seg" });
    for (const [value, label] of options) {
        const b = wrap.createEl("button", { text: label, cls: value === current ? "is-on" : "" });
        b.addEventListener("click", () => onPick(value));
    }
}

function renderItem(list, g, it) {
    const row = list.createDiv({ cls: "ib-item" + (it.isTask ? " is-task" : " is-note") });
    const k = key(g.file, it);

    const box = row.createEl("input", { attr: { type: "checkbox", "aria-label": "Select" } });
    box.checked = state.selected.has(k);
    box.addEventListener("change", () => { box.checked ? state.selected.add(k) : state.selected.delete(k); renderBulk(); });

    const kind = row.createEl("button", { cls: "ib-kind", text: it.isTask ? "☐" : "•", attr: { title: it.isTask ? "Task: click to make it a note" : "Note: click to make it a task" } });
    kind.addEventListener("click", async () => { await inbox.toggleType(g.file, it); await refresh(); });

    const main = row.createDiv({ cls: "ib-main" });
    const first = it.text.trim().replace(/^[-*+]\s+/, "").replace(/^\[.\]\s*/, "");
    const plain = first.replace(/\s*[\[(][\w\s-]+::\s*(?:\[\[[^\]]*\]\]|[^\])])*?[\])]/g, "").trim();
    dv.el("span", plain || first, { container: main, cls: "ib-text" });
    const meta = main.createDiv({ cls: "ib-meta" });
    const pr = first.match(/\[priority::\s*([^\]]+)\]/)?.[1];
    const due = first.match(/\[due::\s*(\d{4}-\d{2}-\d{2})\]/)?.[1];
    if (pr) meta.createSpan({ cls: `ib-badge ib-pr-${pr.trim().toLowerCase()}`, text: pr.trim() });
    if (due) {
        const d = moment(due, "YYYY-MM-DD").diff(moment().startOf("day"), "days");
        meta.createSpan({ cls: "ib-badge" + (d < 0 ? " is-late" : ""), text: d < 0 ? `due ${-d}d ago` : d === 0 ? "due today" : `due ${moment(due).format("D MMM")}` });
    }
    if (it.lines.length > 1) meta.createSpan({ cls: "ib-muted", text: `+${it.lines.length - 1} line${it.lines.length === 2 ? "" : "s"}` });

    const actions = row.createDiv({ cls: "ib-actions" });
    if (g.task) {
        const b = actions.createEl("button", { cls: "mod-cta ib-send", text: `→ ${g.task.name}`, attr: { title: `Send to ${g.task.name} (${g.date})` } });
        b.addEventListener("click", () => sendTo([[g, it]], g.task));
    }
    actions.createEl("button", { text: "Send…" }).addEventListener("click", () => sendPick([[g, it]]));
    actions.createEl("button", { text: "Done" }).addEventListener("click", () => done([[g, it]]));
    actions.createEl("button", { text: "Open" }).addEventListener("click", () =>
        app.workspace.getLeaf(false).openFile(g.file, { eState: { line: it.start } }));
    confirmButton(actions, "✕", "ib-delete", () => remove([[g, it]]));
}

let bulkEl, listEl, countEl;

function renderBulk() {
    bulkEl.empty();
    const pairs = selectedPairs();
    bulkEl.toggleClass("is-hidden", !pairs.length);
    if (!pairs.length) return;
    bulkEl.createSpan({ cls: "ib-bulk-count", text: `${pairs.length} selected` });
    bulkEl.createEl("button", { text: "Send to…", cls: "mod-cta" }).addEventListener("click", () => sendPick(pairs));
    bulkEl.createEl("button", { text: "Done" }).addEventListener("click", () => done(pairs));
    confirmButton(bulkEl, "Delete", "ib-delete", () => remove(pairs));
    bulkEl.createEl("button", { text: "Clear", cls: "ib-link" }).addEventListener("click", () => { state.selected.clear(); render(); });
}

function render() {
    card.empty();
    // Header
    const head = card.createDiv({ cls: "ib-head" });
    const title = head.createDiv({ cls: "ib-title" });
    title.createSpan({ text: "Inbox" });
    countEl = title.createSpan({ cls: "ib-count" });
    const tools = head.createDiv({ cls: "ib-tools" });
    tools.createEl("button", { text: "Quick capture" }).addEventListener("click", () => runTemplate("quickCapture.md"));
    tools.createEl("button", { text: "Today's note" }).addEventListener("click", openToday);

    // Controls
    const controls = card.createDiv({ cls: "ib-controls" });
    segmented(controls, RANGES, state.days, async v => { state.days = v; store.set("days", v); await refresh(); });
    segmented(controls, TYPES, state.type, v => { state.type = v; store.set("type", v); render(); });
    const search = controls.createEl("input", { cls: "ib-search", attr: { type: "search", placeholder: "Search…" } });
    search.value = state.search;
    search.addEventListener("input", () => { state.search = search.value; renderList(); });

    bulkEl = card.createDiv({ cls: "ib-bulk is-hidden" });
    listEl = card.createDiv({ cls: "ib-list" });
    renderList();
}

function renderList() {
    listEl.empty();
    let total = 0, shownCount = 0;
    for (const g of state.groups) {
        total += g.items.length;
        const items = g.items.filter(visible);
        if (!items.length) continue;
        shownCount += items.length;

        const group = listEl.createDiv({ cls: "ib-group" });
        const gh = group.createDiv({ cls: "ib-group-head" });
        const all = gh.createEl("input", { attr: { type: "checkbox", "aria-label": "Select all for this day" } });
        all.checked = items.every(it => state.selected.has(key(g.file, it)));
        all.addEventListener("change", () => {
            for (const it of items) all.checked ? state.selected.add(key(g.file, it)) : state.selected.delete(key(g.file, it));
            renderList();
        });
        const age = moment().startOf("day").diff(moment(g.date, "YYYY-MM-DD"), "days");
        const label = age === 0 ? "Today" : age === 1 ? "Yesterday" : moment(g.date).format("ddd D MMM");
        dv.el("span", `[[${g.file.path.replace(/\.md$/, "")}|${label}]]`, { container: gh, cls: "ib-date" });
        if (age >= 2) gh.createSpan({ cls: "ib-age" + (age >= OLD_DAYS ? " is-old" : ""), text: `${age} days old` });
        const t = gh.createEl("button", {
            cls: "ib-task-chip" + (g.task ? "" : " is-none"),
            text: g.task ? `Active task: ${g.task.name}` : "Set active task",
            attr: { title: "Change this day's active task" },
        });
        t.addEventListener("click", () => setDayTask(g));
        gh.createSpan({ cls: "ib-muted ib-group-count", text: `${items.length}` });

        const list = group.createDiv({ cls: "ib-items" });
        for (const it of items) renderItem(list, g, it);
    }
    countEl.setText(total ? (shownCount === total ? `${total}` : `${shownCount} of ${total}`) : "");
    if (!total) listEl.createDiv({ cls: "ib-empty", text: state.days === null ? "Inbox clear: nothing waiting under Capture." : `Inbox clear for the last ${state.days} days.` });
    else if (!shownCount) listEl.createDiv({ cls: "ib-empty", text: "Nothing matches these filters." });
    renderBulk();
}

async function refresh() {
    await load();
    render();
}

await refresh();
