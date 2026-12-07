/*
 * Switch the tab showing this note to Reading view the first time the note
 * opens in it. Pressing Ctrl+E afterwards to edit is respected until another
 * note is opened in that tab. Used by the homepage and task page views, so
 * they open in Reading view even without the defaultViewMode startup script.
 *
 *   new Function("app", "dv", await app.vault.adapter.read("90. Templater/Lib/readingMode.js"))(app, dv);
 */
const seen = window.__nbReadingSeen || (window.__nbReadingSeen = new WeakMap());
if (!window.__nbReadingHook) {
    window.__nbReadingHook = app.workspace.on("file-open", file => {
        app.workspace.iterateAllLeaves(leaf => {
            if (seen.has(leaf) && leaf.view?.file?.path !== seen.get(leaf)) seen.delete(leaf);
        });
    });
}
app.workspace.iterateAllLeaves(leaf => {
    const view = leaf.view;
    if (!view || view.getViewType?.() !== "markdown" || !view.containerEl?.contains(dv.container)) return;
    const path = view.file?.path;
    if (!path || seen.get(leaf) === path) return;
    seen.set(leaf, path);
    if (view.getMode?.() === "source") {
        setTimeout(() => {
            const state = leaf.getViewState();
            state.state = { ...state.state, mode: "preview" };
            leaf.setViewState(state);
        }, 30);
    }
});
