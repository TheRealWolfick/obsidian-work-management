/*
 * Move a view's toolbar onto the line of the heading just above the block
 * (Reading view only), so it doesn't take a row of its own.
 *
 *   const dock = new Function("dv", await app.vault.adapter.read("90. Templater/Lib/dock.js"))(dv);
 *   dock(toolbarElement, 2);   // heading level above: 2 = "## …", 6 = "###### …"
 */
return function dock(el, level) {
    // Reading view only attaches sections near the screen, so a block further
    // down may not be on the page yet: keep checking (for up to 10 minutes)
    let tries = 0;
    const attempt = () => {
        if (!dv.container.isConnected) { if (tries++ < 2400) setTimeout(attempt, tries < 40 ? 50 : 250); return; }
        const section = dv.container.closest(".markdown-preview-sizer > div");
        const prev = section?.previousElementSibling;
        if (!prev || !prev.querySelector(`:scope > h${level}`)) return;   // not right under a heading, or Live preview
        prev.querySelectorAll(":scope > .nb-docked").forEach(x => { if (x !== el) x.remove(); });
        prev.classList.add("nb-has-dock");
        el.classList.add("nb-docked");
        prev.appendChild(el);
    };
    attempt();
};
