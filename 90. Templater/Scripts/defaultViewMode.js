/**
 * Open some notes in Reading view by default.
 *
 * Run once at startup (Templater → Startup templates →
 * "Function Calls/startupViewMode"). From then on, whenever a note opens in
 * a tab, it switches that tab to the note's default view:
 *
 *   Reading view   the homepage, and active task pages (type: Dashboard)
 *   Any note       add a property  view: reading   or  view: editing
 *
 * It only acts when a tab opens a different note, so pressing Ctrl+E
 * (toggle Reading view) to type on a task page works as usual and is not
 * undone until you open another note. Notes created in the last few seconds
 * are left alone, so templates can finish writing first.
 *
 *   await tp.user.defaultViewMode(tp)              start (safe to run twice)
 *   await tp.user.defaultViewMode(tp, { stop: true })
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {{ stop?: boolean }} [options]
 */
async function defaultViewMode(tp, options = {}) {
    const READING_TYPES = ["dashboard"];          // frontmatter "type", any case
    const READING_PATHS = ["0. Directory/Homepage.md"];
    const PROPERTY = "view";                       // view: reading | editing
    const NEW_FILE_GRACE_MS = 5000;

    const app = tp.app;
    const { MarkdownView } = tp.obsidian;
    const KEY = "__nbDefaultViewMode";

    if (options.stop) {
        window[KEY]?.stop();
        return "";
    }
    try { new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app); } catch (e) { console.error(e); }
    try { new Function("app", await app.vault.adapter.read("90. Templater/Lib/dailyCursor.js"))(app); } catch (e) { console.error(e); }
    if (window[KEY]) return "";

    const lastPath = new WeakMap();                // tab → note it last showed

    function wanted(file) {
        if (!file || file.extension !== "md") return null;
        if (Date.now() - file.stat.ctime < NEW_FILE_GRACE_MS) return null;
        const fm = app.metadataCache.getFileCache(file)?.frontmatter || {};
        const prop = String(fm[PROPERTY] ?? "").toLowerCase().trim();
        if (prop === "reading" || prop === "preview") return "preview";
        if (prop === "editing" || prop === "source" || prop === "live") return "source";
        if (READING_PATHS.includes(file.path)) return "preview";
        if (READING_TYPES.includes(String(fm.type ?? "").toLowerCase().trim())) return "preview";
        return null;
    }

    async function apply(leaf) {
        const view = leaf?.view;
        if (!(view instanceof MarkdownView) || !view.file) return;
        const path = view.file.path;
        if (lastPath.get(leaf) === path) return;    // same note: respect a manual toggle
        lastPath.set(leaf, path);
        const mode = wanted(view.file);
        if (!mode || view.getMode() === mode) return;
        const state = leaf.getViewState();
        state.state = { ...state.state, mode, source: false };
        await leaf.setViewState(state);
    }

    const ref = app.workspace.on("file-open", () => {
        // let the tab finish loading the note first
        setTimeout(() => {
            const leaf = app.workspace.getActiveViewOfType(MarkdownView)?.leaf;
            if (leaf) apply(leaf).catch(e => console.error("defaultViewMode", e));
        }, 30);
    });

    app.workspace.onLayoutReady(() => {
        app.workspace.iterateAllLeaves(leaf => { apply(leaf).catch(() => {}); });
    });

    window[KEY] = {
        stop() {
            app.workspace.offref(ref);
            delete window[KEY];
        },
    };
    return "";
}

module.exports = defaultViewMode;
