/*
 * Shared daily-note inbox logic, used by
 *   90. Templater/Scripts/sendLineToTask.js   (Send to Task button)
 *   90. Templater/Views/inbox/view.js         (Homepage inbox)
 * so both behave identically.
 *
 * It isn't a Templater user script (it lives outside the Scripts folder).
 * Load it with:
 *   const code = await app.vault.adapter.read("90. Templater/Lib/dailyInbox.js");
 *   const inbox = new Function("app", "moment", code)(app, window.moment);
 *
 * Capture items: each line under "## Capture" (except blanks, empty "- "
 * placeholders and %% comments), with any lines indented under it.
 */

const ACTIVE_ROOT = "2. Ongoing Tasks/Active";
const DAILY_ROOT = "1. Daily Notes";
const CAPTURE_HEADING = "## Capture";
const SORTED_HEADING = "## Sorted";
const ACTIVE_FIELD = "active-task";

const TASK = /^[-*+] \[(.)\]\s*(.*)$/;
const ORDERED = /^(\d+)([.)])\s+(.*)$/;
const BULLET = /^[-*+]\s+(.*)$/;
const DETAILS = /\[details::\s*([^\]]+?)\s*\]/g;
const FIELD_RE = /\s*[\[(][\w\s-]+::\s*(?:\[\[[^\]]*\]\]|[^\])])*?[\])]/g;
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---- Reading ------------------------------------------------------------------

/** Text of a line without bullet, checkbox and [field:: …] parts, shortened */
function shortText(s, max = 80) {
    const t = String(s).trim().replace(/^[-*+]\s+/, "").replace(/^\[.\]\s*/, "").replace(FIELD_RE, "").trim();
    return t.length > max ? t.slice(0, max - 3) + "…" : t;
}

function captureItems(lines) {
    const start = lines.findIndex(l => l.trim() === CAPTURE_HEADING);
    if (start === -1) return [];
    let end = lines.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l));
    if (end === -1) end = lines.length;
    const items = [];
    for (let i = start + 1; i < end; i++) {
        const line = lines[i];
        if (!line.trim() || /^\s*[-*+]\s*(\[.\]\s*)?$/.test(line) || /^\s*%%/.test(line)) continue;
        const indent = line.match(/^\s*/)[0].length;
        const last = items[items.length - 1];
        if (last && indent > last.indent && i === last.end + 1) {
            last.end = i; // indented lines belong to the item above
            last.lines.push(line);
            continue;
        }
        const t = line.trim().match(TASK);
        items.push({ start: i, end: i, indent, text: line, lines: [line], isTask: !!t, status: t ? t[1] : null });
    }
    return items;
}

function dailyDate(file) {
    return file?.basename.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || null;
}

/** Daily notes, newest first; days = how many days back (null = all) */
function dailyNotes(days = null) {
    const cutoff = days === null ? null : moment().startOf("day").subtract(days, "days").format("YYYY-MM-DD");
    return app.vault.getMarkdownFiles()
        .filter(f => f.path.startsWith(DAILY_ROOT + "/") && dailyDate(f) && (!cutoff || dailyDate(f) >= cutoff))
        .sort((a, b) => dailyDate(b).localeCompare(dailyDate(a)));
}

function activeTasks() {
    const folder = app.vault.getFolderByPath(ACTIVE_ROOT);
    return (folder?.children || [])
        .filter(c => c.children)
        .map(c => ({ name: c.name, root: c.path }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

/** The daily note's active-task: { name, root } if it's still active, { stale: name } if closed, else null */
function dailyActiveTask(file) {
    const value = app.metadataCache.getFileCache(file)?.frontmatter?.[ACTIVE_FIELD];
    if (!value) return null;
    const target = String(value).replace(/^"?\[\[|\]\]"?$/g, "").split("|")[0];
    const dest = app.metadataCache.getFirstLinkpathDest(target, file.path);
    const path = dest ? dest.path : target;
    const parts = path.split("/");
    if (path.startsWith(ACTIVE_ROOT + "/") && parts.length >= 4 && app.vault.getFolderByPath(parts.slice(0, 3).join("/"))) {
        return { name: parts[2], root: parts.slice(0, 3).join("/") };
    }
    return { stale: target.split("/").pop() };
}

// ---- Writing helpers ------------------------------------------------------------

/** Add lines at the end of a heading's section (before the next heading of the same or higher level) */
function insertUnder(content, heading, newLines) {
    if (!newLines.length) return content;
    const all = content.split("\n");
    const start = all.findIndex(l => l.trim() === heading);
    if (start === -1) {
        while (all.length && all[all.length - 1].trim() === "") all.pop();
        return [...all, "", heading, ...newLines, ""].join("\n");
    }
    const level = heading.match(/^#+/)[0].length;
    let end = all.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l) && l.match(/^#+/)[0].length <= level);
    if (end === -1) end = all.length;
    let at = end;
    while (at > start + 1 && all[at - 1].trim() === "") at--;
    all.splice(at, 0, ...newLines);
    return all.join("\n");
}

/** Keep an empty "- " under Capture (after any %% hint) so there's somewhere to type */
function ensurePlaceholder(lines) {
    const cap = lines.findIndex(l => l.trim() === CAPTURE_HEADING);
    if (cap === -1) return lines;
    let next = lines.findIndex((l, i) => i > cap && /^#{1,6}\s/.test(l));
    if (next === -1) next = lines.length;
    if (!lines.slice(cap + 1, next).some(l => l.trim() && !/^\s*%%/.test(l))) {
        let at = cap + 1;
        while (at < next && /^\s*%%/.test(lines[at])) at++;
        lines.splice(at, 0, "- ");
    }
    return lines;
}

/**
 * Remove items (and extra line ranges) from a daily note, then add lines under
 * "## Sorted". Items whose first line has changed since they were read are
 * skipped. Returns how many items were removed.
 */
async function removeItems(file, items, { sortedLines = [], extraRanges = [] } = {}) {
    let removed = 0;
    await app.vault.process(file, data => {
        const lines = data.split("\n");
        const remove = new Set();
        for (const it of items) {
            if (lines[it.start] !== it.text) continue;
            for (let i = it.start; i <= it.end; i++) remove.add(i);
            removed++;
        }
        for (const r of extraRanges) {
            if (lines[r.start] !== r.heading) continue;
            for (let i = r.start; i < r.end; i++) remove.add(i);
            if (r.start > 0 && !lines[r.start - 1].trim()) remove.add(r.start - 1);
        }
        if (!removed && !remove.size) return data;
        const kept = ensurePlaceholder(lines.filter((_, i) => !remove.has(i)));
        return insertUnder(kept.join("\n"), SORTED_HEADING, sortedLines);
    });
    return removed;
}

/**
 * Events created from a daily note carry "auto-skip: true". For those, keep
 * "skip" in step with their content: hidden from the event log (skip: true)
 * while they only hold tasks, shown as soon as they have a "note::" line.
 * updateTaskStats's watcher applies the same rule when you edit an event.
 */
async function syncAutoSkip(file) {
    const fm = app.metadataCache.getFileCache(file)?.frontmatter || {};
    const text = await app.vault.read(file);
    const body = text.replace(/^---\n[\s\S]*?\n---\n?/, "");
    // Read auto-skip from the text too: the metadata cache may not have caught up with a file just created
    const auto = fm["auto-skip"] === true || /^auto-skip:\s*true\s*$/m.test(text.match(/^---\n([\s\S]*?)\n---/)?.[1] || "");
    if (!auto) return;
    const shouldSkip = !/^\s*(?:[-*+]\s+)?note::/im.test(body);
    const current = /^skip:\s*true\s*$/m.test(text.match(/^---\n([\s\S]*?)\n---/)?.[1] || "");
    if (current !== shouldSkip) await app.fileManager.processFrontMatter(file, f => { f.skip = shouldSkip; });
}

// ---- Actions --------------------------------------------------------------------

/**
 * Move items into task's event for the daily note's date. See sendLineToTask.js
 * for the rules. Returns { moved, eventPath }.
 */
async function moveToTask(file, items, task, { leaveLink = true, taskFields = {} } = {}) {
    const date = dailyDate(file);
    if (!date) throw new Error(`${file.path} isn't named after a date`);
    const allLines = (await app.vault.read(file)).split("\n");
    const chosen = items.filter(it => allLines[it.start] === it.text);
    if (!chosen.length) return { moved: 0, eventPath: null };

    const notes = [];
    const taskLines = [];
    const summaries = [];
    const detailTitles = [];
    for (const it of chosen) {
        const block = allLines.slice(it.start, it.end + 1);
        let parentIsTask = false;
        block.forEach((line, idx) => {
            const lead = line.match(/^\s*/)[0];
            const rel = line.slice(Math.min(it.indent, lead.length));
            const relIndent = rel.match(/^\s*/)[0];
            const body = rel.trim();
            for (const m of body.matchAll(DETAILS)) if (!detailTitles.includes(m[1])) detailTitles.push(m[1]);
            const t = body.match(TASK);
            if (idx === 0) parentIsTask = !!t;
            if (t) {
                let txt = t[2];
                if (!/\[created::/.test(txt)) txt += ` [created:: ${date}]`;
                for (const [k, v] of Object.entries(taskFields)) {
                    if (v && !new RegExp(`\\[${k}::`).test(txt)) txt += ` [${k}:: ${v}]`;
                }
                // A sub-task under a note has no task to sit under, so it goes in at the top level
                taskLines.push(`${idx > 0 && !parentIsTask ? "" : relIndent}- [${t[1]}] ${txt}`);
            } else if (idx > 0 && parentIsTask) {
                taskLines.push(`${relIndent}${body}`);
            } else {
                const o = body.match(ORDERED);
                const b = body.match(BULLET);
                let txt = body;
                if (o) txt = `${o[1]}\\${o[2]} ${o[3]}`;
                else if (b) txt = idx === 0 ? b[1] : `\\- ${b[1]}`;
                notes.push(`note:: ${txt.replace(/^note::\s*/i, "")}`);
            }
            if (idx === 0) summaries.push(shortText(line));
        });
    }

    // Details sections ("### X", usually at the end of the daily note)
    function findSection(title) {
        const re = new RegExp(`^(#{1,6})\\s+${escapeRe(title)}\\s*$`, "i");
        const start = allLines.findIndex(l => re.test(l));
        if (start === -1) return null;
        const level = allLines[start].match(/^#+/)[0].length;
        let end = allLines.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l) && l.match(/^#+/)[0].length <= level);
        if (end === -1) end = allLines.length;
        const body = allLines.slice(start + 1, end);
        while (body.length && !body[0].trim()) body.shift();
        while (body.length && !body[body.length - 1].trim()) body.pop();
        return { title, start, end, heading: allLines[start], body };
    }
    const details = detailTitles.map(findSection).filter(Boolean);

    // The event
    const eventsFolder = `${task.root}/events`;
    const eventPath = `${eventsFolder}/${date}.md`;
    if (!app.vault.getFolderByPath(eventsFolder)) await app.vault.createFolder(eventsFolder);
    let eventFile = app.vault.getFileByPath(eventPath);
    if (!eventFile) {
        eventFile = await app.vault.create(eventPath, [
            "---",
            `title: ${date}`,
            "type: event",
            "description: From daily note",
            `created-date: ${moment().format("YYYY-MM-DD HH-mm")}`,
            "tags: []",
            "stakeholders: []",
            `linked-to: "[[${task.root}/${task.name}|${task.name}]]"`,
            "skip: true",
            "auto-skip: true",
            "---",
            "```dataviewjs",
            'await dv.view("90. Templater/Views/eventHeader")',
            "```",
            "",
            "## Notes",
            "",
            "## Tasks",
            "",
            "## Tasks Details",
            "",
        ].join("\n"));
    }
    await app.vault.process(eventFile, data => {
        // Details headings must be unique in the event; rename (and relink) if taken
        const taken = new Set((data.match(/^#{1,6}\s+.*$/gm) || []).map(h => h.replace(/^#+\s+/, "").trim().toLowerCase()));
        let tasksOut = taskLines.slice();
        const detailLines = [];
        for (const d of details) {
            let title = d.title;
            for (let n = 2; taken.has(title.toLowerCase()); n++) title = `${d.title} (${n})`;
            taken.add(title.toLowerCase());
            if (title !== d.title) {
                const re = new RegExp(`\\[details::\\s*${escapeRe(d.title)}\\s*\\]`, "g");
                tasksOut = tasksOut.map(l => l.replace(re, `[details:: ${title}]`));
            }
            detailLines.push("", `### ${title}`, ...d.body);
        }
        let out = insertUnder(data, "## Notes", notes);
        out = insertUnder(out, "## Tasks", tasksOut);
        return insertUnder(out, "## Tasks Details", detailLines);
    });

    await syncAutoSkip(eventFile);

    const link = `[[${eventPath.replace(/\.md$/, "")}|${task.name}]]`;
    const moved = await removeItems(file, chosen, {
        sortedLines: leaveLink ? summaries.map(s => `- ${link}: ${s}`) : [],
        extraRanges: details,
    });
    return { moved, eventPath };
}

/** Done: take items out of Capture; tasks are listed under Sorted as completed, notes with a ✓ */
async function markDone(file, items) {
    const today = moment().format("YYYY-MM-DD");
    const sortedLines = items.flatMap(it => {
        const body = it.text.trim();
        const t = body.match(TASK);
        const first = t
            ? `- [x] ${t[2].replace(/\s*\[completion::[^\]]*\]/, "")} [completion:: ${today}]`
            : `- ✓ ${body.replace(BULLET, "$1")}`;
        // Indented lines come along, keeping their indent relative to the item
        const children = (it.lines || [it.text]).slice(1).map(l => l.slice(Math.min(it.indent, l.match(/^\s*/)[0].length)));
        return [first, ...children];
    });
    return removeItems(file, items, { sortedLines });
}

/** Delete: remove items (and their indented lines) completely */
async function deleteItems(file, items) {
    return removeItems(file, items);
}

/** Switch an item between a task ("- [ ] …") and a note ("- …") */
async function toggleType(file, item) {
    let ok = false;
    await app.vault.process(file, data => {
        const lines = data.split("\n");
        if (lines[item.start] !== item.text) return data;
        const lead = item.text.match(/^\s*/)[0];
        const body = item.text.trim();
        const t = body.match(TASK);
        if (t) lines[item.start] = `${lead}- ${t[2]}`;
        else lines[item.start] = `${lead}- [ ] ${body.replace(BULLET, "$1")}`;
        ok = true;
        return lines.join("\n");
    });
    return ok;
}

return {
    ACTIVE_ROOT, DAILY_ROOT, CAPTURE_HEADING, SORTED_HEADING, ACTIVE_FIELD,
    shortText, captureItems, dailyDate, dailyNotes, activeTasks, dailyActiveTask,
    insertUnder, moveToTask, markDone, deleteItems, toggleType, syncAutoSkip,
    removeItems, escapeRe,
};
