/*
 * Redraw a view when notes or folders under a path are created, deleted,
 * moved or renamed (e.g. an active task is created, closed or reopened).
 *
 *   new Function("app", "dv", "input", await app.vault.adapter.read("90. Templater/Lib/autoRefresh.js"))(app, dv, input)
 *       ("90. Templater/Views/homepage", ["2. Ongoing Tasks/"]);
 *
 * Changes are gathered for a moment first, so moving a whole task folder
 * redraws once. The listeners stop when the block leaves the page.
 */
return function autoRefresh(viewPath, prefixes, wait = 800) {
    const root = dv.container;
    let timer = null;
    const refs = [];
    const stop = () => { refs.forEach(r => app.vault.offref(r)); refs.length = 0; clearTimeout(timer); };
    const touched = (...paths) => paths.some(p => p && prefixes.some(pre => p.startsWith(pre)));
    const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
            if (!root.isConnected) { stop(); return; }
            stop();                      // the redraw registers fresh listeners
            root.empty();
            await dv.view(viewPath, input);
        }, wait);
    };
    for (const ev of ["create", "delete"]) refs.push(app.vault.on(ev, f => { if (touched(f.path)) schedule(); }));
    refs.push(app.vault.on("rename", (f, old) => { if (touched(f.path, old)) schedule(); }));
    if (dv.component?.register) dv.component.register(stop);
};
