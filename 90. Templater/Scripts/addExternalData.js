/**
 * Add related files or folders from outside the task (99. Reference,
 * 81. External Data) to a task page's "Related data" section.
 *
 * Pick files and folders one after another (type to search), then Done.
 * They're stored on the task page as the property external-data, so each
 * file also shows the task in its backlinks. Remove them with the ✕ next to
 * each entry on the task page.
 *
 * Run from the task page, or any note inside the task.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function addExternalData(tp) {
    const SOURCES = ["10. Processes", "99. Reference", "81. External Data"];
    const TASKS_ROOT = "2. Ongoing Tasks";
    const FIELD = "external-data";
    const DONE = "__done__";
    const { Notice, TFolder, TFile } = tp.obsidian;
    const app = tp.app;

    const active = app.workspace.getActiveFile();
    const parts = active?.path.split("/") || [];
    if (!active || parts[0] !== TASKS_ROOT || parts.length < 4) {
        new Notice("Open a task page first");
        return "";
    }
    const root = parts.slice(0, 3).join("/");
    const dash = app.vault.getFileByPath(`${root}/${parts[2]}.md`) || app.vault.getFileByPath(`${root}/Dashboard.md`);
    if (!dash) {
        new Notice(`Couldn't find the task page for ${parts[2]}`);
        return "";
    }

    // Everything under the source folders
    const entries = [];
    for (const src of SOURCES) {
        const top = app.vault.getFolderByPath(src);
        if (!top) continue;
        const walk = f => {
            for (const c of f.children) {
                if (c instanceof TFolder) { entries.push({ path: c.path, folder: true }); walk(c); }
                else if (c instanceof TFile) entries.push({ path: c.path, folder: false });
            }
        };
        walk(top);
    }
    if (!entries.length) {
        new Notice(`Nothing found in ${SOURCES.join(" or ")}`);
        return "";
    }
    entries.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

    const existing = new Set((app.metadataCache.getFileCache(dash)?.frontmatter?.[FIELD] || [])
        .map(v => String(v).replace(/^\[\[|\]\]$/g, "").split("|")[0].replace(/\/$/, "")));
    const added = [];
    while (true) {
        const left = entries.filter(e => !existing.has(e.path) && !added.some(a => a.path === e.path));
        const labels = left.map(e => (e.folder ? `📁 ${e.path}/ (whole folder)` : e.path));
        const pick = await tp.system.suggester(
            [added.length ? `✓ Done (${added.length} added)` : "✓ Done", ...labels],
            [DONE, ...left], false, "Add related data: type to search files and folders");
        if (!pick || pick === DONE) break;
        added.push(pick);
    }
    if (!added.length) return "";

    await app.fileManager.processFrontMatter(dash, fm => {
        const list = Array.isArray(fm[FIELD]) ? fm[FIELD] : fm[FIELD] ? [fm[FIELD]] : [];
        for (const e of added) {
            if (e.folder) list.push(`${e.path}/`);
            else {
                const f = app.vault.getFileByPath(e.path);
                list.push(`[[${e.path}|${f ? f.basename : e.path.split("/").pop()}]]`);
            }
        }
        fm[FIELD] = list;
    });
    new Notice(`Added ${added.length} related item${added.length === 1 ? "" : "s"} to ${parts[2]}`);
    return "";
}

module.exports = addExternalData;
