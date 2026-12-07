//import moment from '.dev/types/moment';

/**
 * Create (or open) an event in the current task's events folder.
 *
 *   addNewEventPrefilled(tp, "today")  -> event for today
 *   addNewEventPrefilled(tp, "")       -> asks for a date or title
 *
 * The date can be typed naturally: today, yesterday, mon, last fri, -2d,
 * 15/12, 15 dec… Weekdays lean to the past here ("mon" = the most recent
 * Monday, today included), since events usually record something that has
 * happened. Anything that isn't a date (e.g. "General Tasks") is used as the
 * title as typed.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {string} date
 */
async function addNewEventPrefilled(tp, date) {
    const { Notice } = tp.obsidian;

    // The task folder this note belongs to (dashboard or any note inside the task)
    const folder = tp.file.folder(true);
    const parts = folder.split("/");
    const taskRoot = folder.startsWith("2. Ongoing Tasks/") && parts.length >= 3 ? parts.slice(0, 3).join("/") : folder;

    let input = date;
    if (!input) {
        input = await tp.system.prompt("Event date (today, yesterday, mon, -2d, 15/12…) or a title");
        if (!input || !input.trim()) return "";
    }

    const parsed = await tp.user.parseDate(tp, input, { prefer: "past" });
    const title = parsed ? parsed.iso : input.trim().replace(/[\\/:*?"<>|#^\[\]]/g, "");
    if (!title) return "";
    if (parsed && !date) new Notice(`Event: ${parsed.label}`);

    const path = `${taskRoot}/events/${title}.md`;
    let existing = tp.file.find_tfile(path);
    if (!existing) {
        await writeEvent(tp.app, taskRoot, title);
        existing = tp.file.find_tfile(path);
    }
    if (existing) await tp.app.workspace.getLeaf("tab").openFile(existing);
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

module.exports = addNewEventPrefilled;
