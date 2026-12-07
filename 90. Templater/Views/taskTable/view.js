/*
 * Shared interactive task table.
 *
 * Use it in any note with a dataviewjs block:
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/taskTable", { scope: "task" })
 *   ```
 *
 * Scopes
 *   "task"          Tasks for the task this note belongs to: everything in its
 *                   events folder, plus meeting actions marked [for:: [[that task]]].
 *                   Use on an active/closed task dashboard.
 *   "active"        All active tasks, grouped by task (events + meeting actions).
 *                   Use on the Homepage.
 *   "meeting-group" Actions from the meeting group this note sits in, grouped by
 *                   task. Also includes older event tasks tagged [meeting:: Group].
 *                   Use in a meeting group's 000_active_tasks note.
 *   "inbox"         Lines still waiting under "## Capture" in daily notes.
 *
 * "active" also shows a "Choose tasks…" button: tick which active tasks to
 * show. The tasks you untick are saved as hidden-tasks in the note's
 * frontmatter (so new tasks appear automatically).
 *
 * Options (all optional)
 *   statuses:   task statuses to show, e.g. [" ", "/"]. Empty = all.
 *               Defaults: [] for "task", [" ", "/"] for "active" and "meeting-group".
 *   priorities: e.g. ["high", "extreme"]. Empty = all.
 *   showSource: show the "From" column (default true).
 *   days:       "inbox" only: how many days back to look (default 14).
 */

// ---- Settings -------------------------------------------------------------
const TASKS_ROOT = "2. Ongoing Tasks";
const ACTIVE_ROOT = `${TASKS_ROOT}/Active`;
const MEETINGS_ROOT = "3. Meetings";
const DAILY_ROOT = "1. Daily Notes";
const CAPTURE_HEADING = "Capture";
const ACTION_FIELD = "for";          // meeting actions: [for:: [[Task]]]
const LEGACY_MEETING_FIELD = "meeting";
// ---------------------------------------------------------------------------

const ACT = new Function("app", "moment", await app.vault.adapter.read("90. Templater/Lib/actionModal.js"))(app, window.moment);

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
const opts = input || {};
const scope = opts.scope || "task";
// The homepage list redraws when tasks are created, closed or reopened
if (scope === "active") (new Function("app", "dv", "input", await app.vault.adapter.read("90. Templater/Lib/autoRefresh.js"))(app, dv, input))("90. Templater/Views/taskTable", ["2. Ongoing Tasks/"]);
const showSource = opts.showSource !== false;
const moment = window.moment;

// Paper chip colours (shape comes from paper.css)
const STATUS_STEPS = [
    { value: " ", text: "Todo", color: "#B42318", bgColor: "#FDECEA", border: "#F4C7C1" },
    { value: "/", text: "Prog", color: "#92400E", bgColor: "#FEF3C7", border: "#F0D58A" },
    { value: "x", text: "Done", color: "#166534", bgColor: "#E7F5EC", border: "#B9DEC6" },
    { value: "-", text: "Skip", color: "#5F6670", bgColor: "#F1F0EC", border: "#DDDAD3" },
];
const PRIORITY_STEPS = [
    { value: "", text: "None", color: "#8A8F98", bgColor: "#FFFFFF", border: "#E7E5E0" },
    { value: "low", text: "Low", color: "#166534", bgColor: "#E7F5EC", border: "#B9DEC6" },
    { value: "medium", text: "Med", color: "#854D0E", bgColor: "#FEF9C3", border: "#EEDC82" },
    { value: "high", text: "High", color: "#9A3412", bgColor: "#FFEDD5", border: "#F9C9A0" },
    { value: "extreme", text: "Ext", color: "#FFFFFF", bgColor: "#B42318", border: "#B42318" },
];

// Hide list bullets in dataview output (as the old blocks did)
dv.el("style", ".dataview-result-list-li::marker, .block-language-dataview ul > li::marker { content: none !important; }");

// ---- Small helpers --------------------------------------------------------

// Copy of parseDateCore from 90. Templater/Scripts/parseDate.js (keep in step)
function parseDateCore(moment, text, { prefer = "future", base } = {}) {
    if (text === null || text === undefined) return null;
    const s = String(text).trim().toLowerCase().replace(/\s+/g, " ");
    if (!s) return null;
    const today = (base ? moment(base, "YYYY-MM-DD") : moment()).startOf("day");
    const future = prefer !== "past";
    const ok = d => (d && d.isValid() ? d.startOf("day") : null);

    // Words
    const words = {
        today: 0, tod: 0, now: 0,
        tomorrow: 1, tom: 1, tmr: 1, tmrw: 1,
        yesterday: -1, yest: -1, yday: -1,
    };
    if (s in words) return today.clone().add(words[s], "days");

    // Relative: +3d, -2w, 3d, in 3 days, 2 weeks ago
    const units = { d: "days", day: "days", days: "days", w: "weeks", wk: "weeks", week: "weeks", weeks: "weeks", m: "months", mo: "months", month: "months", months: "months", y: "years", yr: "years", year: "years", years: "years" };
    let r = s.match(/^(?:in )?([+-]?)(\d+) ?([a-z]+)( ago)?$/);
    if (r && units[r[3]]) {
        const n = parseInt(r[2], 10) * (r[1] === "-" || r[4] ? -1 : 1);
        return today.clone().add(n, units[r[3]]);
    }

    // Weekdays
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const wd = s.match(/^(next |last |this )?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)$/);
    if (wd) {
        const target = dayNames.indexOf(wd[2].slice(0, 3));
        const diffAhead = (target - today.day() + 7) % 7;      // 0..6
        const diffBack = (today.day() - target + 7) % 7;       // 0..6
        const mod = (wd[1] || "").trim();
        let d;
        if (mod === "next") d = today.clone().add(1, "weeks").isoWeekday(target === 0 ? 7 : target);
        else if (mod === "last") d = today.clone().subtract(diffBack === 0 ? 7 : diffBack, "days");
        else d = future ? today.clone().add(diffAhead, "days") : today.clone().subtract(diffBack, "days");
        return d;
    }

    // Week / month shortcuts
    if (s === "next week") return today.clone().add(1, "weeks").startOf("isoWeek");
    if (s === "eow" || s === "end of week") {
        const fri = today.clone().isoWeekday(5);
        return fri.isBefore(today) ? fri.add(1, "weeks") : fri;
    }
    if (s === "next month") return today.clone().add(1, "months").startOf("month");
    if (s === "eom" || s === "end of month") return today.clone().endOf("month").startOf("day");

    // Fix a year-less date onto the right side of today
    const settle = d => {
        if (!d || !d.isValid()) return null;
        if (future && d.isBefore(today)) d.add(1, "years");
        if (!future && d.isAfter(today)) d.subtract(1, "years");
        return d;
    };

    // ISO
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return ok(moment(s, ["YYYY-M-D", "YYYY/M/D", "YYYY.M.D"], true));

    // D/M, D/M/YY, D/M/YYYY
    let n = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
    if (n) {
        if (n[3]) return ok(moment(`${n[1]}/${n[2]}/${n[3]}`, n[3].length === 2 ? "D/M/YY" : "D/M/YYYY", true));
        return settle(moment(`${n[1]}/${n[2]}/${today.year()}`, "D/M/YYYY", true));
    }

    // 15 dec [2026], 15th december, dec 15 [2026]
    const t = s.replace(/(\d+)(st|nd|rd|th)\b/, "$1").replace(/,/g, "");
    let w = t.match(/^(\d{1,2}) ([a-z]{3,})(?: (\d{4}))?$/) || null;
    let parts = w ? { d: w[1], mon: w[2], y: w[3] } : null;
    if (!parts) {
        w = t.match(/^([a-z]{3,}) (\d{1,2})(?: (\d{4}))?$/);
        if (w) parts = { d: w[2], mon: w[1], y: w[3] };
    }
    if (parts) {
        const mon = parts.mon.slice(0, 3);
        const d = moment(`${parts.d} ${mon} ${parts.y || today.year()}`, "D MMM YYYY", true);
        return parts.y ? ok(d) : settle(d);
    }

    return null;
}


function isoDate(value) {
    if (!value) return "";
    if (typeof value === "object" && typeof value.toISODate === "function") return value.toISODate() || "";
    const s = String(value);
    const m = s.match(/^\d{4}-\d{2}-\d{2}/);
    if (m) return m[0];
    const d = moment(s);
    return d.isValid() ? d.format("YYYY-MM-DD") : "";
}

function displayDate(iso) {
    if (!iso) return "";
    const d = moment(iso, "YYYY-MM-DD");
    return d.format(d.year() === moment().year() ? "D MMM" : "D MMM YY");
}

/** Due date as shown on its pill: "Fri 11 Dec", with the year when it isn't this year */
function dueLabel(iso) {
    const d = moment(iso, "YYYY-MM-DD");
    return d.format(d.year() === moment().year() ? "ddd D MMM" : "D MMM YYYY");
}

function dmy(iso) {
    return iso ? moment(iso, "YYYY-MM-DD").format("DD/MM/YYYY") : "";
}

function todayIso() {
    return moment().format("YYYY-MM-DD");
}

function fieldValue(task, name) {
    const v = task[name];
    if (Array.isArray(v)) return v[0];
    if (v && typeof v === "object" && v.values) return v.values[0];
    return v;
}

function cleanTaskText(text) {
    return String(text)
        .replace(/\s*[\[(][\w\s-]+::\s*(?:\[\[[^\]]*\]\]|[^\])])*?[\])]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

/** "2. Ongoing Tasks/Active/X/..." -> { root, name, state } */
function taskRootOf(path) {
    if (!path || !path.startsWith(TASKS_ROOT + "/")) return null;
    const parts = path.split("/");
    if (parts.length < 4) return null;
    return { root: parts.slice(0, 3).join("/"), name: parts[2], state: parts[1] };
}

/** Turn a link field value into the task root(s) it points at */
function linkedTaskRoots(value, sourcePath) {
    if (!value) return [];
    const values = Array.isArray(value) ? value : (value.values ? Array.from(value.values) : [value]);
    const roots = [];
    for (const v of values) {
        let linkPath = null;
        if (v && typeof v === "object" && v.path) linkPath = v.path;
        else if (v) linkPath = String(v).replace(/^\[\[|\]\]$/g, "").split("|")[0];
        if (!linkPath) continue;
        linkPath = linkPath.replace(/#.*$/, "");
        const dest = app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath);
        const info = dest ? taskRootOf(dest.path) : taskRootOf(linkPath.endsWith(".md") ? linkPath : linkPath + ".md");
        if (info) roots.push(info);
    }
    return roots;
}

/** Dashboard note for a task folder */
function dashboardPath(root, name) {
    for (const p of [`${root}/${name}.md`, `${root}/Dashboard.md`]) {
        if (app.vault.getFileByPath(p)) return p;
    }
    const folder = app.vault.getFolderByPath(root);
    const first = folder?.children.find(c => c.extension === "md");
    return first ? first.path : null;
}

function taskLink(root, name) {
    const p = dashboardPath(root, name);
    return p ? `[[${p.replace(/\.md$/, "")}|${name}]]` : name;
}

function showToast(message, kind = "success") {
    const el = document.createElement("div");
    el.className = `task-toast task-toast-${kind}`;
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

// ---- Writing changes back to the note -------------------------------------

/**
 * Change one task line. `line` is 0-based. `guard` is a piece of the task's
 * text, used to make sure the note hasn't shifted since the table was drawn.
 */
async function editTaskLine(path, line, guard, change) {
    const file = app.vault.getFileByPath(path);
    if (!file) return false;
    let ok = false;
    await app.vault.process(file, data => {
        const lines = data.split("\n");
        const current = lines[line];
        if (current === undefined || !/^\s*[-*+] \[.\]/.test(current) || (guard && !current.includes(guard))) {
            return data;
        }
        const updated = change(current);
        if (updated === current) return data;
        lines[line] = updated;
        ok = true;
        return lines.join("\n");
    });
    if (!ok) showToast("Couldn't update: the note changed since this table loaded. Refresh and try again.", "error");
    return ok;
}

function setField(lineText, field, value) {
    const re = new RegExp(`\\s*\\[${field}::\\s*[^\\]]*\\]`);
    if (value === "" || value === null) return lineText.replace(re, "").replace(/\s+$/, "");
    if (re.test(lineText)) return lineText.replace(re, ` [${field}:: ${value}]`);
    return `${lineText.replace(/\s+$/, "")} [${field}:: ${value}]`;
}

// ---- Interactive cells ----------------------------------------------------

function styleButton(el, step) {
    el.textContent = step.text;
    el.style.backgroundColor = step.bgColor;
    el.style.color = step.color;
    el.style.borderColor = step.border;
    el.title = `Current: ${step.text}. Click to change.`;
}

function statusButton(row) {
    let current = STATUS_STEPS.find(s => s.value === row.status) || STATUS_STEPS[0];
    const el = dv.el("span", current.text, { cls: "task-button task-status-button" });
    styleButton(el, current);
    el.addEventListener("click", async () => {
        const next = STATUS_STEPS[(STATUS_STEPS.indexOf(current) + 1) % STATUS_STEPS.length];
        el.textContent = "⏳";
        const ok = await editTaskLine(row.path, row.line, row.guard, text => {
            let t = text.replace(/\[.\]/, `[${next.value}]`);
            t = setField(t, "completion", next.value === "x" ? todayIso() : "");
            return t;
        });
        if (ok) current = next;
        styleButton(el, current);
    });
    return el;
}

function priorityButton(row) {
    let current = PRIORITY_STEPS.find(s => s.value === (row.priority || "")) || PRIORITY_STEPS[0];
    const el = dv.el("span", current.text, { cls: "task-button task-priority-button" });
    styleButton(el, current);
    el.addEventListener("click", async () => {
        const next = PRIORITY_STEPS[(PRIORITY_STEPS.indexOf(current) + 1) % PRIORITY_STEPS.length];
        el.textContent = "⏳";
        const ok = await editTaskLine(row.path, row.line, row.guard, text => setField(text, "priority", next.value));
        if (ok) current = next;
        styleButton(el, current);
    });
    return el;
}

function askDate(initial) {
    return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.className = "task-modal-overlay";
        const dialog = document.createElement("div");
        dialog.className = "task-modal-dialog";
        dialog.innerHTML = `
            <div class="task-modal-title">Set Due Date</div>
            <div class="task-modal-input-container">
                <input type="text" class="task-modal-input" placeholder="e.g. fri, +3d, next week, 15/12">
                <div class="task-modal-hint" style="margin-top:6px;font-size:12px;color:var(--text-muted);min-height:1.2em;"></div>
            </div>
            <div class="task-modal-buttons">
                <button class="task-modal-button clear-btn">Clear Date</button>
                <div class="task-modal-button-group">
                    <button class="task-modal-button cancel-btn">Cancel</button>
                    <button class="task-modal-button task-modal-button-primary ok-btn">OK</button>
                </div>
            </div>`;
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        const inputEl = dialog.querySelector(".task-modal-input");
        inputEl.value = initial;
        const hint = dialog.querySelector(".task-modal-hint");
        const preview = () => {
            const v = inputEl.value.trim();
            const d = v ? parseDateCore(moment, v, { prefer: "future" }) : null;
            hint.textContent = !v ? "Leave empty and press Clear Date to remove" : d ? `→ ${d.format("ddd D MMM YYYY")}` : "Not a date I recognise";
            hint.style.color = v && !d ? "var(--text-error)" : "var(--text-muted)";
        };
        inputEl.addEventListener("input", preview);
        preview();
        inputEl.focus();
        inputEl.select();
        const close = value => { overlay.remove(); resolve(value); };
        dialog.querySelector(".ok-btn").addEventListener("click", () => close(inputEl.value.trim()));
        dialog.querySelector(".cancel-btn").addEventListener("click", () => close(null));
        dialog.querySelector(".clear-btn").addEventListener("click", () => close(""));
        overlay.addEventListener("click", e => { if (e.target === overlay) close(null); });
        inputEl.addEventListener("keydown", e => {
            if (e.key === "Enter") { e.preventDefault(); close(inputEl.value.trim()); }
            if (e.key === "Escape") { e.preventDefault(); close(null); }
        });
    });
}

function dueButton(row) {
    let due = row.due;
    const el = dv.el("span", "", { cls: "task-button task-due-button" });
    const paint = () => {
        el.textContent = due ? dueLabel(due) : "Set date";
        el.toggleClass("is-empty", !due);
        el.title = `Current due date: ${due || "None"}. Click to change.`;
    };
    paint();
    el.addEventListener("click", async () => {
        const answer = await askDate(due ? moment(due, "YYYY-MM-DD").format("D/M/YYYY") : "");
        if (answer === null) return;
        let value = "";
        if (answer !== "") {
            const parsed = parseDateCore(moment, answer, { prefer: "future" });
            if (!parsed) return showToast(`"${answer}" isn't a date I recognise (try fri, +3d or 15/12)`, "error");
            value = parsed.format("YYYY-MM-DD");
        }
        el.textContent = "⏳";
        const ok = await editTaskLine(row.path, row.line, row.guard, text => setField(text, "due", value));
        if (ok) { due = value; showToast("Due date updated"); }
        paint();
    });
    return el;
}

// ---- Choose tasks (scope "active") -------------------------------------------

const HIDDEN_FIELD = "hidden-tasks";

async function saveHidden(file, names) {
    if (!file) return;
    await app.fileManager.processFrontMatter(file, fm => {
        if (names.length) fm[HIDDEN_FIELD] = names;
        else delete fm[HIDDEN_FIELD];
    });
    await rerender(400);
}

/** Draw this table again (after Choose tasks, or with the Refresh button) */
async function rerender(wait = 0) {
    if (wait) await new Promise(r => setTimeout(r, wait));   // let Obsidian update its cache
    const host = dv.container;
    host.empty();
    await dv.view("90. Templater/Views/taskTable", opts);
}

function chooseTasks(allTasks, hidden, file) {
    const overlay = document.createElement("div");
    overlay.className = "task-modal-overlay";
    const dialog = document.createElement("div");
    dialog.className = "task-modal-dialog tt-choose";
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    const title = document.createElement("div");
    title.className = "task-modal-title";
    title.textContent = "Show tasks";
    dialog.appendChild(title);

    const quick = document.createElement("div");
    quick.className = "tt-choose-quick";
    dialog.appendChild(quick);
    const list = document.createElement("div");
    list.className = "tt-choose-list";
    dialog.appendChild(list);

    const boxes = allTasks.map(name => {
        const row = document.createElement("label");
        row.className = "tt-choose-row";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = !hidden.has(name);
        const text = document.createElement("span");
        text.textContent = name;
        row.append(box, text);
        list.appendChild(row);
        return { name, box };
    });
    for (const [label, value] of [["Select all", true], ["Select none", false]]) {
        const b = document.createElement("button");
        b.className = "task-modal-button";
        b.textContent = label;
        b.addEventListener("click", () => boxes.forEach(x => (x.box.checked = value)));
        quick.appendChild(b);
    }

    const buttons = document.createElement("div");
    buttons.className = "task-modal-buttons";
    buttons.style.justifyContent = "flex-end";
    const cancel = document.createElement("button");
    cancel.className = "task-modal-button";
    cancel.textContent = "Cancel";
    const ok = document.createElement("button");
    ok.className = "task-modal-button task-modal-button-primary";
    ok.textContent = "Apply";
    buttons.append(cancel, ok);
    dialog.appendChild(buttons);

    const close = () => overlay.remove();
    cancel.addEventListener("click", close);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
    dialog.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    ok.addEventListener("click", async () => {
        const names = boxes.filter(x => !x.box.checked).map(x => x.name);
        close();
        await saveHidden(file, names);
    });
    ok.focus();
}

// ---- Collecting tasks -----------------------------------------------------

const statusFilter = opts.statuses ?? (scope === "task" ? [] : [" ", "/"]);
const priorityFilter = opts.priorities ?? [];

function wanted(t) {
    if (fieldValue(t, "skip") === true || String(fieldValue(t, "skip")) === "true") return false;
    if (statusFilter.length && !statusFilter.includes(t.status)) return false;
    if (priorityFilter.length && !priorityFilter.includes(String(fieldValue(t, "priority") || ""))) return false;
    return true;
}

function toRow(t, page) {
    const done = t.status === "x" || t.status === "X";
    const skipped = t.status === "-";
    const due = isoDate(fieldValue(t, "due"));
    const created = isoDate(fieldValue(t, "created")) || isoDate(page.title) || isoDate(page.file.name) || isoDate(page.file.cday);
    const days = due ? moment(due, "YYYY-MM-DD").diff(moment().startOf("day"), "days") : null;
    const overdue = !!due && !done && !skipped && days < 0;
    let timeLeft = "";
    if (due && !done && !skipped) {
        timeLeft = overdue ? `${Math.abs(days)} days overdue` : days === 0 ? "Due today" : days === 1 ? "1 day left" : `${days} days left`;
    }
    const col = t.position?.start?.col || 0;
    const indent = col === 0 ? "" : col === 1 ? "&nbsp;".repeat(4) + "└─ " : "&nbsp;".repeat(10) + "└─ ";
    let text = cleanTaskText(t.text);
    // <strike> (not ~~ ~~) so paper.css greys it out
    if (done || skipped) text = `<strike>${text}</strike>`;
    const details = fieldValue(t, "details");
    const path = page.file.path;
    return {
        path,
        line: t.line,
        guard: cleanTaskText(t.text).slice(0, 20),
        status: t.status,
        priority: String(fieldValue(t, "priority") || ""),
        due,
        created,
        overdue,
        timeLeft,
        completion: displayDate(isoDate(fieldValue(t, "completion"))),
        task: indent + text,
        plain: cleanTaskText(t.text),
        meeting: String(fieldValue(t, LEGACY_MEETING_FIELD) || "").trim(),
        detailsName: details ? String(details).trim() : "",
        details: details ? `[[${path.replace(/\.md$/, "")}#${String(details).trim()}|Details]]` : "",
        source: `[[${path.replace(/\.md$/, "")}|${page.file.name}]]`,
        sortKey: `${page.file.name}|${String(t.line).padStart(6, "0")}`,
    };
}

function sortRows(rows) {
    return rows.sort((a, b) => (a.overdue !== b.overdue ? (a.overdue ? -1 : 1) : a.sortKey.localeCompare(b.sortKey)));
}

function editButton(row) {
    const b = dv.el("button", "Edit", { cls: "nb-b is-quiet is-small nb-edit" });
    b.addEventListener("click", () => {
        ACT.openActionModal({
            title: "Edit action",
            initial: { text: row.plain, status: row.status, priority: row.priority, due: row.due, meeting: row.meeting, details: row.detailsName },
            parse: s => parseDateCore(moment, s, { prefer: "future" })?.format("YYYY-MM-DD") || null,
            onSave: async v => {
                const ok = await editTaskLine(row.path, row.line, row.guard, line => ACT.applyToLine(line, v, todayIso()));
                if (!ok) throw new Error("the note changed since this table loaded; refresh and try again");
                if (v.details) await ACT.ensureDetails(app.vault.getFileByPath(row.path), v.details);
                showToast("Action saved");
                // Redraw so a new Details link (and other changes) show straight away
                if (!opts.embedded) rerender(500);
            },
        });
    });
    return b;
}

function dueCell(r) {
    const closed = r.status === "x" || r.status === "X" || r.status === "-";
    if (closed) {
        // finished or skipped: just the date, if there was one
        return r.due ? `<span class="nb-faint">${dueLabel(r.due)}</span>` : `<span class="nb-faint">—</span>`;
    }
    const wrap = dv.container.createSpan({ cls: "nb-due-cell" });
    wrap.appendChild(dueButton(r));
    if (r.timeLeft) wrap.createSpan({ cls: `nb-due-left${r.overdue ? " is-overdue" : ""}`, text: r.timeLeft });
    return wrap;
}

function render(rows) {
    dv.container.addClass("nb-task-tables");
    const headers = ["", "Created", "Details", "Status", "Task", "Priority", "Due", "Meeting", ""];
    dv.table(headers, sortRows(rows).map(r => [
        `[[${r.path.replace(/\.md$/, "")}|↗]]`,
        displayDate(r.created), r.details, statusButton(r), r.task, priorityButton(r), dueCell(r),
        ACT.splitGroups(r.meeting).map(g => `<span class="nb-tag">${g}</span>`).join(" "),
        editButton(r),
    ]));
}

/** Meeting actions: tasks in meeting notes with [for:: [[Task]]] */
function meetingActions(folder = MEETINGS_ROOT) {
    const out = [];
    for (const page of dv.pages(`"${folder}"`)) {
        if (page.file.path === dv.current().file.path) continue;
        for (const t of page.file.tasks) {
            if (!wanted(t)) continue;
            out.push({ t, page, roots: linkedTaskRoots(t[ACTION_FIELD], page.file.path) });
        }
    }
    return out;
}

/** Tasks in "<root>/events" for every task folder under a state folder */
function eventTasks(folderQuery) {
    const out = [];
    for (const page of dv.pages(folderQuery)) {
        const info = taskRootOf(page.file.path);
        if (!info || !page.file.folder.startsWith(`${info.root}/events`)) continue;
        for (const t of page.file.tasks) {
            if (wanted(t)) out.push({ t, page, info });
        }
    }
    return out;
}


// ---- Status / priority filter for a task's actions (remembered per note) ----
const ALL_STATUS = [" ", "/", "x", "-"];
const ALL_PRIORITY = ["", "low", "medium", "high", "extreme"];
const FILTER_KEY = `nb-actions-filter:${dv.current().file.path}`;
const normStatus = s => (s === "X" ? "x" : ALL_STATUS.includes(s) ? s : " ");
function loadActionFilter() {
    try {
        const v = JSON.parse(window.localStorage.getItem(FILTER_KEY) || "null");
        if (v && Array.isArray(v.status) && Array.isArray(v.priority)) return v;
    } catch (e) { /* storage unavailable */ }
    return { status: ALL_STATUS.slice(), priority: ALL_PRIORITY.slice() };
}
function saveActionFilter(f) {
    try { window.localStorage.setItem(FILTER_KEY, JSON.stringify(f)); } catch (e) { /* ignore */ }
}
function drawActionFilter(rows, f) {
    const statusCls = v => ({ " ": "todo", "/": "prog", "x": "done", "-": "skip" })[v];
    const prioCls = v => ({ "": "none", low: "lo", medium: "md", high: "hi", extreme: "ext" })[v];
    const label = (list, chosen, all) => chosen.length === all.length ? "all" : chosen.length ? list.filter(s => chosen.includes(s.value)).map(s => s.text).join(", ") : "none";

    const bar = dv.container.createDiv({ cls: "nb-act-filter" });
    const open = bar.createEl("button", { cls: "nb-b is-small", text: "Filter…" });
    const filtered = f.status.length !== ALL_STATUS.length || f.priority.length !== ALL_PRIORITY.length;
    if (filtered) open.addClass("is-active");
    bar.createSpan({ cls: "nb-muted nb-small", text: `Status: ${label(STATUS_STEPS, f.status, ALL_STATUS)} · Priority: ${label(PRIORITY_STEPS, f.priority, ALL_PRIORITY)}` });
    const quick = bar.createDiv({ cls: "nb-act-group nb-right" });
    quick.createEl("button", { cls: "nb-b is-quiet is-small", text: "Open only" }).addEventListener("click", () => {
        f.status = [" ", "/"]; saveActionFilter(f); rerender();
    });
    quick.createEl("button", { cls: "nb-b is-quiet is-small", text: "Show all" }).addEventListener("click", () => {
        f.status = ALL_STATUS.slice(); f.priority = ALL_PRIORITY.slice(); saveActionFilter(f); rerender();
    });

    open.addEventListener("click", () => {
        const draft = { status: f.status.slice(), priority: f.priority.slice() };
        const overlay = document.body.createDiv({ cls: "task-modal-overlay" });
        const dialog = overlay.createDiv({ cls: "task-modal-dialog nb-action-modal nb-filter-modal" });
        const head = dialog.createDiv({ cls: "nb-am-head" });
        head.createDiv({ cls: "task-modal-title", text: "Show actions" });
        const x = head.createEl("button", { cls: "nb-b is-quiet is-small", text: "×" });
        const section = (title, list, key, cls) => {
            const field = dialog.createDiv({ cls: "nb-am-field" });
            const top = field.createDiv({ cls: "nb-filter-top" });
            top.createDiv({ cls: "nb-lbl", text: title });
            const all = top.createEl("button", { cls: "nb-b is-quiet is-small", text: "All" });
            const none = top.createEl("button", { cls: "nb-b is-quiet is-small", text: "None" });
            const chips = field.createDiv({ cls: "nb-am-chips" });
            const buttons = list.map(step => {
                const n = rows.filter(r => (key === "status" ? normStatus(r.status) : r.priority || "") === step.value).length;
                const b = chips.createEl("button", { cls: `nb-s nb-toggle ${cls(step.value)}`, text: `${step.text} ${n}` });
                b.addEventListener("click", () => {
                    draft[key] = draft[key].includes(step.value) ? draft[key].filter(v => v !== step.value) : [...draft[key], step.value];
                    paint();
                });
                return [step, b];
            });
            const paint = () => buttons.forEach(([step, b]) => b.toggleClass("is-off", !draft[key].includes(step.value)));
            all.addEventListener("click", () => { draft[key] = list.map(s => s.value); paint(); });
            none.addEventListener("click", () => { draft[key] = []; paint(); });
            paint();
        };
        section("Status", STATUS_STEPS, "status", statusCls);
        section("Priority", PRIORITY_STEPS, "priority", prioCls);
        const foot = dialog.createDiv({ cls: "nb-am-foot" });
        const cancel = foot.createEl("button", { cls: "nb-b is-quiet", text: "Cancel" });
        const apply = foot.createEl("button", { cls: "nb-b is-primary", text: "Apply" });
        const close = () => overlay.remove();
        x.addEventListener("click", close);
        cancel.addEventListener("click", close);
        overlay.addEventListener("mousedown", e => { if (e.target === overlay) close(); });
        dialog.addEventListener("keydown", e => { if (e.key === "Escape") close(); if (e.key === "Enter") apply.click(); });
        apply.addEventListener("click", () => {
            f.status = draft.status; f.priority = draft.priority;
            saveActionFilter(f); close(); rerender();
        });
        setTimeout(() => apply.focus(), 0);
    });
}

// ---- Scopes ---------------------------------------------------------------

if (scope === "task") {
    const here = taskRootOf(dv.current().file.path);
    if (!here) {
        dv.paragraph(`This view needs to be in a note inside "${TASKS_ROOT}".`);
    } else {
        const rows = eventTasks(`"${here.root}/events"`).map(x => toRow(x.t, x.page));
        for (const a of meetingActions()) {
            if (a.roots.some(r => r.root === here.root)) rows.push(toRow(a.t, a.page));
        }
        if (!rows.length) dv.paragraph("No actions yet.");
        else {
            const f = loadActionFilter();
            drawActionFilter(rows, f);
            const shown = rows.filter(r => f.status.includes(normStatus(r.status)) && f.priority.includes(r.priority || ""));
            if (shown.length) render(shown);
            else dv.container.createDiv({ cls: "nb-faint nb-small", text: "No actions match the filter." });
        }
    }
}

else if (scope === "active" || scope === "meeting-group") {
    const groups = new Map(); // key -> { label, rows }
    const add = (key, label, row) => {
        if (!groups.has(key)) groups.set(key, { label, rows: [] });
        groups.get(key).rows.push(row);
    };

    if (scope === "active") {
        for (const x of eventTasks(`"${ACTIVE_ROOT}"`)) add(x.info.root, taskLink(x.info.root, x.info.name), toRow(x.t, x.page));
        for (const a of meetingActions()) {
            const r = a.roots.find(r => r.state === "Active");
            if (r) add(r.root, taskLink(r.root, r.name), toRow(a.t, a.page));
        }
    } else {
        const folder = dv.current().file.folder;
        const groupName = folder.split("/").pop();
        for (const a of meetingActions(folder)) {
            const r = a.roots[0];
            if (r) add(r.root, taskLink(r.root, r.name), toRow(a.t, a.page));
            else add("~unlinked", "Not linked to a task", toRow(a.t, a.page));
        }
        // Older style: event tasks tagged [meeting:: Group]
        for (const x of eventTasks(`"${TASKS_ROOT}"`)) {
            const m = fieldValue(x.t, LEGACY_MEETING_FIELD);
            if (m && ACT.splitGroups(m).includes(groupName)) add(x.info.root, taskLink(x.info.root, x.info.name), toRow(x.t, x.page));
        }
    }

    let keys = [...groups.keys()].sort((a, b) => (a === "~unlinked") - (b === "~unlinked") || a.localeCompare(b));

    if (scope === "active") {
        // "Choose tasks": hide some active tasks; the choice is stored as
        // hidden-tasks in this note's frontmatter (new tasks show by default)
        const host = app.vault.getFileByPath(dv.current().file.path);
        const fmHidden = app.metadataCache.getFileCache(host)?.frontmatter?.[HIDDEN_FIELD];
        const hidden = new Set((Array.isArray(fmHidden) ? fmHidden : []).map(String));
        const allTasks = (app.vault.getFolderByPath(ACTIVE_ROOT)?.children || []).filter(c => c.children).map(c => c.name).sort((a, b) => a.localeCompare(b));
        keys = keys.filter(k => !hidden.has(k.split("/").pop()));
        const shownCount = allTasks.filter(n => !hidden.has(n)).length;

        const bar = dv.el("div", "", { cls: "tt-filter-bar" });
        bar.createSpan({ cls: "tt-filter-text", text: hidden.size ? `Showing ${shownCount} of ${allTasks.length} active tasks` : `All ${allTasks.length} active tasks` });
        const choose = bar.createEl("button", { cls: "nb-b is-small", text: "Choose tasks…" });
        choose.addEventListener("click", () => chooseTasks(allTasks, hidden, host));
        if (hidden.size) {
            const reset = bar.createEl("button", { cls: "nb-b is-quiet is-small", text: "Show all" });
            reset.addEventListener("click", () => saveHidden(host, []));
        }
        const refresh = bar.createEl("button", { cls: "nb-b is-quiet is-small tt-refresh", text: "↻ Refresh" });
        refresh.addEventListener("click", () => rerender());
    }

    if (!keys.length) dv.paragraph("No tasks found matching the current filters.");
    for (const key of keys) {
        const g = groups.get(key);
        dv.el("div", g.label, { cls: "active-task-header" });
        render(g.rows);
    }
}

else if (scope === "inbox") {
    // The inbox has its own view now; this keeps older { scope: "inbox" } blocks working
    await dv.view("90. Templater/Views/inbox", { days: opts.days ?? 14 });
}
else {
    dv.paragraph(`Unknown scope "${scope}". Use "task", "active", "meeting-group" or "inbox".`);
}
