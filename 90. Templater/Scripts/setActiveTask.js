//import moment from '.dev/types/moment';

/**
 * In a daily note: choose the task that "Send to task" sends to, and store it
 * in the note's frontmatter as active-task. Run it again to change it.
 *
 * Can also be called from other scripts:
 *   await tp.user.setActiveTask(tp, file)  -> returns { name, root } or null
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {import('obsidian').TFile} [targetFile] defaults to the open note
 */
async function setActiveTask(tp, targetFile) {
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const DAILY_ROOT = "1. Daily Notes";
    const FIELD = "active-task";

    const { Notice, TFolder } = tp.obsidian;
    const app = tp.app;

    const file = targetFile || app.workspace.getActiveFile();
    if (!file || !file.path.startsWith(DAILY_ROOT + "/")) {
        new Notice("Open a daily note first");
        return null;
    }

    const folder = app.vault.getFolderByPath(ACTIVE_ROOT);
    const tasks = (folder?.children || [])
        .filter(c => c instanceof TFolder)
        .map(c => c.name)
        .sort((a, b) => a.localeCompare(b));
    if (!tasks.length) {
        new Notice("There are no active tasks");
        return null;
    }

    // Show the current one first
    const fmValue = app.metadataCache.getFileCache(file)?.frontmatter?.[FIELD];
    const currentName = fmValue ? String(fmValue).replace(/^"?\[\[|\]\]"?$/g, "").split("|").pop().split("/").pop() : null;
    const ordered = currentName && tasks.includes(currentName) ? [currentName, ...tasks.filter(t => t !== currentName)] : tasks;
    const labels = ordered.map(t => (t === currentName ? `${t}  (current)` : t));

    const name = await tp.system.suggester(labels, ordered, false, "Set active task for this daily note");
    if (!name) return null;

    const dashboard = app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/${name}.md`)
        || app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/Dashboard.md`);
    const target = dashboard ? dashboard.path.replace(/\.md$/, "") : `${ACTIVE_ROOT}/${name}/${name}`;

    await app.fileManager.processFrontMatter(file, fm => {
        fm[FIELD] = `[[${target}|${name}]]`;
    });
    new Notice(`Active task: ${name}`);
    return { name, root: `${ACTIVE_ROOT}/${name}` };
}

module.exports = setActiveTask;
