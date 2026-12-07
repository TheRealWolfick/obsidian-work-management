/*
 * Events log for a task page, newest first.
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/taskEvents", { limit: 8 })
 *   ```
 *
 * Lists the notes in this task's events folder (skipped ones, e.g. events
 * that only hold tasks, are left out). "Show all" expands the list.
 */

const opts = input || {};
const LIMIT = opts.limit ?? 8;
const moment = window.moment;
const page = dv.current();
const root = page.file.folder.split("/").slice(0, 3).join("/");
const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : v.values ? Array.from(v.values) : [v]);

const events = dv.pages(`"${root}/events"`)
    .where(p => p.type === "event" && String(p.skip) !== "true")
    .sort(p => p.file.name, "desc")
    .array();

if (!events.length) dv.container.createDiv({ cls: "nb-faint nb-small", text: "No events yet" });

if (events.length) {
    const box = dv.container.createDiv({ cls: "nb-events" });
    let showAll = false;
    const text = v => (v === null || v === undefined ? "" : typeof v === "object" && typeof v.toISODate === "function" ? v.toISODate() : typeof v === "object" && typeof v.markdown === "function" ? v.markdown() : String(v));
    const draw = () => {
        box.empty();
        const table = box.createEl("table", { cls: "nb-table nb-events-table" });
        const head = table.createEl("thead").createEl("tr");
        for (const h of ["Event", "Notes"]) head.createEl("th", { text: h });
        const body = table.createEl("tbody");
        for (const p of showAll ? events : events.slice(0, LIMIT)) {
            const tr = body.createEl("tr");
            const date = p.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || text(p.title).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
            const desc = text(p.description).trim();
            const titleText = text(p.title).trim();
            const named = desc && !/^(from daily note|actions)$/i.test(desc) ? desc
                : titleText && !/^\d{4}-\d{2}-\d{2}/.test(titleText) ? titleText : "";
            const label = named || (date ? moment(date).format("ddd D MMM YYYY") : p.file.name);
            const cell = tr.createEl("td", { cls: "nb-ev-name" });
            dv.el("div", `[[${p.file.path.replace(/\.md$/, "")}|${label.replace(/[|\]]/g, " ")}]]`, { container: cell });
            const sub = [];
            if (named && date) sub.push(moment(date).format("ddd D MMM YYYY"));
            const tasks = p.file.tasks.length;
            const open = p.file.tasks.where(t => t.status === " " || t.status === "/").length;
            if (tasks) sub.push(`${tasks} action${tasks === 1 ? "" : "s"}${open ? `, ${open} open` : ""}`);
            if (sub.length) cell.createDiv({ cls: "nb-muted nb-small", text: sub.join(" · ") });
            const notesCell = tr.createEl("td", { cls: "nb-ev-notes" });
            const notes = asList(p.note);
            if (!notes.length) notesCell.createSpan({ cls: "nb-faint", text: "—" });
            for (const n of notes) dv.el("div", text(n), { container: notesCell, cls: "nb-ev-note" });
        }
        if (events.length > LIMIT) {
            const more = box.createEl("button", { cls: "nb-b is-quiet is-small", text: showAll ? "Show fewer" : `Show all ${events.length}` });
            more.addEventListener("click", () => { showAll = !showAll; draw(); });
        }
    };
    draw();
}
