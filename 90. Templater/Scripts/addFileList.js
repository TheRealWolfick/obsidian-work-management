//import moment from '.dev/types/moment';

/**
 * Add a file list (files in a folder, in columns) to the open note.
 *
 * 1. Pick the folder. On a task, its own folders come first (reference,
 *    notes, attachments and their subfolders); "Other folder…" lists every
 *    folder in the vault.
 * 2. Pick the number of columns and how many folder levels to include.
 *
 * Where it goes
 * - On a task dashboard: at the end of "## Reference Materials" (the section
 *   is created above "## Related Meetings" if it's missing).
 * - In any other note being edited: on the line after the cursor.
 * - Otherwise: at the end of the note.
 *
 * Folders inside the note's own folder are saved as "./…", so lists on a
 * dashboard keep working when the task is closed or reopened.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function addFileList(tp) {
    const VIEW = "90. Templater/Views/fileList";
    const TASKS_ROOT = "2. Ongoing Tasks";
    const DASHBOARD_SECTION = "## Reference Materials";
    const SECTION_BEFORE = "## Related Meetings";
    const OTHER = "__other__";

    const { Notice, MarkdownView, TFolder } = tp.obsidian;
    const app = tp.app;

    const file = app.workspace.getActiveFile();
    if (!file || file.extension !== "md") {
        new Notice("Open a note first");
        return "";
    }
    const noteFolder = file.parent?.path === "/" ? "" : (file.parent?.path || "");
    const parts = file.path.split("/");
    const inTask = file.path.startsWith(TASKS_ROOT + "/") && parts.length >= 4;
    const taskRoot = inTask ? parts.slice(0, 3).join("/") : null;
    const isDashboard = inTask && parts.length === 4 && (file.basename === parts[2]
        || /^dashboard$/i.test(String(app.metadataCache.getFileCache(file)?.frontmatter?.type || "")));

    // Remember the cursor before any prompts (only used when editing a non-dashboard note)
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    const editing = !isDashboard && view?.file === file && view.getMode() === "source";
    const cursorLine = editing ? view.editor.getCursor("to").line : null;
    if (editing) view.editor.setCursor(view.editor.getCursor("to")); // collapse any selection

    // ---- Folder ---------------------------------------------------------------
    const relative = path => (path === noteFolder ? "./" : noteFolder && path.startsWith(noteFolder + "/") ? `./${path.slice(noteFolder.length + 1)}` : path);
    const subfolders = root => {
        const out = [];
        const walk = f => { for (const c of f.children) if (c instanceof TFolder) { out.push(c.path); walk(c); } };
        const start = app.vault.getFolderByPath(root);
        if (start) walk(start);
        return out.sort((a, b) => a.localeCompare(b));
    };

    let folder;
    if (taskRoot) {
        const own = [taskRoot, ...subfolders(taskRoot)];
        const labels = own.map(p => (p === taskRoot ? `${parts[2]} (whole task folder)` : p.slice(taskRoot.length + 1)));
        folder = await tp.system.suggester([...labels, "Other folder…"], [...own, OTHER], false, "List files from which folder?");
        if (!folder) return "";
    }
    if (!taskRoot || folder === OTHER) {
        const all = app.vault.getAllLoadedFiles().filter(f => f instanceof TFolder && f.path !== "/").map(f => f.path).sort((a, b) => a.localeCompare(b));
        folder = await tp.system.suggester(all, all, false, "List files from which folder?");
        if (!folder) return "";
    }

    // ---- Columns and depth ------------------------------------------------------
    const cols = await tp.system.suggester(["2 columns", "1 column", "3 columns", "4 columns"], [2, 1, 3, 4], false, "How many columns?");
    if (!cols) return "";
    const depth = await tp.system.suggester(
        ["All levels", "1 level (only files directly in the folder)", "2 levels", "3 levels", "4 levels", "5 levels"],
        ["all", 1, 2, 3, 4, 5], false, "How many folder levels deep?");
    if (!depth) return "";

    const label = folder.split("/").pop();
    const args = `{ folder: ${JSON.stringify(relative(folder))}, cols: ${cols}, depth: ${JSON.stringify(depth)} }`;
    const block = [`###### ${label}`, "```dataviewjs", `await dv.view("${VIEW}", ${args})`, "```"];

    // ---- Insert -----------------------------------------------------------------
    const endOfSection = (lines, heading) => {
        const start = lines.findIndex(l => l.trim() === heading);
        if (start === -1) return -1;
        let end = lines.findIndex((l, i) => i > start && /^#{1,2}\s/.test(l));
        if (end === -1) end = lines.length;
        while (end > start + 1 && !lines[end - 1].trim()) end--;
        return end;
    };

    if (isDashboard) {
        await app.vault.process(file, data => {
            const lines = data.split("\n");
            let at = endOfSection(lines, DASHBOARD_SECTION);
            if (at === -1) {
                let before = lines.findIndex(l => l.trim() === SECTION_BEFORE);
                if (before === -1) before = lines.length;
                lines.splice(before, 0, DASHBOARD_SECTION, "");
                at = before + 1;
            }
            const insert = [...block];
            if (at > 0 && lines[at - 1].trim() && !/^#{1,6}\s/.test(lines[at - 1])) insert.unshift("");
            if (at < lines.length && lines[at].trim()) insert.push("");
            lines.splice(at, 0, ...insert);
            return lines.join("\n");
        });
        new Notice(`Added a list of "${label}" under Reference Materials`);
    } else if (editing && cursorLine !== null) {
        const editor = view.editor;
        const line = Math.min(cursorLine, editor.lastLine());
        editor.replaceRange("\n" + block.join("\n") + "\n", { line, ch: editor.getLine(line).length });
    } else {
        await app.vault.process(file, data => data.replace(/\s*$/, "") + "\n\n" + block.join("\n") + "\n");
        new Notice(`Added a list of "${label}" at the end of the note`);
    }
    return "";
}

module.exports = addFileList;
