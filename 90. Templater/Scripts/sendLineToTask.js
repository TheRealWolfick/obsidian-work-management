//import moment from '.dev/types/moment';

/**
 * In a daily note: move items from "## Capture" into the daily note's active
 * task (frontmatter active-task, set with the "Set active task" button), into
 * that task's event for the same date as the daily note.
 *
 *   1. Daily Notes/2026-12-02.md   ->   2. Ongoing Tasks/Active/<task>/events/2026-12-02.md
 *
 * - If no active task is set (or it has since been closed), you're asked to
 *   pick one, and it becomes the active task.
 * - You choose what to send: the item(s) under the cursor/selection (when
 *   editing), all Capture items, or a single item.
 * - Task lines ("- [ ] ...") go under "## Tasks" in the event, with
 *   [created:: <daily note date>] added if missing; their indented lines stay
 *   under them. Anything else goes under "## Notes" as "note:: ...";
 *   indented points become "note:: \- ..." and numbered ones "note:: 1\. ...".
 * - A task's [details:: X] section ("### X") moves to "## Tasks Details".
 * - The event is created if it doesn't exist yet.
 * - Sent items are removed from Capture and, if LEAVE_LINK is true, listed
 *   under "## Sorted" with a link to the event.
 *
 * The moving itself is done by 90. Templater/Lib/dailyInbox.js, which the
 * Homepage inbox uses too.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function sendLineToTask(tp) {
    const LIB = "90. Templater/Lib/dailyInbox.js";
    const LEAVE_LINK = true;

    const { Notice, MarkdownView } = tp.obsidian;
    const app = tp.app;
    const inbox = new Function("app", "moment", await app.vault.adapter.read(LIB))(app, window.moment);

    const file = app.workspace.getActiveFile();
    if (!file || !file.path.startsWith(inbox.DAILY_ROOT + "/")) {
        new Notice("Run this from a daily note");
        return "";
    }
    const date = inbox.dailyDate(file);
    if (!date) {
        new Notice("This daily note's name doesn't start with a YYYY-MM-DD date");
        return "";
    }

    // Save first, so lines typed in the last couple of seconds are on disk
    const openView = app.workspace.getActiveViewOfType(MarkdownView);
    if (openView?.file === file) await openView.save();

    if (!inbox.captureItems((await app.vault.read(file)).split("\n")).length) {
        new Notice(`Nothing under "${inbox.CAPTURE_HEADING.replace(/^#+\s*/, "")}" to send`);
        return "";
    }

    // ---- Active task ----------------------------------------------------------
    let task = inbox.dailyActiveTask(file);
    if (task?.stale) new Notice(`The active task "${task.stale}" is no longer active. Choose another.`, 6000);
    if (!task || task.stale) task = await tp.user.setActiveTask(tp, file);
    if (!task) return "";

    // Read again: setting the active task may have changed the frontmatter
    const items = inbox.captureItems((await app.vault.read(file)).split("\n"));

    // ---- Choose what to send --------------------------------------------------
    const labels = [];
    const values = [];
    // Item(s) under the cursor, only when the note is open for editing
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (view && view.file === file && view.getMode() === "source") {
        const from = view.editor.getCursor("from").line;
        const to = view.editor.getCursor("to").line;
        // Collapse any selection so Templater doesn't replace it when the script ends
        view.editor.setCursor(view.editor.getCursor("from"));
        const atCursor = items.filter(it => it.end >= from && it.start <= to);
        if (atCursor.length) {
            labels.push(atCursor.length === 1 ? `This line: ${inbox.shortText(atCursor[0].text)}` : `Selected lines (${atCursor.length} items)`);
            values.push(atCursor);
        }
    }
    if (items.length > 1) {
        labels.push(`All ${items.length} Capture items`);
        values.push(items);
    }
    for (const it of items) {
        labels.push(inbox.shortText(it.text));
        values.push([it]);
    }

    const chosen = await tp.system.suggester(labels, values, false, `Send to ${task.name} (${date})`);
    if (!chosen || !chosen.length) return "";

    const { moved } = await inbox.moveToTask(file, chosen, task, { leaveLink: LEAVE_LINK });
    new Notice(moved ? `Moved ${moved} item${moved === 1 ? "" : "s"} to ${task.name} / ${date}` : "Nothing moved: the note changed. Try again.", 5000);
    return "";
}

module.exports = sendLineToTask;
