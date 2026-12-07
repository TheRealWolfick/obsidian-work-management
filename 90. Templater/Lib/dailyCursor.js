/*
 * When a daily note opens in a tab, put the cursor on the next empty Capture
 * item ("- "), adding one at the end of Capture if there isn't one.
 *
 * This listens to Obsidian itself (not the note's header block, which doesn't
 * draw while the cursor sits inside it), so it works with the header on the
 * first line. It acts only when a tab opens a daily note it wasn't already
 * showing: switching back to the tab or typing never moves the cursor.
 *
 * Installed once per session by the startup script and the main views:
 *   new Function("app", await app.vault.adapter.read("90. Templater/Lib/dailyCursor.js"))(app);
 */
if (window.__nbDailyCursor) return;

const DAILY_ROOT = "1. Daily Notes/";
const CAPTURE = /^##\s+Capture\s*$/;
const shown = new WeakMap();   // tab → note it showed last

function place(view) {
    const editor = view.editor;
    if (!editor || view.getMode?.() !== "source") return;
    const lines = editor.getValue().split("\n");
    const cap = lines.findIndex(l => CAPTURE.test(l));
    if (cap === -1) return;
    let end = lines.findIndex((l, i) => i > cap && /^#{1,6}\s/.test(l));
    if (end === -1) end = lines.length;
    let line = -1;
    for (let i = cap + 1; i < end; i++) if (/^[-*+]\s*$/.test(lines[i])) { line = i; break; }
    if (line === -1) {
        let at = end;
        while (at > cap + 1 && !lines[at - 1].trim()) at--;
        editor.replaceRange("- \n", { line: at, ch: 0 });
        line = at;
    } else if (lines[line] !== "- ") {
        editor.replaceRange("- ", { line, ch: 0 }, { line, ch: lines[line].length });
    }
    const pos = { line, ch: 2 };
    editor.setCursor(pos);
    editor.scrollIntoView({ from: pos, to: pos }, true);
    editor.focus();
}

function check() {
    const leaf = app.workspace.getMostRecentLeaf?.() || app.workspace.activeLeaf;
    const view = leaf?.view;
    const path = view?.file?.path;
    if (!path || view.getViewType?.() !== "markdown") return;
    const before = shown.get(leaf);
    shown.set(leaf, path);
    if (before === path || !path.startsWith(DAILY_ROOT)) return;
    // let Obsidian finish opening (it restores its own cursor/scroll first)
    setTimeout(() => { if (view.file?.path === path) place(view); }, 200);
}

const ref = app.workspace.on("file-open", check);
window.__nbDailyCursor = { stop() { app.workspace.offref(ref); delete window.__nbDailyCursor; } };
app.workspace.onLayoutReady(check);
