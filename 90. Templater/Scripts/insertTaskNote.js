/**
 * In a meeting: "Note for a task…". Pick one of the meeting's linked tasks
 * (or any active task, which is then linked) and start a new line
 *   note:: <task title>:
 * below the cursor, or at the end of "## Notes" if the cursor isn't in the
 * meeting's text. The cursor is left ready to type.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function insertTaskNote(tp) {
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const OTHER = "__other__";
    const { Notice, MarkdownView, TFolder } = tp.obsidian;
    const app = tp.app;

    const view = app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file || app.workspace.getActiveFile();
    const fm = file ? app.metadataCache.getFileCache(file)?.frontmatter : null;
    if (!file || fm?.type !== "meeting") {
        new Notice("Open a meeting note first");
        return "";
    }

    const titleOf = dest => app.metadataCache.getFileCache(dest)?.frontmatter?.title || dest.basename;
    const linked = (Array.isArray(fm["linked-to-tasks"]) ? fm["linked-to-tasks"] : fm["linked-to-tasks"] ? [fm["linked-to-tasks"]] : [])
        .map(l => app.metadataCache.getFirstLinkpathDest(String(l).replace(/^"?\[\[|\]\]"?$/g, "").split("|")[0], file.path))
        .filter(Boolean);

    let title = await tp.system.suggester([...linked.map(titleOf), "Another active task…"], [...linked.map(titleOf), OTHER], false, "Note for which task?");
    if (!title) return "";
    if (title === OTHER) {
        const tasks = (app.vault.getFolderByPath(ACTIVE_ROOT)?.children || []).filter(c => c instanceof TFolder).map(c => c.name).sort();
        const name = await tp.system.suggester(tasks, tasks, false, "Active task");
        if (!name) return "";
        const dash = app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/${name}.md`) || app.vault.getFileByPath(`${ACTIVE_ROOT}/${name}/Dashboard.md`);
        title = dash ? titleOf(dash) : name;
        await app.fileManager.processFrontMatter(file, m => {
            const list = Array.isArray(m["linked-to-tasks"]) ? m["linked-to-tasks"] : m["linked-to-tasks"] ? [m["linked-to-tasks"]] : [];
            list.push(`[[${(dash?.path || `${ACTIVE_ROOT}/${name}/${name}.md`).replace(/\.md$/, "")}|${name}]]`);
            m["linked-to-tasks"] = list;
        });
    }
    const text = `note:: ${title}: `;

    if (view && view.file === file && view.getMode() === "source") {
        const editor = view.editor;
        const lines = editor.getValue().split("\n");
        const notesAt = lines.findIndex(l => /^##\s+Notes\s*$/i.test(l));
        const cur = editor.getCursor().line;
        let at;
        if (notesAt !== -1 && cur > notesAt) {
            at = cur;
            if (lines[cur].trim() === "") { editor.replaceRange(text, { line: cur, ch: 0 }, { line: cur, ch: lines[cur].length }); editor.setCursor({ line: cur, ch: text.length }); return ""; }
        } else {
            at = lines.length - 1;
            while (at > notesAt && lines[at].trim() === "") at--;
        }
        editor.replaceRange(`\n${text}`, { line: at, ch: lines[at].length });
        editor.setCursor({ line: at + 1, ch: text.length });
        editor.focus();
    } else {
        await app.vault.process(file, data => data.replace(/\s*$/, "") + `\n${text}\n`);
        new Notice("Added at the end of the meeting. Switch to editing to type it.");
    }
    return "";
}

module.exports = insertTaskNote;
