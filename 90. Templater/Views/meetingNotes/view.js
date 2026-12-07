/*
 * Meeting notes for a task page.
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/meetingNotes", { limit: 6 })
 *   ```
 *
 * Meetings link to tasks in linked-to-tasks. In a meeting, a line
 *   note:: Chiller Replacement: Plant room: shutdown needs 3 weeks' notice
 * belongs to the task titled "Chiller Replacement". This lists those lines for this
 * task, newest meeting first, with the task name taken off the front. Any
 * "topic:" after the task name is shown in grey.
 */

const opts = input || {};
const LIMIT = opts.limit ?? 6;
const MEETINGS_ROOT = "3. Meetings";
const moment = window.moment;
const page = dv.current();
const title = String(page.title || page.file.folder.split("/")[2] || page.file.name).trim();
const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : v.values ? Array.from(v.values) : [v]);
const asText = v => (v && typeof v === "object" && typeof v.markdown === "function" ? v.markdown() : String(v));
const lower = title.toLowerCase();

function strip(note) {
    const s = asText(note).trim();
    if (!s.toLowerCase().startsWith(lower)) return null;
    let rest = s.slice(title.length).replace(/^\s*[:\-–]\s*/, "");
    let topic = "";
    const m = rest.match(/^([^:\[\]]{2,60}?)\s*[:\-–]\s+(.+)$/);
    if (m && !/^https?$/i.test(m[1])) { topic = m[1].trim(); rest = m[2]; }
    return { topic, text: rest };
}

const seen = new Set();
const meetings = [];
for (const l of page.file.inlinks) {
    if (seen.has(l.path)) continue;
    seen.add(l.path);
    const p = dv.page(l.path);
    if (!p || p.type !== "meeting") continue;
    const notes = asList(p.note).map(strip).filter(Boolean);
    if (!notes.length) continue;
    const date = p.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";
    const group = p.file.folder.startsWith(MEETINGS_ROOT + "/") ? p.file.folder.split("/")[1] : "";
    let name = p.file.name.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
    if (group && name.endsWith(` - ${group}`)) name = name.slice(0, -(group.length + 3));
    if (name === group || !name) name = group || p.file.name;
    meetings.push({ p, date, group, name, notes });
}
meetings.sort((a, b) => b.date.localeCompare(a.date));

if (!meetings.length) dv.container.createDiv({ cls: "nb-faint nb-small", text: "No meeting notes yet" });

if (meetings.length) {
    const box = dv.container.createDiv({ cls: "nb-meeting-notes" });
    let showAll = false;
    const draw = () => {
        box.empty();
        for (const m of showAll ? meetings : meetings.slice(0, LIMIT)) {
            const who = box.createDiv({ cls: "nb-mn-who" });
            dv.el("div", `[[${m.p.file.path.replace(/\.md$/, "")}|${m.name.replace(/[|\]]/g, " ")}]]`, { container: who });
            who.createDiv({ cls: "nb-muted nb-small", text: [m.group, m.date ? moment(m.date).format("ddd D MMM YY") : ""].filter(Boolean).join(" · ") });
            const list = box.createDiv({ cls: "nb-mn-notes" });
            for (const n of m.notes) {
                const line = list.createDiv();
                if (n.topic) line.createSpan({ cls: "nb-faint nb-small", text: `${n.topic} · ` });
                dv.el("span", n.text, { container: line });
            }
        }
        if (meetings.length > LIMIT) {
            const more = box.createEl("button", { cls: "nb-b is-quiet is-small nb-mn-more", text: showAll ? "Show fewer" : `Show all ${meetings.length} meetings` });
            more.addEventListener("click", () => { showAll = !showAll; draw(); });
        }
    };
    draw();
}
