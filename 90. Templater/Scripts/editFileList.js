//import moment from '.dev/types/moment';

/**
 * Change the columns and folder depth of a file list in the open note.
 * If the note has more than one, pick which. Works on lists made with
 * "Add file list" and on older ones made by insertFolderFileTable (those are
 * switched to the shorter one-line form as they're edited).
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function editFileList(tp) {
    const VIEW = "90. Templater/Views/fileList";
    const BLOCK_RE = /^```dataviewjs[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm;
    const { Notice, MarkdownView } = tp.obsidian;
    const app = tp.app;

    const file = app.workspace.getActiveFile();
    if (!file || file.extension !== "md") {
        new Notice("Open a note with a file list first");
        return "";
    }
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (view?.file === file && view.getMode() === "source") view.editor.setCursor(view.editor.getCursor("from"));
    if (view?.file === file) await view.save();
    const noteFolder = file.parent?.path === "/" ? "" : (file.parent?.path || "");

    /** Read folder/cols/depth from either form; null if the block isn't a file list */
    function parse(code) {
        if (code.includes(VIEW)) {
            const folder = code.match(/folder:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
            const cols = parseInt(code.match(/cols:\s*(\d+)/)?.[1] || "2", 10);
            const d = code.match(/depth:\s*("all"|'all'|\d+)/)?.[1];
            return { folder: folder ? JSON.parse(`"${folder}"`) : "./", cols, depth: !d || /all/.test(d) ? "all" : parseInt(d, 10) };
        }
        if (code.includes("dv-col-list")) {
            const m = code.match(/const folder="([^"]*)",cols=(\d+),maxDepth=(null|\d+)/);
            if (m) return { folder: m[1], cols: parseInt(m[2], 10), depth: m[3] === "null" ? "all" : parseInt(m[3], 10) };
        }
        return null;
    }

    const text = await app.vault.read(file);
    const lists = [];
    for (const m of text.matchAll(BLOCK_RE)) {
        const info = parse(m[1]);
        if (info) lists.push({ ...info, code: m[1], index: lists.length });
    }
    if (!lists.length) {
        new Notice("No file lists in this note");
        return "";
    }

    const describe = l => `${l.folder.replace(/^\.\/?$/, "this folder").split("/").pop() || l.folder} · ${l.cols} column${l.cols === 1 ? "" : "s"} · ${l.depth === "all" ? "all levels" : `${l.depth} level${l.depth === 1 ? "" : "s"}`}  (${l.folder})`;
    const list = lists.length === 1 ? lists[0] : await tp.system.suggester(lists.map(describe), lists, false, "Which file list?");
    if (!list) return "";

    const mark = (cond, s) => (cond ? `${s}  (current)` : s);
    const colOptions = [1, 2, 3, 4, 5, 6];
    const cols = await tp.system.suggester(colOptions.map(n => mark(n === list.cols, `${n} column${n === 1 ? "" : "s"}`)), colOptions, false, "How many columns?");
    if (!cols) return "";
    const depthOptions = ["all", 1, 2, 3, 4, 5];
    const depthLabels = depthOptions.map(d => mark(d === list.depth, d === "all" ? "All levels" : d === 1 ? "1 level (only files directly in the folder)" : `${d} levels`));
    const depth = await tp.system.suggester(depthLabels, depthOptions, false, "How many folder levels deep?");
    if (!depth) return "";

    // Keep it relative to the note where possible, so it survives task moves
    let folder = list.folder;
    if (!folder.startsWith("./") && noteFolder && (folder === noteFolder || folder.startsWith(noteFolder + "/"))) {
        folder = folder === noteFolder ? "./" : `./${folder.slice(noteFolder.length + 1)}`;
    }
    const newCode = `await dv.view("${VIEW}", { folder: ${JSON.stringify(folder)}, cols: ${cols}, depth: ${JSON.stringify(depth)} })`;

    let done = false;
    await app.vault.process(file, data => {
        let seen = -1;
        return data.replace(BLOCK_RE, (whole, code) => {
            if (!parse(code)) return whole;
            seen++;
            if (seen !== list.index || code !== list.code) return whole;
            done = true;
            return "```dataviewjs\n" + newCode + "\n```";
        });
    });
    new Notice(done ? "File list updated" : "Couldn't update: the note changed. Try again.");
    return "";
}

module.exports = editFileList;
