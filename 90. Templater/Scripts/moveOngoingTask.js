//import moment from '.dev/types/moment';

/**
 * Shared helper used by closeActiveTask and reopenClosedTask.
 * Moves a task folder between "Active" and "Closed", then rewrites any
 * hard-coded paths (folder-file tables, dataview FROM "...", linked-to
 * frontmatter, path-style links, URL-encoded URIs) that still point at the
 * old location.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {"close" | "reopen"} direction
 */
async function moveOngoingTask(tp, direction) {
    // ---- Settings ---------------------------------------------------------
    const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
    const CLOSED_ROOT = "2. Ongoing Tasks/Closed";
    // false = only rewrite files inside the moved task (default)
    // true  = also rewrite any file elsewhere in the vault that uses the old path
    const UPDATE_WHOLE_VAULT = false;
    // File types that can contain path text
    const TEXT_EXTENSIONS = ["md", "canvas"];
    // -----------------------------------------------------------------------

    const { TFile, TFolder, Vault, Notice } = tp.obsidian;
    const app = tp.app;

    if (direction !== "close" && direction !== "reopen") {
        new Notice(`moveOngoingTask: unknown direction "${direction}"`);
        return null;
    }
    const closing = direction === "close";
    const fromRoot = closing ? ACTIVE_ROOT : CLOSED_ROOT;
    const toRoot = closing ? CLOSED_ROOT : ACTIVE_ROOT;
    const verb = closing ? "Close" : "Reopen";

    // ---- Pick the task ----------------------------------------------------
    function listTaskFolders(root) {
        const folder = app.vault.getFolderByPath(root);
        if (!folder) return [];
        return folder.children
            .filter(c => c instanceof TFolder)
            .map(c => c.name)
            .sort((a, b) => a.localeCompare(b));
    }

    let tasks = listTaskFolders(fromRoot);
    if (tasks.length === 0) {
        new Notice(`There are no ${closing ? "active" : "closed"} tasks to ${verb.toLowerCase()}`);
        return null;
    }

    // If run from inside a task (e.g. from its dashboard), list that task first
    let currentTask = null;
    const here = tp.file.folder(true) || "";
    if (here.startsWith(fromRoot + "/")) {
        const name = here.slice(fromRoot.length + 1).split("/")[0];
        if (tasks.includes(name)) currentTask = name;
    }
    if (currentTask) tasks = [currentTask, ...tasks.filter(t => t !== currentTask)];
    const labels = tasks.map(t => (t === currentTask ? `${t}  (current)` : t));

    const title = await tp.system.suggester(labels, tasks, false, `${verb} which task?`);
    if (!title) return null;

    const fromPath = `${fromRoot}/${title}`;
    const toPath = `${toRoot}/${title}`;

    if (app.vault.getAbstractFileByPath(toPath)) {
        new Notice(`"${toPath}" already exists. Rename or remove it first.`, 8000);
        return null;
    }

    if (!app.vault.getFolderByPath(fromPath)) {
        new Notice(`Could not find "${fromPath}"`, 8000);
        return null;
    }

    // ---- Find open tabs showing files from this task -----------------------
    // Uses the saved view state so it also catches tabs that haven't loaded
    // yet (background tabs) and tabs in pop-out windows.
    /** @type {{ leaf: any, state: any, path: string }[]} */
    const openTabs = [];
    app.workspace.iterateAllLeaves(leaf => {
        const state = leaf.getViewState();
        const path = state?.state?.file;
        if (typeof path === "string" && path.startsWith(fromPath + "/")) {
            openTabs.push({ leaf, state, path });
        }
    });

    const tabNote = openTabs.length > 0
        ? ` (closes ${openTabs.length} open tab${openTabs.length === 1 ? "" : "s"} and reopens ${openTabs.length === 1 ? "it" : "them"} afterwards)`
        : "";
    const confirmed = await tp.system.suggester(
        [`Yes, ${verb.toLowerCase()} "${title}"${tabNote}`, "Cancel"],
        [true, false],
        false,
        `${verb} "${title}"?`
    );
    if (!confirmed) return null;

    // Reopens the closed tabs; mapPath converts each old path to the path to open
    async function restoreTabs(mapPath) {
        for (const { state, path } of openTabs) {
            const newFilePath = mapPath(path);
            if (!app.vault.getFileByPath(newFilePath)) continue;
            try {
                await app.workspace.getLeaf("tab").setViewState({
                    ...state,
                    active: false,
                    state: { ...state.state, file: newFilePath },
                });
            } catch (error) {
                console.error(`moveOngoingTask: could not reopen ${newFilePath}`, error);
            }
        }
    }

    // ---- Save and close those tabs -----------------------------------------
    for (const { leaf } of openTabs) {
        try {
            // Write any unsaved edits to disk before closing
            if (leaf.view instanceof tp.obsidian.MarkdownView) await leaf.view.save();
        } catch (error) {
            console.error("moveOngoingTask: could not save before closing", error);
        }
        leaf.detach();
    }
    // Give Obsidian and other plugins a moment to let go of the files
    if (openTabs.length > 0) await new Promise(resolve => setTimeout(resolve, 300));

    // Check nothing reopened in the meantime
    let stillOpen = 0;
    app.workspace.iterateAllLeaves(leaf => {
        const path = leaf.getViewState()?.state?.file;
        if (typeof path === "string" && path.startsWith(fromPath + "/")) stillOpen++;
    });
    if (stillOpen > 0) {
        new Notice(`${stillOpen} tab${stillOpen === 1 ? " is" : "s are"} still showing files from "${title}". Close ${stillOpen === 1 ? "it" : "them"} and try again.`, 8000);
        await restoreTabs(p => p);
        return null;
    }

    // ---- Move the folder --------------------------------------------------
    try {
        if (!app.vault.getFolderByPath(toRoot)) await app.vault.createFolder(toRoot);
        const folder = app.vault.getFolderByPath(fromPath);
        if (!folder) throw new Error(`"${fromPath}" no longer exists`);
        // fileManager.renameFile also updates normal [[links]] across the vault
        // if "Automatically update internal links" is on in your settings
        await app.fileManager.renameFile(folder, toPath);
    } catch (error) {
        console.error("moveOngoingTask: move failed", error);
        new Notice(`Could not move "${title}": ${error.message}`, 8000);
        // Put the tabs back where they were
        await restoreTabs(p => p);
        return null;
    }

    // ---- Rewrite hard-coded paths -----------------------------------------
    // Matches the old path only when a path boundary follows it, so
    // ".../Active/Foo" doesn't match inside ".../Active/Foo Bar".
    const BOUNDARY = "(?=%2F|[/\"'`|\\]#)&?\\r\\n]|$)";
    const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const pairs = [
        [fromPath, toPath],                                         // plain text paths
        [encodeURI(fromPath), encodeURI(toPath)],                   // markdown links: 2.%20Ongoing%20Tasks/...
        [encodeURIComponent(fromPath), encodeURIComponent(toPath)], // obsidian:// URIs: ...%2FActive%2F...
    ];
    const seen = new Set();
    const rules = [];
    for (const [from, to] of pairs) {
        if (seen.has(from)) continue;
        seen.add(from);
        rules.push([new RegExp(escapeRegExp(from) + BOUNDARY, "g"), to]);
    }

    const isText = f => f instanceof TFile && TEXT_EXTENSIONS.includes(f.extension);
    let files = [];
    if (UPDATE_WHOLE_VAULT) {
        files = app.vault.getFiles().filter(isText);
    } else {
        const newFolder = app.vault.getFolderByPath(toPath);
        if (newFolder) Vault.recurseChildren(newFolder, f => { if (isText(f)) files.push(f); });
    }

    let changedCount = 0;
    for (const file of files) {
        let changed = false;
        try {
            await app.vault.process(file, data => {
                let out = data;
                for (const [re, to] of rules) out = out.replace(re, () => to);
                changed = out !== data;
                return out;
            });
        } catch (error) {
            console.error(`moveOngoingTask: could not update ${file.path}`, error);
        }
        if (changed) changedCount++;
    }

    // ---- Update the dashboard frontmatter ---------------------------------
    const dashboard = app.vault.getFileByPath(`${toPath}/${title}.md`);
    if (dashboard) {
        const today = tp.date.now("YYYY-MM-DD");
        try {
            await app.fileManager.processFrontMatter(dashboard, fm => {
                if (closing) {
                    fm["accepts-new-tasks"] = false;
                    fm.closed_on = today;
                } else {
                    fm["accepts-new-tasks"] = true;
                    fm.reopened_on = today;
                    delete fm.closed_on;
                }
            });
        } catch (error) {
            console.error("moveOngoingTask: could not update dashboard frontmatter", error);
        }
    }

    // ---- Reopen the tabs at the new location -------------------------------
    await restoreTabs(p => toPath + p.slice(fromPath.length));

    new Notice(
        `${closing ? "Closed" : "Reopened"} "${title}". Updated paths in ${changedCount} file${changedCount === 1 ? "" : "s"}.`,
        6000
    );
    return;
}

module.exports = moveOngoingTask;
