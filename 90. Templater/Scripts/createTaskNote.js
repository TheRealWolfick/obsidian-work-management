//import moment from '.dev/types/moment';

/**
 * Create a note for the current task in its "notes" folder and open it:
 *   2. Ongoing Tasks/<Active|Closed>/<Task>/notes/<Title>.md
 *
 * Use it for your own working notes about the task (the "reference" folder is
 * for supporting documents). Run it from the dashboard or any note inside
 * the task. The notes folder is created the first time.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function createTaskNote(tp) {
    const TASKS_ROOT = "2. Ongoing Tasks";
    const NOTES_FOLDER = "notes";
    const { Notice } = tp.obsidian;
    const app = tp.app;

    const active = app.workspace.getActiveFile();
    const parts = active?.path.split("/") || [];
    if (!active || !active.path.startsWith(TASKS_ROOT + "/") || parts.length < 4) {
        new Notice("Open a task's dashboard (or a note inside the task) first");
        return "";
    }
    const root = parts.slice(0, 3).join("/");
    const task = parts[2];

    const typed = await tp.system.prompt(`New note for ${task}: title`);
    if (typed === null) return "";
    const title = (typed || "").replace(/[\\/:*?"<>|#^\[\]]/g, "").replace(/\s+/g, " ").trim()
        || `Note ${tp.date.now("YYYY-MM-DD HHmm")}`;

    const folder = `${root}/${NOTES_FOLDER}`;
    if (!app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);

    let path = `${folder}/${title}.md`;
    if (app.vault.getAbstractFileByPath(path)) {
        new Notice(`"${title}" already exists, opening it`);
        await app.workspace.getLeaf("tab").openFile(app.vault.getFileByPath(path));
        return "";
    }

    const dashboard = app.vault.getFileByPath(`${root}/${task}.md`) || app.vault.getFileByPath(`${root}/Dashboard.md`);
    const dashLink = dashboard ? dashboard.path.replace(/\.md$/, "") : `${root}/${task}`;
    const content = [
        "---",
        `title: ${JSON.stringify(title)}`,
        "type: note",
        `created-date: ${tp.date.now("YYYY-MM-DD HH-mm")}`,
        `linked-to: "[[${dashLink}|${task}]]"`,
        "tags: []",
        "---",
        `# ${title}`,
        "",
        "",
    ].join("\n");

    // Written in one go so Templater's on-create file templates leave it alone
    const file = await app.vault.create(path, content);
    await app.workspace.getLeaf("tab").openFile(file);
    const editor = app.workspace.activeEditor?.editor;
    if (editor) editor.setCursor({ line: content.split("\n").length - 1, ch: 0 });
    return "";
}

module.exports = createTaskNote;
