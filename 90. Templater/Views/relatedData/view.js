/*
 * Related data on a task page: files and folders from outside the task
 * (99. Reference, 81. External Data), stored in the property external-data.
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/relatedData")
 *   ```
 *
 * - Filter box and sort (name, type, folder, date added) for the files.
 * - Folders show as fold-out file lists (each with its own filter).
 * - Redraws itself as soon as the property changes, e.g. after
 *   "Add external data" (Function Calls/addExternalData) or a ✕.
 * - ✕ (click twice) removes the link only, never the file.
 */

const FIELD = "external-data";
const notePath = dv.current().file.path;
const notice = msg => (window.Notice ? new window.Notice(msg) : console.log(msg));
const KINDS = {
    pdf: ["pdf"], image: ["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "heic", "tif", "tiff"],
    sheet: ["xlsx", "xls", "xlsm", "csv", "ods"], doc: ["docx", "doc", "rtf", "odt", "txt", "pptx", "ppt"],
    mail: ["msg", "eml"], cad: ["dwg", "dxf", "rvt", "ifc"], note: ["md", "canvas", "base"],
};
const KIND_ORDER = ["pdf", "doc", "sheet", "image", "mail", "cad", "note", "other"];
const kindOf = ext => Object.keys(KINDS).find(k => KINDS[k].includes(ext)) || "other";
const SORTS = [["added", "Date added"], ["name", "Name"], ["type", "Type"], ["folder", "Folder"]];

const memory = (window.__nbRelatedState ||= new Map()).get(notePath) || { filter: "", sort: "added" };
window.__nbRelatedState.set(notePath, memory);
new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
const root = dv.container;
root.addClass("nb-rd-section");

function run(template) {
    const cmd = Object.values(app.commands.commands).find(c => c.id.startsWith("templater-obsidian:") && c.id.endsWith(`/${template}`));
    if (cmd) app.commands.executeCommandById(cmd.id);
    else notice(`Register Function Calls/${template.replace(/\.md$/, "")} under Settings → Templater → Template hotkeys`);
}
const keyOf = v => String(v).replace(/^\[\[|\]\]$/g, "").split("|")[0].replace(/\/$/, "");
const aliasOf = v => { const p = String(v).replace(/^\[\[|\]\]$/g, "").split("|"); return p.length > 1 ? p.slice(1).join("|").trim() : ""; };

/** Read the property straight from Obsidian's cache, so it's always current */
function readEntries() {
    const file = app.vault.getFileByPath(notePath);
    const raw = app.metadataCache.getFileCache(file)?.frontmatter?.[FIELD];
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list.map((v, i) => {
        const clean = keyOf(v);
        if (app.vault.getFolderByPath(clean)) return { key: clean, path: clean, folder: true, order: i };
        const f = app.vault.getFileByPath(clean) || app.metadataCache.getFirstLinkpathDest(clean, notePath);
        const ext = (f?.extension || clean.split(".").pop() || "").toLowerCase();
        const alias = aliasOf(v);
        const base = f ? f.basename : clean.split("/").pop();
        return { key: clean, path: f?.path || clean, folder: false, file: f, ext, kind: f ? kindOf(ext) : "other", order: i,
            base, alias: alias && alias !== base ? alias : "" };
    });
}

async function removeEntry(key) {
    const file = app.vault.getFileByPath(notePath);
    await app.fileManager.processFrontMatter(file, fm => {
        const list = Array.isArray(fm[FIELD]) ? fm[FIELD] : fm[FIELD] ? [fm[FIELD]] : [];
        fm[FIELD] = list.filter(v => keyOf(v) !== key);
    });
    notice("Removed from Related data (the file is untouched)");
}
async function setAlias(e, alias) {
    const file = app.vault.getFileByPath(notePath);
    await app.fileManager.processFrontMatter(file, fm => {
        const list = Array.isArray(fm[FIELD]) ? fm[FIELD] : fm[FIELD] ? [fm[FIELD]] : [];
        fm[FIELD] = list.map(v => keyOf(v) === e.key ? `[[${e.path}|${(alias || e.base).replace(/[|\]\[]/g, " ").trim()}]]` : v);
    });
}
function renameButton(container, e, nameEl) {
    const b = container.createEl("button", { cls: "nb-b is-quiet is-small nb-rd-rename", text: "✎", attr: { title: "Give it a display name (blank = file name)" } });
    b.addEventListener("click", ev => {
        ev.preventDefault();
        const input = createEl("input", { cls: "nb-fl-filter nb-rd-alias", attr: { type: "text", placeholder: e.base } });
        input.value = e.alias || "";
        nameEl.replaceWith(input);
        input.focus();
        input.select();
        let done = false;
        const finish = async save => {
            if (done) return;
            done = true;
            if (save && input.value.trim() !== (e.alias || "")) await setAlias(e, input.value.trim());
            else input.replaceWith(nameEl);
        };
        input.addEventListener("keydown", k => {
            if (k.key === "Enter") { k.preventDefault(); finish(true); }
            if (k.key === "Escape") { k.preventDefault(); finish(false); }
        });
        input.addEventListener("blur", () => finish(true));
    });
}
function removeButton(container, key) {
    const b = container.createEl("button", { cls: "nb-b is-quiet is-small nb-rd-remove", text: "✕", attr: { title: "Remove from this task (the file stays)" } });
    let armed = null;
    b.addEventListener("click", async e => {
        e.preventDefault();
        if (!armed) {
            b.setText("Remove?");
            b.addClass("is-armed");
            armed = setTimeout(() => { armed = null; b.setText("✕"); b.removeClass("is-armed"); }, 4000);
            return;
        }
        clearTimeout(armed);
        await removeEntry(key);
    });
}

let lastSignature = null;
async function draw() {
    const entries = readEntries();
    lastSignature = JSON.stringify(entries.map(e => `${e.key}|${e.alias || ""}`));
    root.empty();

    const files = entries.filter(e => !e.folder);
    const folders = entries.filter(e => e.folder);

    const head = root.createDiv({ cls: "nb-sec-head" });
    head.createDiv({ cls: "nb-sec-title", text: "Related data" });
    const tools = head.createDiv({ cls: "nb-sec-tools" });
    let filter, sort;
    if (entries.length > 1) {
        filter = tools.createEl("input", { cls: "nb-fl-filter", attr: { type: "search", placeholder: "Filter…" } });
        filter.value = memory.filter;
        sort = tools.createEl("select", { cls: "nb-rd-sort" });
        for (const [v, l] of SORTS) sort.createEl("option", { value: v, text: `Sort: ${l}` });
        sort.value = memory.sort;
    }
    tools.createEl("button", { cls: "nb-b is-small", text: "Add external data" }).addEventListener("click", () => run("addExternalData.md"));

    const list = root.createDiv({ cls: "nb-rd-files" });
    const folderBlocks = [];

    const drawFiles = () => {
        list.empty();
        const q = memory.filter.trim().toLowerCase();
        const shown = files.filter(e => !q || e.path.toLowerCase().includes(q) || e.alias.toLowerCase().includes(q));
        const name = e => (e.alias || e.base).toLowerCase();
        const folderOf = e => e.path.split("/").slice(0, -1).join("/").toLowerCase();
        const by = {
            added: (a, b) => a.order - b.order,
            name: (a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }),
            type: (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.ext.localeCompare(b.ext) || name(a).localeCompare(name(b)),
            folder: (a, b) => folderOf(a).localeCompare(folderOf(b)) || name(a).localeCompare(name(b)),
        }[memory.sort] || ((a, b) => a.order - b.order);
        if (files.length && !shown.length) list.createDiv({ cls: "nb-muted nb-small", text: `No files match "${memory.filter}"` });
        for (const e of shown.sort(by)) {
            const row = list.createDiv({ cls: "nb-rd-row nb-fl-file", attr: { "data-kind": e.kind } });
            const a = row.createEl("a", { cls: "internal-link", attr: { href: e.path, "data-href": e.path, title: e.path } });
            a.createSpan({ cls: "nb-fl-name", text: e.alias || e.base });
            if (e.ext) a.createSpan({ cls: "nb-fl-ext", text: e.ext });
            a.addEventListener("click", ev => { ev.preventDefault(); app.workspace.openLinkText(e.path, notePath, ev.ctrlKey || ev.metaKey); });
            const where = e.file ? e.path.split("/").slice(0, -1).join(" › ") : "missing";
            row.createSpan({ cls: "nb-rd-path", text: e.alias ? `${e.base} · ${where}` : where });
            renameButton(row, e, a);
            removeButton(row, e.key);
        }
        // Folders: hide those whose name/path doesn't match the filter
        for (const fb of folderBlocks) {
            const hide = q && !fb.path.toLowerCase().includes(q);
            fb.els.forEach(el => el.toggleClass("nb-hidden", !!hide));
        }
    };

    for (const e of folders) {
        const head = root.createDiv({ cls: "nb-rd-folder-head" });
        head.createSpan({ cls: "nb-strong", text: `📁 ${e.path.split("/").pop()}` });
        head.createSpan({ cls: "nb-rd-path", text: e.path.split("/").slice(0, -1).join(" › ") });
        removeButton(head, e.key);
        const before = root.children.length;
        await dv.view("90. Templater/Views/fileList", { folder: e.path, cols: 2, depth: "all", embedded: true });
        folderBlocks.push({ path: e.path, els: [head, ...Array.from(root.children).slice(before)] });
    }

    drawFiles();
    filter?.addEventListener("input", () => { memory.filter = filter.value; drawFiles(); });
    sort?.addEventListener("change", () => { memory.sort = sort.value; drawFiles(); });
}

await draw();

// Redraw when the property changes (Add external data, ✕, or editing properties)
const ref = app.metadataCache.on("changed", file => {
    if (!root.isConnected) { app.metadataCache.offref(ref); return; }
    if (file.path !== notePath) return;
    const sig = JSON.stringify(readEntries().map(e => `${e.key}|${e.alias || ""}`));
    if (sig !== lastSignature) draw();
});
if (dv.component?.registerEvent) dv.component.registerEvent(ref);
