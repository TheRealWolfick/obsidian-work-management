/*
 * File list: the files in a folder, grouped by subfolder.
 *
 *   ```dataviewjs
 *   await dv.view("90. Templater/Views/fileList", { folder: "./reference", cols: 3, depth: "all" })
 *   ```
 *
 * folder  A vault path, or "./…" for a folder relative to this note
 *         ("./" on a task page is the task folder, so the list keeps working
 *         when the task is closed or reopened).
 * cols    Columns for the files inside each folder (1–6).
 * depth   How many folder levels to include: 1 = only files directly in the
 *         folder, 2 = one level of subfolders too, … "all" = everything.
 * open    Optional: "all" opens every folder, "none" closes them all.
 *         By default folders start open when there are 6 or fewer.
 *
 * Each subfolder is a fold-out section with its file count; nested folders sit
 * inside their parent. The filter box finds files by name across all folders.
 * File names are coloured by type (PDF, picture, spreadsheet, document, email,
 * drawing, note). Add / edit / remove lists with the buttons on the task page;
 * "Remove" on a list removes that list from the note (the files stay).
 */

new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
const opts = input || {};
const here = dv.current().file.folder;
const notePath = dv.current().file.path;
const rawFolder = String(opts.folder ?? "./").trim();
let folder = rawFolder;
if (folder === "." || folder.startsWith("./")) folder = [here, folder.replace(/^\.\/?/, "")].filter(Boolean).join("/");
folder = folder.replace(/\/+$/, "");
const cols = Math.max(1, Math.min(6, parseInt(opts.cols, 10) || 2));
const depth = opts.depth === undefined || opts.depth === null || String(opts.depth).toLowerCase() === "all" ? null : Math.max(1, parseInt(opts.depth, 10) || 1);
const AUTO_OPEN = 6;

const KINDS = {
    pdf: ["pdf"],
    image: ["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "heic", "tif", "tiff"],
    sheet: ["xlsx", "xls", "xlsm", "csv", "ods"],
    doc: ["docx", "doc", "rtf", "odt", "txt", "pptx", "ppt"],
    mail: ["msg", "eml"],
    cad: ["dwg", "dxf", "rvt", "ifc"],
    note: ["md", "canvas", "base"],
};
const kindOf = ext => Object.keys(KINDS).find(k => KINDS[k].includes(ext)) || "other";

const state = window.__nbFileListState || (window.__nbFileListState = new Map());
const stateKey = `${notePath}|${rawFolder}`;
const memory = state.get(stateKey) || { open: new Set(), closed: new Set(), filter: "" };
state.set(stateKey, memory);

if (!app.vault.getFolderByPath(folder)) {
    dv.paragraph(`Folder not found: ${folder}`);
    return;
}

const files = app.vault.getFiles()
    .filter(f => {
        if (!f.path.startsWith(folder + "/")) return false;
        const levels = (f.path.slice(folder.length + 1).match(/\//g) || []).length;
        return depth === null || levels < depth;
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

// ---- Tree ------------------------------------------------------------------------
function makeNode(path, name) { return { path, name, files: [], children: new Map(), total: 0 }; }
const tree = makeNode("", folder.split("/").pop());
for (const f of files) {
    const rel = f.path.slice(folder.length + 1);
    const dirs = rel.split("/").slice(0, -1);
    let node = tree;
    node.total++;
    let path = "";
    for (const d of dirs) {
        path = path ? `${path}/${d}` : d;
        if (!node.children.has(d)) node.children.set(d, makeNode(path, d));
        node = node.children.get(d);
        node.total++;
    }
    node.files.push(f);
}
const folderCount = (function count(n) { let c = 0; for (const ch of n.children.values()) c += 1 + count(ch); return c; })(tree);
const defaultOpen = folderCount <= AUTO_OPEN || opts.open === "all";

// ---- Toolbar ---------------------------------------------------------------------
const box = dv.container.createDiv({ cls: "nb-fl" });
const bar = box.createDiv({ cls: "nb-fl-bar" });
bar.createSpan({ cls: "nb-muted", text: files.length
    ? `${files.length} file${files.length === 1 ? "" : "s"}${folderCount ? ` · ${folderCount} folder${folderCount === 1 ? "" : "s"}` : ""}`
    : `No files in ${rawFolder} yet` });
const filter = bar.createEl("input", { cls: "nb-fl-filter", attr: { type: "search", placeholder: "Filter files…" } });
filter.value = memory.filter;
let expandBtn, collapseBtn;
if (folderCount) {
    expandBtn = bar.createEl("button", { cls: "nb-b is-quiet is-small", text: "Expand all" });
    collapseBtn = bar.createEl("button", { cls: "nb-b is-quiet is-small", text: "Collapse all" });
}
const remove = opts.embedded ? null : bar.createEl("button", { cls: "nb-b is-quiet is-small", text: "Remove" });
const body = box.createDiv({ cls: "nb-fl-body" });
if (!opts.embedded) (new Function("dv", await app.vault.adapter.read("90. Templater/Lib/dock.js"))(dv))(bar, 6);

// ---- Drawing ---------------------------------------------------------------------
function fileGrid(container, list) {
    const grid = container.createDiv({ cls: "nb-fl-grid" });
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    for (const f of list) {
        const ext = f.extension.toLowerCase();
        const cell = grid.createDiv({ cls: "nb-fl-file", attr: { "data-kind": kindOf(ext) } });
        const a = cell.createEl("a", {
            cls: "internal-link",
            attr: { href: f.path, "data-href": f.path, title: f.path, "data-type": ext },
        });
        a.createSpan({ cls: "nb-fl-name", text: f.basename });
        a.createSpan({ cls: "nb-fl-ext", text: ext });
        a.addEventListener("click", e => {
            e.preventDefault();
            app.workspace.openLinkText(f.path, notePath, e.ctrlKey || e.metaKey);
        });
    }
}

function matches(f, q) { return !q || f.path.slice(folder.length + 1).toLowerCase().includes(q); }
function countMatches(n, q) {
    let c = n.files.filter(f => matches(f, q)).length;
    for (const ch of n.children.values()) c += countMatches(ch, q);
    return c;
}

function drawNode(container, node, q) {
    const own = node.files.filter(f => matches(f, q));
    if (own.length) fileGrid(container, own);
    const kids = [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const ch of kids) {
        const n = countMatches(ch, q);
        if (q && !n) continue;
        const det = container.createEl("details", { cls: "nb-fl-folder" });
        det.open = q ? true : memory.open.has(ch.path) ? true : memory.closed.has(ch.path) ? false : defaultOpen;
        const sum = det.createEl("summary");
        sum.createSpan({ cls: "nb-fl-folder-name", text: ch.name });
        sum.createSpan({ cls: "nb-fl-count", text: q ? `${n} of ${ch.total}` : String(ch.total) });
        det.addEventListener("toggle", () => {
            if (q) return;
            if (det.open) { memory.open.add(ch.path); memory.closed.delete(ch.path); }
            else { memory.closed.add(ch.path); memory.open.delete(ch.path); }
        });
        const inner = det.createDiv({ cls: "nb-fl-inner" });
        drawNode(inner, ch, q);
    }
}

function draw() {
    body.empty();
    const q = memory.filter.trim().toLowerCase();
    if (q && !countMatches(tree, q)) { body.createDiv({ cls: "nb-muted", text: `No files match "${memory.filter}"` }); return; }
    drawNode(body, tree, q);
}
draw();

filter.addEventListener("input", () => { memory.filter = filter.value; draw(); });
expandBtn?.addEventListener("click", () => {
    (function walk(n) { for (const ch of n.children.values()) { memory.open.add(ch.path); memory.closed.delete(ch.path); walk(ch); } })(tree);
    draw();
});
collapseBtn?.addEventListener("click", () => {
    (function walk(n) { for (const ch of n.children.values()) { memory.closed.add(ch.path); memory.open.delete(ch.path); walk(ch); } })(tree);
    draw();
});

// ---- Remove this list from the note (the files are not touched) -----------------
let armed = null;
remove?.addEventListener("click", async () => {
    if (!armed) {
        remove.setText("Click again to remove this list");
        remove.addClass("is-armed");
        armed = setTimeout(() => { armed = null; remove.setText("Remove"); remove.removeClass("is-armed"); }, 4000);
        return;
    }
    clearTimeout(armed);
    const file = app.vault.getFileByPath(notePath);
    let done = false;
    await app.vault.process(file, data => {
        const lines = data.split("\n");
        for (let i = 0; i < lines.length; i++) {
            if (!/^```dataviewjs/.test(lines[i])) continue;
            let j = i + 1;
            while (j < lines.length && !/^```\s*$/.test(lines[j])) j++;
            const code = lines.slice(i + 1, j).join("\n");
            if (!code.includes("Views/fileList")) { i = j; continue; }
            const f = code.match(/folder:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
            if ((f ? JSON.parse(`"${f}"`) : "./") !== rawFolder) { i = j; continue; }
            // Also remove the list's own heading (### to ######) just above it
            let start = i;
            let k = i - 1;
            while (k >= 0 && !lines[k].trim()) k--;
            if (k >= 0 && /^#{3,6}\s/.test(lines[k]) && !/\[\[|\]\(/.test(lines[k])) start = k;
            let end = j + 1;
            while (end < lines.length && !lines[end].trim() && start > 0 && !lines[start - 1].trim()) end++;
            lines.splice(start, end - start);
            done = true;
            break;
        }
        return lines.join("\n");
    });
    const msg = done ? "File list removed (the files are untouched)" : "Couldn't find this list in the note. Use Edit file list instead.";
    window.Notice ? new window.Notice(msg) : console.log(msg);
});
