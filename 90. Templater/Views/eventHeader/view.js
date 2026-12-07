/*
 * Event header (Live preview). Put at the top of an event note:
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/eventHeader")
 *   ```
 *
 * Shows which task the event belongs to, its date and open actions, with
 * buttons to move between the task's events, add an action, or open the task.
 * Type the Notes and Tasks sections below it as usual.
 */

const moment = window.moment;
const page = dv.current();
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const parts = page.file.folder.split("/");                 // 2. Ongoing Tasks / Active / <task> / events
const inTask = parts[0] === "2. Ongoing Tasks" && parts.length >= 4;
const root = parts.slice(0, 3).join("/");
const taskName = parts[2] || "";
const dashPath = inTask ? (app.vault.getFileByPath(`${root}/${taskName}.md`) || app.vault.getFileByPath(`${root}/Dashboard.md`))?.path : null;
const parseDateCore = new Function(await app.vault.adapter.read("90. Templater/Lib/parseDateCore.js"))();
const ACT = new Function("app", "moment", await app.vault.adapter.read("90. Templater/Lib/actionModal.js"))(app, moment);

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
const wrap = dv.container.createDiv({ cls: "nb-note-head" });

// Navigation between this task's events
const siblings = (app.vault.getFolderByPath(page.file.folder)?.children || [])
    .filter(f => f.extension === "md").map(f => f.basename).sort();
const i = siblings.indexOf(page.file.name);
const nav = wrap.createDiv({ cls: "nb-nav" });
const navBtn = (name, label) => {
    const b = nav.createEl("button", { cls: "nb-b is-quiet is-small", text: label });
    if (!name) { b.disabled = true; return; }
    b.addEventListener("click", () => app.workspace.openLinkText(`${page.file.folder}/${name}.md`, page.file.path, false));
};
navBtn(siblings[i - 1], "‹ Previous event");
const crumb = nav.createDiv({ cls: "nb-crumb nb-grow" });
if (dashPath) dv.el("span", `[[${dashPath.replace(/\.md$/, "")}|${taskName}]] › Events`, { container: crumb });
navBtn(siblings[i + 1], "Next event ›");

// Title and facts
const date = page.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
const title = page.description && page.description !== "From daily note" && page.description !== "Actions"
    ? page.description : date ? moment(date).format("dddd D MMMM YYYY") : page.file.name;
wrap.createDiv({ cls: "nb-page-title", text: title });
const facts = wrap.createDiv({ cls: "nb-facts" });
if (date && title !== moment(date).format("dddd D MMMM YYYY")) facts.createSpan({ text: moment(date).format("ddd D MMM YYYY") });
if (dashPath) dv.el("span", `Task [[${dashPath.replace(/\.md$/, "")}|${taskName}]]`, { container: facts });
const open = page.file.tasks.where(t => t.status === " " || t.status === "/").length;
facts.createSpan({ text: open ? `${open} open action${open === 1 ? "" : "s"}` : "No open actions" });
if (String(page.skip) === "true") facts.createSpan({ cls: "nb-faint", text: "Hidden from the events log until it has a note" });

// Buttons
const b = wrap.createDiv({ cls: "nb-buttons" });
b.createEl("button", { cls: "nb-b is-primary", text: "Add action" }).addEventListener("click", () => {
    ACT.openActionModal({
        title: "Add action",
        parse: s => parseDateCore(moment, s, { prefer: "future" })?.format("YYYY-MM-DD") || null,
        onSave: async v => {
            const file = app.vault.getFileByPath(page.file.path);
            await ACT.addToEvent(file, ACT.newLine(v, moment().format("YYYY-MM-DD")));
            if (v.details) await ACT.ensureDetails(file, v.details);
            notice("Action added");
        },
    });
});
if (dashPath) b.createEl("button", { cls: "nb-b", text: "Open task" }).addEventListener("click", () => app.workspace.openLinkText(dashPath, page.file.path, false));
