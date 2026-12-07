//import moment from '.dev/types/moment';

/**
 * Create an event for any active or closed task.
 * Pick the task, then type a date (today, yesterday, mon, -2d, 15/12…) or a
 * title. Weekdays lean to the past, as in addNewEventPrefilled.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function addNewEvent(tp) {
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const CLOSED_ROOT = "2. Ongoing Tasks/Closed";
    const { Notice, TFolder } = tp.obsidian;
    const app = tp.app;


    const list = root => (app.vault.getFolderByPath(root)?.children || [])
        .filter(c => c instanceof TFolder)
        .map(c => ({ name: c.name, root: `${root}/${c.name}` }))
        .sort((a, b) => a.name.localeCompare(b.name));
    const tasks = [...list(ACTIVE_ROOT), ...list(CLOSED_ROOT).map(t => ({ ...t, closed: true }))];
    if (!tasks.length) {
        new Notice("There are no tasks to add an event to");
        return "";
    }

    const task = await tp.system.suggester(tasks.map(t => (t.closed ? `${t.name}  (closed)` : t.name)), tasks, false, "Choose task new event is for");
    if (!task) return "";

    const input = await tp.system.prompt("Event date (today, yesterday, mon, -2d, 15/12…) or a title");
    if (!input || !input.trim()) return "";
    const parsed = await tp.user.parseDate(tp, input, { prefer: "past" });
    const title = parsed ? parsed.iso : input.trim().replace(/[\\/:*?"<>|#^\[\]]/g, "");
    if (!title) return "";

    const path = `${task.root}/events/${title}.md`;
    let file = tp.file.find_tfile(path);
    if (!file) {
        await writeEvent(tp.app, task.root, title);
        file = tp.file.find_tfile(path);
    }
    if (file) await app.workspace.getLeaf("tab").openFile(file);
    return "";
}

/** Write a new event note (frontmatter, header, Notes / Tasks / Tasks Details) */
async function writeEvent(app, taskRoot, title) {
    const folder = `${taskRoot}/events`;
    if (!app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);
    const name = taskRoot.split("/").pop();
    const dash = app.vault.getFileByPath(`${taskRoot}/${name}.md`);
    const isDate = /^\d{4}-\d{2}-\d{2}$/.test(title);
    const content = [
        "---",
        `title: "${title}"`,
        "type: event",
        `description: ${isDate ? "" : title}`,
        `created-date: ${window.moment().format("YYYY-MM-DD HH-mm")}`,
        "tags: []",
        "stakeholders: []",
        `linked-to: "[[${(dash?.path || `${taskRoot}/${name}.md`).replace(/\.md$/, "")}|${name}]]"`,
        "skip: false",
        "---",
        "```dataviewjs",
        'await dv.view("90. Templater/Views/eventHeader")',
        "```",
        "",
        "## Notes",
        "",
        "",
        "## Tasks",
        "",
        "## Tasks Details",
        "",
    ].join("\n");
    return app.vault.create(`${folder}/${title}.md`, content);
}

module.exports = addNewEvent;
