/**
 * In a daily note: send Capture items to a meeting.
 *
 * - The meeting is the daily note's active-meeting (set with "Route to
 *   meeting → Change"); you're asked if none is set.
 * - Notes go under "## Notes" in the meeting. If the daily note has an active
 *   task they're written as  note:: <task>: <text>  so they also show on that
 *   task's page, and the task is added to the meeting's linked-to-tasks.
 *   Without an active task they stay plain bullets in the meeting only.
 *   Indented points become  note:: <task>: \- <text>.
 * - Meetings don't hold actions: task lines ("- [ ] …") go to the active
 *   task's event for the day (as Send to task does), tagged
 *   [meeting:: <the meeting's group>].
 * - Sent items leave Capture and are listed under "## Sorted".
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function sendLinesToMeeting(tp) {
    const LIB = "90. Templater/Lib/dailyInbox.js";
    const MEETINGS_ROOT = "3. Meetings";
    const TASK = /^[-*+] \[(.)\]\s*(.*)$/;
    const ORDERED = /^(\d+)([.)])\s+(.*)$/;
    const BULLET = /^[-*+]\s+(.*)$/;

    const { Notice, MarkdownView } = tp.obsidian;
    const app = tp.app;
    const inbox = new Function("app", "moment", await app.vault.adapter.read(LIB))(app, window.moment);

    const file = app.workspace.getActiveFile();
    if (!file || !file.path.startsWith(inbox.DAILY_ROOT + "/")) {
        new Notice("Run this from a daily note");
        return "";
    }
    const openView = app.workspace.getActiveViewOfType(MarkdownView);
    if (openView?.file === file) await openView.save();

    let items = inbox.captureItems((await app.vault.read(file)).split("\n"));
    if (!items.length) {
        new Notice("Nothing under Capture to send");
        return "";
    }

    // ---- Meeting ----------------------------------------------------------------
    const fm = () => app.metadataCache.getFileCache(file)?.frontmatter || {};
    const resolve = raw => {
        if (!raw) return null;
        const p = String(raw).replace(/^"?\[\[|\]\]"?$/g, "").split("|")[0];
        return app.metadataCache.getFirstLinkpathDest(p, file.path);
    };
    let meeting = resolve(fm()["active-meeting"]);
    if (!meeting) meeting = await tp.user.setActiveMeeting(tp, file);
    if (!meeting) return "";
    const group = meeting.path.startsWith(MEETINGS_ROOT + "/") ? meeting.path.split("/")[1] : "";

    // ---- Task (optional for notes, needed for actions) ---------------------------------
    let task = inbox.dailyActiveTask(file);
    if (task?.stale) task = null;

    items = inbox.captureItems((await app.vault.read(file)).split("\n"));

    // ---- Choose items -----------------------------------------------------------------
    const labels = [];
    const values = [];
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (view && view.file === file && view.getMode() === "source") {
        const from = view.editor.getCursor("from").line;
        const to = view.editor.getCursor("to").line;
        view.editor.setCursor(view.editor.getCursor("from"));
        const at = items.filter(it => it.end >= from && it.start <= to);
        if (at.length) {
            labels.push(at.length === 1 ? `This line: ${inbox.shortText(at[0].text)}` : `Selected lines (${at.length} items)`);
            values.push(at);
        }
    }
    if (items.length > 1) { labels.push(`All ${items.length} Capture items`); values.push(items); }
    for (const it of items) { labels.push(inbox.shortText(it.text)); values.push([it]); }

    const chosen = await tp.system.suggester(labels, values, false, `Send to meeting ${meeting.basename}`);
    if (!chosen?.length) return "";

    const taskItems = chosen.filter(it => TASK.test(it.text.trim()));
    const noteItems = chosen.filter(it => !TASK.test(it.text.trim()));

    if (taskItems.length && !task) {
        task = await tp.user.setActiveTask(tp, file);
        if (!task) { new Notice("Actions need a task: nothing sent"); return ""; }
    }

    // Name used in note:: lines: the dashboard's title, else the folder name
    let taskTitle = null;
    if (task) {
        const dash = app.vault.getFileByPath(`${task.root}/${task.name}.md`) || app.vault.getFileByPath(`${task.root}/Dashboard.md`);
        taskTitle = (dash && app.metadataCache.getFileCache(dash)?.frontmatter?.title) || task.name;
    }

    // ---- Notes into the meeting -------------------------------------------------------
    let sentNotes = 0;
    if (noteItems.length) {
        const lines = (await app.vault.read(file)).split("\n");
        const out = [];
        const summaries = [];
        for (const it of noteItems) {
            if (lines[it.start] !== it.text) continue;
            lines.slice(it.start, it.end + 1).forEach((line, idx) => {
                const lead = line.match(/^\s*/)[0];
                const rel = line.slice(Math.min(it.indent, lead.length));
                const body = rel.trim();
                const o = body.match(ORDERED);
                const b = body.match(BULLET);
                let txt = o ? `${o[1]}\\${o[2]} ${o[3]}` : b ? b[1] : body;
                if (idx > 0 && !o) txt = `\\- ${b ? b[1] : body}`;
                if (taskTitle) out.push(`note:: ${taskTitle}: ${txt.replace(/^note::\s*/i, "")}`);
                else out.push(`${idx > 0 ? rel.match(/^\s*/)[0] : ""}- ${b ? b[1] : body}`);
            });
            summaries.push(inbox.shortText(it.text));
        }
        await app.vault.process(meeting, data => inbox.insertUnder(data, "## Notes", out));
        if (taskTitle) {
            await app.fileManager.processFrontMatter(meeting, mfm => {
                const list = Array.isArray(mfm["linked-to-tasks"]) ? mfm["linked-to-tasks"] : mfm["linked-to-tasks"] ? [mfm["linked-to-tasks"]] : [];
                const has = list.some(l => String(l).toLowerCase().includes(`${task.name.toLowerCase()}`));
                if (!has) {
                    const dash = app.vault.getFileByPath(`${task.root}/${task.name}.md`) || app.vault.getFileByPath(`${task.root}/Dashboard.md`);
                    list.push(`[[${(dash?.path || `${task.root}/${task.name}.md`).replace(/\.md$/, "")}|${task.name}]]`);
                    mfm["linked-to-tasks"] = list;
                }
            });
        }
        const link = `[[${meeting.path.replace(/\.md$/, "")}|${meeting.basename.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "")}]]`;
        sentNotes = await inbox.removeItems(file, noteItems, { sortedLines: summaries.map(s => `- ${link}: ${s}`) });
    }

    // ---- Actions into the task's event, tagged with the meeting group ------------------
    let sentTasks = 0;
    if (taskItems.length) {
        const fresh = inbox.captureItems((await app.vault.read(file)).split("\n"));
        const still = fresh.filter(f => taskItems.some(t => t.text === f.text));
        const res = await inbox.moveToTask(file, still, task, { leaveLink: true, taskFields: group ? { meeting: group } : {} });
        sentTasks = res.moved;
    }

    const bits = [];
    if (sentNotes) bits.push(`${sentNotes} note${sentNotes === 1 ? "" : "s"} to ${meeting.basename}`);
    if (sentTasks) bits.push(`${sentTasks} action${sentTasks === 1 ? "" : "s"} to ${task.name}${group ? ` (tagged ${group})` : ""}`);
    new Notice(bits.length ? `Sent ${bits.join(" and ")}` : "Nothing sent: the note changed. Try again.", 6000);
    return "";
}

module.exports = sendLinesToMeeting;
