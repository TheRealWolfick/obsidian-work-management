/*
 * Daily note: the information router (Live preview).
 *
 *   await dv.view("90. Templater/Views/dailyNote")                     header + route bar (above Capture)
 *   await dv.view("90. Templater/Views/dailyNote", { part: "today" })  Today block (below Capture)
 *
 * Header  ‹ previous · date · next ›, then where Capture goes:
 *           Route to task     frontmatter active-task    (Change: setActiveTask)
 *           Route to meeting  frontmatter active-meeting (Change: setActiveMeeting)
 *         Buttons: Send to task (sendLineToTask), Send to meeting
 *         (sendLinesToMeeting), New meeting (addNewMeeting), Quick capture.
 * Today   what was routed today (the Sorted section), today's meetings with
 *         "Route here", events dated today, and what is still waiting in
 *         earlier daily notes.
 */

const DAILY_ROOT = "1. Daily Notes";
const TASKS_ROOT = "2. Ongoing Tasks";
const ACTIVE_ROOT = `${TASKS_ROOT}/Active`;
const MEETINGS_ROOT = "3. Meetings";
const CAPTURE = "Capture";
const SORTED = "Sorted";
const WAITING_DAYS = 14;

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
new Function("app", await app.vault.adapter.read("90. Templater/Lib/dailyCursor.js"))(app);
const opts = input || {};
const moment = window.moment;
const page = dv.current();
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const date = page.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
const today = moment().format("YYYY-MM-DD");

function run(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}
async function openDaily(iso) {
    const path = `${DAILY_ROOT}/${iso}.md`;
    const file = app.vault.getFileByPath(path);
    if (file) return app.workspace.getLeaf(false).openFile(file);
    if (iso === today && app.commands.commands["daily-notes"]) return app.commands.executeCommandById("daily-notes");
    return app.workspace.openLinkText(path, "", false);
}
function resolve(raw) {
    if (!raw) return null;
    const linkPath = typeof raw === "object" && raw.path ? raw.path : String(raw).replace(/^"?\[\[|\]\]"?$/g, "").split("|")[0];
    const dest = app.metadataCache.getFirstLinkpathDest(linkPath, page.file.path);
    return { path: dest?.path || linkPath, file: dest };
}
function meetingName(p) {
    const group = p.file.folder.split("/")[1] || "";
    let name = p.file.name.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
    if (group && name.endsWith(` - ${group}`)) name = name.slice(0, -(group.length + 3));
    return { name: name || group, group };
}
const captureItems = () => page.file.lists.where(l => !l.parent && l.section?.subpath === CAPTURE && String(l.text || "").trim()).length;

if (!date) {
    dv.el("div", "This note's name doesn't start with a YYYY-MM-DD date.", { cls: "nb-muted" });
}

// ---- Header and route bar -------------------------------------------------------------
else if (opts.part !== "today") {
    const wrap = dv.container.createDiv({ cls: "nb-note-head nb-daily-head" });
    const dates = app.vault.getMarkdownFiles()
        .filter(f => f.path.startsWith(DAILY_ROOT + "/"))
        .map(f => f.basename.match(/^\d{4}-\d{2}-\d{2}/)?.[0]).filter(Boolean).sort();
    const prev = [...dates].reverse().find(d => d < date);
    const next = dates.find(d => d > date);

    const nav = wrap.createDiv({ cls: "nb-day-nav" });
    const navBtn = (iso, label) => {
        const b = nav.createEl("button", { cls: "nb-b is-quiet", text: label });
        if (!iso) { b.disabled = true; return; }
        b.addEventListener("click", () => openDaily(iso));
    };
    navBtn(prev, prev ? `‹ ${moment(prev).format("ddd D MMM")}` : "‹");
    const centre = nav.createDiv({ cls: "nb-day-date" });
    centre.createDiv({ cls: "nb-page-title", text: moment(date).format("dddd D MMMM") });
    const age = moment(today).diff(moment(date), "days");
    const sub = centre.createDiv({ cls: "nb-muted" });
    sub.createSpan({ text: age === 0 ? "Today" : age === 1 ? "Yesterday" : age === -1 ? "Tomorrow" : age > 0 ? `${age} days ago` : `in ${-age} days` });
    if (date !== today) {
        const t = sub.createEl("button", { cls: "nb-b is-quiet is-small nb-inline", text: "Go to today" });
        t.addEventListener("click", () => openDaily(today));
    }
    if (next) navBtn(next, `${moment(next).format("ddd D MMM")} ›`);
    else if (date === today) navBtn(moment(today).add(1, "day").format("YYYY-MM-DD"), "Tomorrow ›");
    else navBtn(null, "›");

    // Route bar
    const task = resolve(page["active-task"]);
    const taskActive = task && task.path.startsWith(ACTIVE_ROOT + "/");
    const taskName = task ? task.path.split("/")[2] || task.path : null;
    const meeting = resolve(page["active-meeting"]);
    const mp = meeting?.file ? dv.page(meeting.file.path) : null;

    const route = wrap.createDiv({ cls: "nb-two-col nb-route" });
    const tCol = route.createDiv();
    tCol.createDiv({ cls: "nb-lbl", text: "Route to task" });
    const tRow = tCol.createDiv({ cls: "nb-route-row" });
    if (task) dv.el("span", task.file ? `[[${task.file.path.replace(/\.md$/, "")}|${taskName}]]` : taskName, { container: tRow, cls: "nb-strong" });
    else tRow.createSpan({ cls: "nb-faint", text: "None" });
    if (task && !taskActive) tRow.createSpan({ cls: "nb-warn nb-small", text: "closed" });
    tRow.createEl("button", { cls: "nb-b is-quiet is-small", text: task ? "Change" : "Choose" }).addEventListener("click", () => run("setActiveTask.md"));

    const mCol = route.createDiv();
    mCol.createDiv({ cls: "nb-lbl", text: "Route to meeting" });
    const mRow = mCol.createDiv({ cls: "nb-route-row" });
    if (mp) {
        const { name, group } = meetingName(mp);
        dv.el("span", `[[${mp.file.path.replace(/\.md$/, "")}|${name}]]`, { container: mRow, cls: "nb-strong" });
        if (group && group !== name) mRow.createSpan({ cls: "nb-muted nb-small", text: group });
    } else mRow.createSpan({ cls: "nb-faint", text: "None" });
    mRow.createEl("button", { cls: "nb-b is-quiet is-small", text: mp ? "Change" : "Choose" }).addEventListener("click", () => run("setActiveMeeting.md"));

    const n = captureItems();
    const b = wrap.createDiv({ cls: "nb-buttons" });
    const toTask = b.createEl("button", { cls: "nb-b" + (n && taskActive ? " is-primary" : ""), text: n ? `Send ${n} to ${taskActive ? taskName : "task"}` : "Send to task" });
    toTask.disabled = !n;
    toTask.addEventListener("click", () => run("sendLineToTask.md"));
    const toMeeting = b.createEl("button", { cls: "nb-b", text: mp ? `Send to ${meetingName(mp).name}` : "Send to meeting" });
    toMeeting.disabled = !n;
    toMeeting.addEventListener("click", () => run("sendLinesToMeeting.md"));
    b.createEl("button", { cls: "nb-b", text: "New meeting" }).addEventListener("click", () => run("addNewMeeting.md"));
    b.createEl("button", { cls: "nb-b is-quiet", text: "Quick capture" }).addEventListener("click", () => run("quickCapture.md"));
}

// ---- Today block -------------------------------------------------------------------------
else {
    const wrap = dv.container.createDiv({ cls: "nb-today" });
    // Left: meetings and events of the day. Right (wider): what was routed.
    const right = wrap.createDiv({ cls: "nb-today-side" });
    const left = wrap.createDiv({ cls: "nb-today-main" });

    // Routed today: items listed under "## Sorted"
    const sorted = page.file.lists.where(l => !l.parent && l.section?.subpath === SORTED).array();
    const lh = left.createDiv({ cls: "nb-panel-head" });
    lh.createSpan({ cls: "nb-panel-title", text: "Routed today" });
    lh.createSpan({ cls: "nb-muted", text: sorted.length ? `${sorted.length} item${sorted.length === 1 ? "" : "s"}` : "" });
    if (!sorted.length) left.createDiv({ cls: "nb-muted", text: "Nothing sent yet. Type in Capture, then Send." });
    const rl = left.createDiv({ cls: "nb-rows" });
    for (const l of sorted) dv.el("div", l.text, { container: rl, cls: "nb-row-text" });

    // Today's meetings
    const activeMeeting = resolve(page["active-meeting"])?.file?.path;
    right.createDiv({ cls: "nb-panel-title", text: "Meetings this day" });
    const meetings = dv.pages(`"${MEETINGS_ROOT}"`).where(p => p.type === "meeting" && p.file.name.startsWith(date)).sort(p => p.file.name).array();
    if (!meetings.length) right.createDiv({ cls: "nb-muted", text: "None. Use New meeting to add one." });
    const ml = right.createDiv({ cls: "nb-rows" });
    for (const p of meetings) {
        const { name, group } = meetingName(p);
        const row = ml.createDiv({ cls: "nb-row" });
        dv.el("span", `[[${p.file.path.replace(/\.md$/, "")}|${name}]]`, { container: row });
        row.createSpan({ cls: "nb-muted", text: group });
        if (p.file.path === activeMeeting) row.createSpan({ cls: "nb-lbl nb-accent nb-right", text: "Routing here" });
        else {
            const r = row.createEl("button", { cls: "nb-b is-quiet is-small nb-right", text: "Route here" });
            r.addEventListener("click", async () => {
                const file = app.vault.getFileByPath(page.file.path);
                await app.fileManager.processFrontMatter(file, fm => { fm["active-meeting"] = `[[${p.file.path.replace(/\.md$/, "")}|${name}]]`; });
            });
        }
    }

    // Events dated this day
    right.createDiv({ cls: "nb-panel-title nb-gap", text: "Events this day" });
    const events = dv.pages(`"${TASKS_ROOT}"`).where(p => p.type === "event" && p.file.name.startsWith(date)).array();
    if (!events.length) right.createDiv({ cls: "nb-muted", text: "None" });
    const el = right.createDiv({ cls: "nb-rows" });
    for (const p of events) {
        const row = el.createDiv({ cls: "nb-row" });
        dv.el("span", `[[${p.file.path.replace(/\.md$/, "")}|${p.file.folder.split("/")[2] || p.file.name}]]`, { container: row });
        const notes = (Array.isArray(p.note) ? p.note : p.note ? [p.note] : []).length;
        const tasks = p.file.tasks.length;
        row.createSpan({ cls: "nb-muted nb-right", text: [notes ? `${notes} note${notes === 1 ? "" : "s"}` : "", tasks ? `${tasks} action${tasks === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") });
    }

    // Still waiting in earlier daily notes
    const since = moment(date).subtract(WAITING_DAYS, "days").format("YYYY-MM-DD");
    let waiting = 0;
    for (const p of dv.pages(`"${DAILY_ROOT}"`)) {
        const d = p.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
        if (!d || d >= date || d < since) continue;
        waiting += p.file.lists.where(l => !l.parent && l.section?.subpath === CAPTURE && String(l.text || "").trim()).length;
    }
    const w = right.createDiv({ cls: "nb-row nb-gap" });
    w.createSpan({ cls: "nb-muted", text: waiting ? `${waiting} still waiting from the last ${WAITING_DAYS} days` : "Nothing waiting from earlier days" });
    if (waiting) {
        const o = w.createEl("button", { cls: "nb-b is-small nb-right", text: "Open inbox" });
        o.addEventListener("click", () => app.workspace.openLinkText("0. Directory/Homepage", page.file.path, false));
    }
}
