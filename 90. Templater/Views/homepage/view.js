/*
 * Homepage (Reading view). Two parts, each in its own dataviewjs block:
 *
 *   await dv.view("90. Templater/Views/homepage", { part: "top" })
 *       header, every active task, quick links, notebook actions
 *   await dv.view("90. Templater/Views/homepage", { part: "incoming" })
 *       the inbox, this week's meetings and waiting on others, on a lighter band
 *
 * Links and buttons come from 0. Directory/config.md:
 *   quick-link::  / quick-link2::      note paths, shown as Quick links / Bases
 *   action:: / action-2:: / action-3:: inline buttons (`button-…`) shown as
 *                                      Tasks / People / Upkeep
 */

const CONFIG = "0. Directory/config";
const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
const MEETINGS_ROOT = "3. Meetings";
const DAILY_ROOT = "1. Daily Notes";
const STALE_DAYS = 14;
const ACTION_GROUPS = [["action", "Tasks"], ["action-2", "People"], ["action-3", "Upkeep"]];
const LINK_GROUPS = [["quick-link", "Quick links"], ["quick-link2", "Bases"]];

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
new Function("app", await app.vault.adapter.read("90. Templater/Lib/dailyCursor.js"))(app);
const opts = input || {};
const part = opts.part || "top";
// Redraw when active tasks are created, closed or reopened
(new Function("app", "dv", "input", await app.vault.adapter.read("90. Templater/Lib/autoRefresh.js"))(app, dv, input))("90. Templater/Views/homepage", ["2. Ongoing Tasks/", "3. Meetings/"]);
const moment = window.moment;
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : v.values ? Array.from(v.values) : [v]);
const iso = v => (v && typeof v === "object" && typeof v.toISODate === "function" ? v.toISODate() : String(v || "").match(/\d{4}-\d{2}-\d{2}/)?.[0] || null);
const linkOf = (path, label) => `[[${path.replace(/\.md$/, "")}|${String(label).replace(/[|\]]/g, " ")}]]`;

function run(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}

async function openToday() {
    const today = moment().format("YYYY-MM-DD");
    const file = app.vault.getFileByPath(`${DAILY_ROOT}/${today}.md`);
    if (file) return app.workspace.getLeaf(false).openFile(file);
    if (app.commands.commands["daily-notes"]) return app.commands.executeCommandById("daily-notes");
    return app.workspace.openLinkText(`${DAILY_ROOT}/${today}.md`, "", false);
}

/** Active tasks with their dashboard pages */
function activeTasks() {
    const folder = app.vault.getFolderByPath(ACTIVE_ROOT);
    return (folder?.children || []).filter(c => c.children).map(c => {
        const dash = app.vault.getFileByPath(`${c.path}/${c.name}.md`) || app.vault.getFileByPath(`${c.path}/Dashboard.md`);
        return { name: c.name, root: c.path, dash, page: dash ? dv.page(dash.path) : null };
    }).sort((a, b) => a.name.localeCompare(b.name));
}

if (part === "top") {
    new Function("app", "dv", await app.vault.adapter.read("90. Templater/Lib/readingMode.js"))(app, dv);
    const wrap = dv.container.createDiv({ cls: "nb-home-top" });

    const head = wrap.createDiv({ cls: "nb-home-head" });
    const t = head.createDiv();
    t.createDiv({ cls: "nb-lbl", text: moment().format("dddd D MMMM") });
    t.createDiv({ cls: "nb-page-title", text: "Homepage" });
    const hb = head.createDiv({ cls: "nb-buttons" });
    hb.createEl("button", { cls: "nb-b is-primary", text: "Today's note" }).addEventListener("click", openToday);
    hb.createEl("button", { cls: "nb-b", text: "Quick capture" }).addEventListener("click", () => run("quickCapture.md"));
    hb.createEl("button", { cls: "nb-b", text: "New meeting" }).addEventListener("click", () => run("addNewMeeting.md"));

    const grid = wrap.createDiv({ cls: "nb-home-grid" });

    // Active tasks — every one, no truncation
    const tasksBox = grid.createDiv({ cls: "nb-home-tasks" });
    const tasks = activeTasks();
    const th = tasksBox.createDiv({ cls: "nb-panel-head" });
    th.createSpan({ cls: "nb-panel-title", text: "Active tasks" });
    th.createSpan({ cls: "nb-muted", text: String(tasks.length) });
    const table = tasksBox.createEl("table", { cls: "nb-table" });
    const hr = table.createEl("thead").createEl("tr");
    hr.createEl("th", { text: "Task" });
    hr.createEl("th", { text: "Open", cls: "nb-right" });
    hr.createEl("th", { text: "Idle", cls: "nb-right" });
    const tb = table.createEl("tbody");
    for (const x of tasks) {
        const tr = tb.createEl("tr");
        dv.el("span", x.dash ? linkOf(x.dash.path, x.name) : x.name, { container: tr.createEl("td") });
        const open = x.page?.["outstanding-tasks"];
        tr.createEl("td", { cls: "nb-right" + (open ? "" : " nb-faint"), text: open === undefined || open === null ? "–" : String(open) });
        const idle = x.page?.["days-since-activity"];
        tr.createEl("td", { cls: "nb-right" + (idle >= STALE_DAYS ? " nb-warn" : " nb-muted"), text: idle === undefined || idle === null ? "–" : `${idle}d` });
    }

    // Links and actions from the config note
    const config = dv.page(CONFIG);
    const linksBox = grid.createDiv({ cls: "nb-home-side" });
    for (const [key, label] of LINK_GROUPS) {
        const items = asList(config?.[key]);
        if (!items.length) continue;
        linksBox.createDiv({ cls: "nb-panel-title", text: label });
        const col = linksBox.createDiv({ cls: "nb-link-list" });
        for (const v of items) {
            const path = typeof v === "object" && v.path ? v.path : String(v).trim();
            const label2 = path.replace(/\.(md|base)$/, "").split("/").pop();
            dv.el("div", `[[${path}|${label2}]]`, { container: col, cls: "nb-link-item" });
        }
    }

    const actBox = grid.createDiv({ cls: "nb-home-side" });
    actBox.createDiv({ cls: "nb-panel-title", text: "Notebook actions" });
    for (const [key, label] of ACTION_GROUPS) {
        const items = asList(config?.[key]);
        if (!items.length) continue;
        actBox.createDiv({ cls: "nb-lbl nb-group-label", text: label });
        const col = actBox.createDiv({ cls: "nb-action-list" });
        for (const v of items) dv.el("div", String(v), { container: col });
    }
    if (!config) actBox.createDiv({ cls: "nb-muted", text: `Couldn't find ${CONFIG}.md` });
}

else if (part === "incoming") {
    dv.container.addClass("nb-band");
    await dv.view("90. Templater/Views/inbox", { days: opts.days ?? 14 });

    const cols = dv.container.createDiv({ cls: "nb-home-cols" });

    // This week's meetings
    const mBox = cols.createDiv();
    mBox.createDiv({ cls: "nb-panel-title", text: "This week's meetings" });
    const start = moment().startOf("isoWeek").format("YYYY-MM-DD");
    const end = moment().endOf("isoWeek").format("YYYY-MM-DD");
    const today = moment().format("YYYY-MM-DD");
    const meetings = dv.pages(`"${MEETINGS_ROOT}"`)
        .where(p => p.type === "meeting")
        .map(p => ({ p, date: p.file.name.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "" }))
        .where(x => x.date >= start && x.date <= end)
        .sort(x => x.p.file.name)
        .array();
    if (!meetings.length) mBox.createDiv({ cls: "nb-muted", text: "No meetings this week." });
    const ml = mBox.createDiv({ cls: "nb-rows" });
    for (const { p, date } of meetings) {
        const row = ml.createDiv({ cls: "nb-row" + (date < today ? " is-past" : "") });
        row.createSpan({ cls: "nb-muted nb-nowrap", text: moment(date).format("ddd D") });
        const group = p.file.folder.split("/")[1] || "";
        let name = p.file.name.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
        if (group && name.endsWith(` - ${group}`)) name = name.slice(0, -(group.length + 3));
        dv.el("span", linkOf(p.file.path, name || group), { container: row });
        row.createSpan({ cls: "nb-muted", text: group });
    }

    // Waiting on others: "awaiting" entries on active task pages
    const wBox = cols.createDiv();
    wBox.createDiv({ cls: "nb-panel-title", text: "Waiting on others" });
    const wl = wBox.createDiv({ cls: "nb-rows" });
    let any = false;
    for (const x of activeTasks()) {
        for (const a of asList(x.page?.awaiting)) {
            any = true;
            const row = wl.createDiv({ cls: "nb-row" });
            dv.el("span", typeof a === "object" && a.markdown ? a.markdown() : String(a), { container: row });
            dv.el("span", x.dash ? linkOf(x.dash.path, x.name) : x.name, { container: row, cls: "nb-muted" });
            const idle = x.page?.["days-since-activity"];
            row.createSpan({ cls: idle >= STALE_DAYS ? "nb-warn nb-right" : "nb-muted nb-right", text: idle === undefined || idle === null ? "" : `${idle}d` });
        }
    }
    if (!any) wBox.createDiv({ cls: "nb-muted", text: "Nothing awaited. Add entries with Edit details on a task." });
}
