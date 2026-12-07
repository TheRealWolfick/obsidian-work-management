/**
 * In a daily note: choose the meeting that "Send to meeting" sends to, and
 * store it in the note's frontmatter as active-meeting.
 *
 * Meetings on the daily note's date are listed first, then the last 30 days
 * (newest first). "None" clears it.
 *
 *   await tp.user.setActiveMeeting(tp, file)  -> returns the meeting TFile, or null
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {import('obsidian').TFile} [targetFile] defaults to the open note
 */
async function setActiveMeeting(tp, targetFile) {
    const DAILY_ROOT = "1. Daily Notes";
    const MEETINGS_ROOT = "3. Meetings";
    const FIELD = "active-meeting";
    const DAYS_BACK = 30;
    const NONE = "__none__";

    const { Notice } = tp.obsidian;
    const app = tp.app;
    const moment = window.moment;

    const file = targetFile || app.workspace.getActiveFile();
    if (!file || !file.path.startsWith(DAILY_ROOT + "/")) {
        new Notice("Open a daily note first");
        return null;
    }
    const date = file.basename.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || moment().format("YYYY-MM-DD");
    const since = moment(date).subtract(DAYS_BACK, "days").format("YYYY-MM-DD");
    const until = moment(date).add(7, "days").format("YYYY-MM-DD");

    const meetings = app.vault.getMarkdownFiles()
        .filter(f => f.path.startsWith(MEETINGS_ROOT + "/") && !/^000_/.test(f.basename))
        .map(f => ({ f, d: f.basename.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "" }))
        .filter(x => x.d && x.d >= since && x.d <= until)
        .sort((a, b) => (a.d === date) !== (b.d === date) ? (a.d === date ? -1 : 1) : b.f.basename.localeCompare(a.f.basename));

    const label = x => {
        const group = x.f.parent?.name || "";
        let name = x.f.basename.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
        if (group && name.endsWith(` - ${group}`)) name = name.slice(0, -(group.length + 3));
        const when = x.d === date ? "This day" : moment(x.d).format("ddd D MMM");
        return `${when} · ${name || group}${name && name !== group ? `  (${group})` : ""}`;
    };
    if (!meetings.length) {
        new Notice("No meetings in the last 30 days. Use New meeting first.");
        return null;
    }
    const pick = await tp.system.suggester([...meetings.map(label), "None (clear)"], [...meetings, NONE], false, "Route Capture to which meeting?");
    if (!pick) return null;

    await app.fileManager.processFrontMatter(file, fm => {
        if (pick === NONE) delete fm[FIELD];
        else {
            const group = pick.f.parent?.name || "";
            let name = pick.f.basename.replace(/^\d{4}-\d{2}-\d{2}\s*-\s*/, "");
            if (group && name.endsWith(` - ${group}`)) name = name.slice(0, -(group.length + 3));
            fm[FIELD] = `[[${pick.f.path.replace(/\.md$/, "")}|${name || group}]]`;
        }
    });
    if (pick === NONE) return null;
    new Notice(`Routing to meeting: ${pick.f.basename}`);
    return pick.f;
}

module.exports = setActiveMeeting;
