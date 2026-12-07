/*
 * Active task page header (Reading view).
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/taskPage")
 *   ```
 *
 * Title, buttons, the numbers kept by updateTaskStats, and the task details.
 * Buttons run Templater commands (register under Settings → Templater →
 * Template hotkeys): addNewEventToday, addNewEventSelectDate, createTaskNote,
 * editTaskDetails, addFileList, editFileList, closeActiveTask / reopenClosedTask.
 * "Add action" opens the action form and adds the action to an event.
 */

const MEETINGS_ROOT = "3. Meetings";
const STALE_DAYS = 14;
const FIELDS = [
    ["stakeholders", "Stakeholders", "tags"],
    ["purchase-orders", "Purchase orders", "lines"],
    ["awaiting", "Awaiting", "lines"],
    ["quotes", "Quotes", "lines"],
    ["links", "Links", "lines"],
];

const moment = window.moment;
const page = dv.current();
const parts = page.file.folder.split("/");          // 2. Ongoing Tasks / Active / <task>
const root = parts.slice(0, 3).join("/");
const closed = parts[1] === "Closed";
const name = page.title || parts[2] || page.file.name;
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
new Function("app", await app.vault.adapter.read("90. Templater/Lib/dailyCursor.js"))(app);
const parseDateCore = new Function(await app.vault.adapter.read("90. Templater/Lib/parseDateCore.js"))();
const ACT = new Function("app", "moment", await app.vault.adapter.read("90. Templater/Lib/actionModal.js"))(app, moment);

function run(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}
const iso = v => {
    if (!v) return null;
    if (typeof v === "object" && typeof v.toISODate === "function") return v.toISODate();
    return String(v).match(/\d{4}-\d{2}-\d{2}/)?.[0] || null;
};
const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : v.values ? Array.from(v.values) : [v]);
const md = v => {
    if (v && typeof v === "object" && typeof v.markdown === "function") return v.markdown();
    const s = String(v).trim();
    if (/^https?:\/\/\S+$/i.test(s)) {
        try { return `[${new URL(s).hostname.replace(/^www\./, "")}](${s})`; } catch (e) { return s; }
    }
    return s;
};

// Reference tools: { part: "reference" } draws the file list buttons only
if (input?.part === "reference") {
    const tools = dv.container.createDiv({ cls: "nb-section-tools" });
    tools.createEl("button", { cls: "nb-b is-small", text: "Add file list" }).addEventListener("click", () => run("addFileList.md"));
    tools.createEl("button", { cls: "nb-b is-quiet is-small", text: "Edit file list" }).addEventListener("click", () => run("editFileList.md"));
    (new Function("dv", await app.vault.adapter.read("90. Templater/Lib/dock.js"))(dv))(tools, 2);
    return;
}

new Function("app", "dv", await app.vault.adapter.read("90. Templater/Lib/readingMode.js"))(app, dv);
const wrap = dv.container.createDiv({ cls: "nb-task-page" });
// Redraw when this page's properties change (Edit details, stats updates)
{
    const host = dv.container;
    let t = null;
    const ref = app.metadataCache.on("changed", f => {
        if (!host.isConnected) { app.metadataCache.offref(ref); return; }
        if (f.path !== page.file.path) return;
        clearTimeout(t);
        t = setTimeout(async () => { app.metadataCache.offref(ref); host.empty(); await dv.view("90. Templater/Views/taskPage", input); }, 300);
    });
    if (dv.component?.registerEvent) dv.component.registerEvent(ref);
}

// ---- Header -----------------------------------------------------------------------
const head = wrap.createDiv({ cls: "nb-tp-head" });
const left = head.createDiv({ cls: "nb-tp-title" });
const crumb = left.createDiv({ cls: "nb-crumb" });
dv.el("span", "[[Homepage]]", { container: crumb });
crumb.createSpan({ text: closed ? " › Closed tasks" : " › Active tasks" });
left.createDiv({ cls: "nb-page-title", text: name });
const meta = left.createDiv({ cls: "nb-tp-meta" });
if (closed) meta.createSpan({ cls: "nb-tag is-grey", text: "Closed" });
const awaiting = asList(page.awaiting);
if (awaiting.length) meta.createSpan({ cls: "nb-tag is-warn", text: `Awaiting ${awaiting.length}` });
if (iso(page.created_on)) meta.createSpan({ cls: "nb-muted", text: `Opened ${moment(iso(page.created_on)).format("D MMM YYYY")}` });

const buttons = head.createDiv({ cls: "nb-buttons" });
const btn = (text, cls, fn) => buttons.createEl("button", { cls: `nb-b ${cls}`.trim(), text }).addEventListener("click", fn);
btn("New event", "is-primary", () => run("addNewEventToday.md"));
btn("Event on a date…", "", () => run("addNewEventSelectDate.md"));
btn("Add action", "", () => addAction());
btn("New note", "", () => run("createTaskNote.md"));
btn("Edit details", "", () => run("editTaskDetails.md"));
btn(closed ? "Reopen task" : "Close task", "is-quiet", () => run(closed ? "reopenClosedTask.md" : "closeActiveTask.md"));

// ---- Numbers ----------------------------------------------------------------------
const nums = wrap.createDiv({ cls: "nb-numbers" });
const tile = (value, label, cls = "") => {
    const t = nums.createDiv({ cls: `nb-num ${cls}`.trim() });
    t.createDiv({ cls: "nb-num-value", text: value === null || value === undefined || value === "" ? "–" : String(value) });
    t.createDiv({ cls: "nb-lbl", text: label });
};
const last = iso(page["last-activity"]);
const idle = page["days-since-activity"];
tile(page["outstanding-tasks"], "Outstanding", page["outstanding-tasks"] > 0 && closed ? "is-warn" : "");
tile(page.events, "Events");
tile(page.documents, "Documents");
tile(page["days-open"], closed ? "Days open (total)" : "Days open");
tile(closed ? (iso(page.closed_on) ? moment(iso(page.closed_on)).format("ddd D MMM") : "–") : last ? moment(last).format("ddd D MMM") : "–", closed ? "Closed" : "Last activity", "is-small");
tile(idle, "Days idle", idle >= STALE_DAYS && !closed ? "is-warn" : "");

// ---- Details ----------------------------------------------------------------------
const grid = wrap.createDiv({ cls: "nb-details" });
for (const [key, label, kind] of FIELDS) {
    const box = grid.createDiv({ cls: "nb-detail" });
    box.createDiv({ cls: "nb-lbl", text: label });
    const items = asList(page[key]);
    const body = box.createDiv({ cls: kind === "tags" ? "nb-detail-tags" : "nb-detail-lines" });
    if (!items.length) body.createSpan({ cls: "nb-faint", text: "—" });
    for (const v of items) dv.el(kind === "tags" ? "span" : "div", md(v), { container: body, cls: kind === "tags" ? "nb-tag" : "" });
}

// Custom fields: "Name :: value" entries in custom-fields (Edit details → Custom fields)
const fmNow = app.metadataCache.getFileCache(app.vault.getFileByPath(page.file.path))?.frontmatter || {};
const customList = Array.isArray(fmNow["custom-fields"]) ? fmNow["custom-fields"] : fmNow["custom-fields"] ? [fmNow["custom-fields"]] : [];
for (const raw of customList) {
    const str = String(raw);
    const i = str.indexOf("::");
    const label = i === -1 ? "Field" : str.slice(0, i).trim();
    const value = (i === -1 ? str : str.slice(i + 2)).trim();
    const box = grid.createDiv({ cls: "nb-detail nb-custom" });
    box.createDiv({ cls: "nb-lbl", text: label });
    const body = box.createDiv({ cls: "nb-detail-lines" });
    if (/^-?\$\s?[\d,]+(\.\d+)?$/.test(value)) body.createDiv({ cls: "nb-money", text: value });
    else dv.el("div", md(value), { container: body });
}

// Related meetings: latest meeting per group among meetings linking to this task
const box = grid.createDiv({ cls: "nb-detail" });
box.createDiv({ cls: "nb-lbl", text: "Related meetings" });
const mbody = box.createDiv({ cls: "nb-detail-lines" });
const latest = new Map();
for (const l of page.file.inlinks) {
    const p = dv.page(l.path);
    if (!p || p.type !== "meeting") continue;
    const group = p.file.folder.startsWith(MEETINGS_ROOT + "/") ? p.file.folder.split("/")[1] : "";
    const date = p.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";
    const cur = latest.get(group);
    if (!cur || date > cur.date) latest.set(group, { p, date });
}
if (!latest.size) mbody.createSpan({ cls: "nb-faint", text: "—" });
for (const [group, { p, date }] of [...latest.entries()].sort((a, b) => b[1].date.localeCompare(a[1].date)).slice(0, 4)) {
    const line = mbody.createDiv();
    dv.el("span", `[[${p.file.path.replace(/\.md$/, "")}|${group || p.file.name}]]`, { container: line });
    if (date) line.createSpan({ cls: "nb-muted", text: ` · ${moment(date).format("ddd D MMM")}` });
}

// ---- Add action -------------------------------------------------------------------
async function addAction() {
    const today = moment().format("YYYY-MM-DD");
    const folder = app.vault.getFolderByPath(`${root}/events`);
    const events = (folder?.children || []).filter(f => f.extension === "md").sort((a, b) => b.basename.localeCompare(a.basename));
    const options = [];
    if (!events.some(f => f.basename === today)) options.push({ value: `${root}/events/${today}.md`, label: `New event today (${moment().format("ddd D MMM")})` });
    for (const f of events.slice(0, 30)) {
        const desc = app.metadataCache.getFileCache(f)?.frontmatter?.description;
        options.push({ value: f.path, label: desc && desc !== "From daily note" ? `${f.basename} · ${desc}` : f.basename });
    }
    ACT.openActionModal({
        title: `Add action · ${name}`,
        extra: { label: "Event", options },
        parse: s => parseDateCore(moment, s, { prefer: "future" })?.format("YYYY-MM-DD") || null,
        onSave: async v => {
            let file = app.vault.getFileByPath(v.extra);
            if (!file) {
                if (!app.vault.getFolderByPath(`${root}/events`)) await app.vault.createFolder(`${root}/events`);
                file = await app.vault.create(v.extra, [
                    "---", `title: ${today}`, "type: event", "description: Actions", `created-date: ${moment().format("YYYY-MM-DD HH-mm")}`,
                    "tags: []", "stakeholders: []", `linked-to: "[[${page.file.path.replace(/\.md$/, "")}|${name}]]"`, "skip: true", "auto-skip: true", "---",
                    "```dataviewjs", 'await dv.view("90. Templater/Views/eventHeader")', "```", "",
                    "## Notes", "", "## Tasks", "", "## Tasks Details", "",
                ].join("\n"));
            }
            await ACT.addToEvent(file, ACT.newLine(v, today));
            if (v.details) await ACT.ensureDetails(file, v.details);
            notice(`Action added to ${file.basename}`);
        },
    });
}
