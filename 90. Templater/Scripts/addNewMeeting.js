//import moment from '.dev/types/moment';

/**
 * Create a meeting note in a meeting group:
 *   3. Meetings/<group>/YYYY-MM-DD - <title> - <group>.md
 *
 * The note is written in one step with its final name and contents, so
 * Templater's on-create file templates (e.g. the ".*" -> Data.md rule)
 * don't run on it and rename it.
 *
 * Steps: pick a group (or create a new one) -> title (optional) -> meeting
 * type -> date (defaults to today) -> linked tasks (optional, pick several).
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function addNewMeeting(tp) {
    const MEETINGS_ROOT = "3. Meetings";
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const GROUP_TASKS_NOTE = "000_active_tasks";
    const NEW_GROUP = "__new__";
    const DONE = "__done__";

    const { Notice, TFolder } = tp.obsidian;
    const app = tp.app;

    const subfolders = path => (app.vault.getFolderByPath(path)?.children || [])
        .filter(c => c instanceof TFolder && c.name !== "attachments")
        .map(c => c.name)
        .sort((a, b) => a.localeCompare(b));
    const clean = s => s.replace(/[\\/:*?"<>|#^\[\]]/g, "").replace(/\s+/g, " ").trim();

    // ---- Group ----------------------------------------------------------------
    const groups = subfolders(MEETINGS_ROOT);
    let group = await tp.system.suggester(["+ New meeting group…", ...groups], [NEW_GROUP, ...groups], false, "Meeting group");
    if (!group) return "";

    if (group === NEW_GROUP) {
        const name = clean((await tp.system.prompt("Name of the new meeting group")) || "");
        if (!name) return "";
        if (groups.some(g => g.toLowerCase() === name.toLowerCase())) {
            group = groups.find(g => g.toLowerCase() === name.toLowerCase());
            new Notice(`"${group}" already exists, using it`);
        } else {
            group = name;
            await app.vault.createFolder(`${MEETINGS_ROOT}/${group}`);
            // The group's task list
            await app.vault.create(`${MEETINGS_ROOT}/${group}/${GROUP_TASKS_NOTE}.md`, [
                "---",
                `title: ${group}`,
                "type: Active Tasks",
                `created_on: ${tp.date.now("YYYY-MM-DD")}`,
                "cssclasses:",
                "  - wide-page",
                "  - format-table",
                "tags:",
                "---",
                `## ${group} - Active Tasks`,
                "```dataviewjs",
                'await dv.view("90. Templater/Views/taskTable", { scope: "meeting-group", statuses: [" ", "/"] })',
                "```",
                "",
            ].join("\n"));
        }
    }
    const folder = `${MEETINGS_ROOT}/${group}`;

    // ---- Title, type, date ------------------------------------------------------
    const titleInput = await tp.system.prompt("Title for the meeting (can leave blank)");
    if (titleInput === null) return "";
    const title = clean(titleInput || "");

    const description = await tp.system.prompt("Type of meeting (Weekly, Quarterly, Ad hoc…)", "Ad hoc");
    if (description === null) return "";

    // Default to the daily note's date when run from a daily note, otherwise today
    const today = tp.date.now("YYYY-MM-DD");
    const active = app.workspace.getActiveFile();
    const dailyDate = active?.path.startsWith("1. Daily Notes/") ? active.basename.match(/^\d{4}-\d{2}-\d{2}/)?.[0] : null;
    const typed = await tp.system.prompt("Meeting date (today, thu, next mon, 15/12…)", dailyDate || today);
    if (typed === null) return "";
    const parsed = await tp.user.parseDate(tp, typed.trim() || today, { prefer: "future", base: dailyDate || undefined });
    if (!parsed) {
        new Notice(`"${typed}" isn't a date I recognise (try thu, +2d or 15/12)`);
        return "";
    }
    const date = parsed.iso;

    // ---- Linked tasks (optional, repeat until Done) -------------------------------
    const linked = [];
    const tasks = subfolders(ACTIVE_ROOT);
    while (tasks.length) {
        const remaining = tasks.filter(t => !linked.includes(t));
        const label = linked.length ? `✓ Done (${linked.join(", ")})` : "✓ Done (no linked tasks)";
        const pick = await tp.system.suggester([label, ...remaining], [DONE, ...remaining], false, "Link the meeting to a task (optional)");
        if (!pick || pick === DONE) break;
        linked.push(pick);
        if (linked.length === tasks.length) break;
    }
    const linkFor = name => {
        const dash = app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/${name}.md`) || app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/Dashboard.md`);
        const target = dash ? dash.path : `${ACTIVE_ROOT}/${name}/${name}.md`;
        return `"[[${target}|${name}]]"`;
    };

    // ---- Create the note ----------------------------------------------------------
    const baseName = title ? `${date} - ${title} - ${group}` : `${date} - ${group}`;
    let path = `${folder}/${baseName}.md`;
    for (let n = 2; app.vault.getAbstractFileByPath(path); n++) path = `${folder}/${baseName} (${n}).md`;
    const noteTitle = path.split("/").pop().replace(/\.md$/, "");

    const yamlText = s => (/^[\w .,()&'-]*$/.test(s) && !/^\d/.test(s) ? s : JSON.stringify(s));
    const content = [
        "---",
        `title: ${yamlText(noteTitle)}`,
        "type: meeting",
        `description: ${yamlText(description.trim())}`,
        `created-date: ${tp.date.now("YYYY-MM-DD HH-mm")}`,
        "tags: []",
        linked.length ? "linked-to-tasks:\n" + linked.map(n => `  - ${linkFor(n)}`).join("\n") : "linked-to-tasks: []",
        "meeting-attendees: []",
        "apologies: []",
        "---",
        "```dataviewjs",
        'await dv.view("90. Templater/Views/meetingHeader")',
        "```",
        "",
        "## Notes",
        "",
        "",
    ].join("\n");

    const file = await app.vault.create(path, content);
    const leaf = app.workspace.getLeaf("tab");
    await leaf.openFile(file);
    // Put the cursor under "## Notes"
    const editor = app.workspace.activeEditor?.editor;
    if (editor) {
        const line = content.split("\n").findIndex(l => l === "## Notes") + 1;
        editor.setCursor({ line, ch: 0 });
    }
    return "";
}

module.exports = addNewMeeting;
