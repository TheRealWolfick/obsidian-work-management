/*
 * Meeting header (Live preview). Put at the top of a meeting note:
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/meetingHeader")
 *   ```
 *
 * Group, date, attendees and linked tasks (with how many note:: lines each
 * has in this meeting), buttons, then the open actions for this meeting
 * group: task actions in events tagged [meeting:: <group>].
 *
 * Buttons run Templater commands (register under Template hotkeys):
 * insertTaskNote ("Note for a task…"), linkMeetingTask, addNewMeeting.
 */

const MEETINGS_ROOT = "3. Meetings";
const moment = window.moment;
const page = dv.current();
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : v.values ? Array.from(v.values) : [v]);
const asText = v => (v && typeof v === "object" && typeof v.markdown === "function" ? v.markdown() : String(v));
const group = page.file.folder.startsWith(MEETINGS_ROOT + "/") ? page.file.folder.split("/")[1] : "";

function run(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
const wrap = dv.container.createDiv({ cls: "nb-note-head" });

// Navigation within the group
const siblings = (app.vault.getFolderByPath(page.file.folder)?.children || [])
    .filter(f => f.extension === "md" && !/^000_/.test(f.basename)).map(f => f.basename).sort();
const i = siblings.indexOf(page.file.name);
const short = n => { const d = n?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]; return d ? moment(d).format("ddd D MMM") : n; };
const nav = wrap.createDiv({ cls: "nb-nav" });
const navBtn = (name, label) => {
    const b = nav.createEl("button", { cls: "nb-b is-quiet is-small", text: name ? label(short(name)) : label("none") });
    if (!name) { b.disabled = true; return; }
    b.addEventListener("click", () => app.workspace.openLinkText(`${page.file.folder}/${name}.md`, page.file.path, false));
};
navBtn(siblings[i - 1], s => `‹ ${s}`);
const crumb = nav.createDiv({ cls: "nb-crumb nb-grow" });
crumb.setText(group ? `Meetings › ${group}` : "Meeting");
navBtn(siblings[i + 1], s => `Next: ${s} ›`);

// Title and facts
const date = page.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
let title = page.file.name.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
if (group && title.endsWith(` - ${group}`)) title = title.slice(0, -(group.length + 3));
if (!title || title === group) title = group || page.file.name;
wrap.createDiv({ cls: "nb-page-title", text: title });
const facts = wrap.createDiv({ cls: "nb-facts" });
const time = String(page["created-date"] || "").match(/\d{2}-\d{2}$/)?.[0]?.replace("-", ":");
if (date) facts.createSpan({ text: moment(date).format("ddd D MMM YYYY") + (time ? ` · ${time}` : "") });
if (page.description) facts.createSpan({ text: String(page.description) });
if (group) facts.createSpan({ text: `Group ${group}` });

// People and tasks
const cols = wrap.createDiv({ cls: "nb-two-col" });
const people = cols.createDiv();
people.createDiv({ cls: "nb-lbl", text: "Attendees" });
const pl = people.createDiv({ cls: "nb-detail-tags" });
const attendees = asList(page["meeting-attendees"]);
if (!attendees.length) pl.createSpan({ cls: "nb-faint", text: "—" });
for (const a of attendees) dv.el("span", asText(a), { container: pl, cls: "nb-tag" });
const apologies = asList(page.apologies);
if (apologies.length) people.createDiv({ cls: "nb-muted nb-small", text: `Apologies: ${apologies.map(asText).join(", ").replace(/\[\[([^|\]]+\|)?([^\]]+)\]\]/g, "$2")}` });

const tasksCol = cols.createDiv();
tasksCol.createDiv({ cls: "nb-lbl", text: "Linked tasks" });
const tl = tasksCol.createDiv({ cls: "nb-detail-tags" });
const notes = asList(page.note).map(n => asText(n).trim().toLowerCase());
const linked = asList(page["linked-to-tasks"]);
if (!linked.length) tl.createSpan({ cls: "nb-faint", text: "—" });
for (const l of linked) {
    const path = typeof l === "object" && l.path ? l.path : String(l).replace(/^\[\[|\]\]$/g, "").split("|")[0];
    const dest = app.metadataCache.getFirstLinkpathDest(path, page.file.path);
    const name = dest ? (app.metadataCache.getFileCache(dest)?.frontmatter?.title || dest.basename) : path.split("/").pop();
    const count = notes.filter(n => n.startsWith(String(name).toLowerCase())).length;
    dv.el("span", `[[${(dest?.path || path).replace(/\.md$/, "")}|${name}]]${count ? ` · ${count} note${count === 1 ? "" : "s"}` : ""}`, { container: tl, cls: "nb-tag" });
}

// Buttons
const b = wrap.createDiv({ cls: "nb-buttons" });
b.createEl("button", { cls: "nb-b is-primary", text: "Note for a task…" }).addEventListener("click", () => run("insertTaskNote.md"));
b.createEl("button", { cls: "nb-b", text: "Link task" }).addEventListener("click", () => run("linkMeetingTask.md"));
b.createEl("button", { cls: "nb-b", text: "Open linked tasks" }).addEventListener("click", async () => {
    for (const l of linked) {
        const path = typeof l === "object" && l.path ? l.path : String(l).replace(/^\[\[|\]\]$/g, "").split("|")[0];
        const dest = app.metadataCache.getFirstLinkpathDest(path, page.file.path);
        if (dest) await app.workspace.getLeaf("tab").openFile(dest, { active: false });
    }
});
b.createEl("button", { cls: "nb-b is-quiet", text: "New meeting" }).addEventListener("click", () => run("addNewMeeting.md"));

// Open actions for this group
if (group) {
    const head = dv.container.createDiv({ cls: "nb-section-tools nb-actions-head" });
    head.createSpan({ cls: "nb-panel-title", text: `Open actions · ${group}` });
    head.createSpan({ cls: "nb-muted", text: "from task events tagged with this group" });
    await dv.view("90. Templater/Views/taskTable", { scope: "meeting-group", statuses: [" ", "/"], showSource: false, embedded: true });
}
