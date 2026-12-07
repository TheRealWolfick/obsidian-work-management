/**
 * In a meeting: add active tasks to linked-to-tasks (repeat until Done).
 * Linked tasks show this meeting's  note:: <task>: …  lines on their pages.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function linkMeetingTask(tp) {
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const DONE = "__done__";
    const { Notice, TFolder } = tp.obsidian;
    const app = tp.app;

    const file = app.workspace.getActiveFile();
    const fm = file ? app.metadataCache.getFileCache(file)?.frontmatter : null;
    if (!file || fm?.type !== "meeting") {
        new Notice("Open a meeting note first");
        return "";
    }
    const current = (Array.isArray(fm["linked-to-tasks"]) ? fm["linked-to-tasks"] : fm["linked-to-tasks"] ? [fm["linked-to-tasks"]] : []).map(String);
    const isLinked = name => current.some(l => l.toLowerCase().includes(`/${name.toLowerCase()}/`) || l.toLowerCase().includes(`|${name.toLowerCase()}]]`) || l.toLowerCase() === `[[${name.toLowerCase()}]]`);
    const tasks = (app.vault.getFolderByPath(ACTIVE_ROOT)?.children || []).filter(c => c instanceof TFolder).map(c => c.name).sort().filter(n => !isLinked(n));

    const added = [];
    while (true) {
        const left = tasks.filter(t => !added.includes(t));
        if (!left.length) break;
        const pick = await tp.system.suggester([added.length ? `✓ Done (${added.join(", ")})` : "✓ Done", ...left], [DONE, ...left], false, "Link a task to this meeting");
        if (!pick || pick === DONE) break;
        added.push(pick);
    }
    if (!added.length) return "";

    await app.fileManager.processFrontMatter(file, m => {
        const list = Array.isArray(m["linked-to-tasks"]) ? m["linked-to-tasks"] : m["linked-to-tasks"] ? [m["linked-to-tasks"]] : [];
        for (const name of added) {
            const dash = app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/${name}.md`) || app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/Dashboard.md`);
            list.push(`[[${(dash?.path || `${ACTIVE_ROOT}/${name}/${name}.md`).replace(/\.md$/, "")}|${name}]]`);
        }
        m["linked-to-tasks"] = list;
    });
    new Notice(`Linked ${added.join(", ")}`);
    return "";
}

module.exports = linkMeetingTask;
