//import moment from '.dev/types/moment';

/**
 * Work out each task's numbers and store them in its dashboard frontmatter,
 * so Bases (and anything else) can show and sort by them:
 *
 *   outstanding-tasks     open + in-progress tasks in its events, plus meeting
 *                         actions marked [for:: [[this task]]]
 *   events                number of event notes
 *   documents             files in its reference folder (all subfolders)
 *   days-open             days since created_on (to closed_on once closed)
 *   last-activity         date of the latest event (or last edit)
 *   days-since-activity   days since last-activity
 *
 * A dashboard is only rewritten when a number has actually changed.
 *
 * It also keeps "skip" in step on events created from a daily note
 * (auto-skip: true): hidden while they only hold tasks, shown once they have
 * a note:: line.
 *
 *   await tp.user.updateTaskStats(tp)                          all tasks, with a summary
 *   await tp.user.updateTaskStats(tp, { root: "2. Ongoing Tasks/Active/X" })
 *   await tp.user.updateTaskStats(tp, { watch: true, quiet: true })
 *       all tasks now, then keep them current while Obsidian is open
 *       (use this one as a Templater startup template)
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {{ root?: string, watch?: boolean, quiet?: boolean }} [options]
 */
async function updateTaskStats(tp, options = {}) {
    const TASKS_ROOT = "2. Ongoing Tasks";
    const STATE_FOLDERS = ["Active", "Closed"];
    const MEETINGS_ROOT = "3. Meetings";
    const OPEN_STATUSES = [" ", "/"];
    const ACTION_FIELD = "for";
    const DEBOUNCE_MS = 3000;
    const REFRESH_EVERY_MS = 6 * 60 * 60 * 1000; // days-open etc. tick over even if nothing is edited

    const app = tp.app;
    const { Notice, TFile, TFolder } = tp.obsidian;
    const moment = window.moment;

    const rootOf = path => {
        if (!path || !path.startsWith(TASKS_ROOT + "/")) return null;
        const parts = path.split("/");
        return parts.length >= 3 && STATE_FOLDERS.includes(parts[1]) ? parts.slice(0, 3).join("/") : null;
    };

    function allRoots() {
        const roots = [];
        for (const state of STATE_FOLDERS) {
            const folder = app.vault.getFolderByPath(`${TASKS_ROOT}/${state}`);
            for (const c of folder?.children || []) if (c instanceof TFolder) roots.push(c.path);
        }
        return roots;
    }

    function dashboardOf(root) {
        const name = root.split("/").pop();
        const direct = app.vault.getFileByPath(`${root}/${name}.md`) || app.vault.getFileByPath(`${root}/Dashboard.md`);
        if (direct) return direct;
        const folder = app.vault.getFolderByPath(root);
        return (folder?.children || []).find(c => c instanceof TFile && c.extension === "md"
            && /^dashboard$/i.test(String(app.metadataCache.getFileCache(c)?.frontmatter?.type || ""))) || null;
    }

    function filesUnder(path) {
        const folder = app.vault.getFolderByPath(path);
        const out = [];
        if (folder) tp.obsidian.Vault.recurseChildren(folder, f => { if (f instanceof TFile) out.push(f); });
        return out;
    }

    const isOpenTaskLine = line => {
        const m = line.match(/^\s*[-*+] \[(.)\]/);
        return !!m && OPEN_STATUSES.includes(m[1]) && !/\[skip::\s*true\s*\]/i.test(line);
    };

    /** root -> number of open meeting actions pointing at it */
    async function meetingActionCounts() {
        const counts = new Map();
        const re = new RegExp(`\\[${ACTION_FIELD}::\\s*\\[\\[([^\\]|#]+)`);
        for (const f of filesUnder(MEETINGS_ROOT)) {
            if (f.extension !== "md") continue;
            const text = await app.vault.cachedRead(f);
            for (const line of text.split("\n")) {
                if (!isOpenTaskLine(line)) continue;
                const m = line.match(re);
                if (!m) continue;
                const dest = app.metadataCache.getFirstLinkpathDest(m[1].trim(), f.path);
                const root = rootOf(dest ? dest.path : m[1].trim());
                if (root) counts.set(root, (counts.get(root) || 0) + 1);
            }
        }
        return counts;
    }

    const toDate = v => {
        const s = String(v ?? "").match(/\d{4}-\d{2}-\d{2}/)?.[0];
        return s ? moment(s, "YYYY-MM-DD") : null;
    };

    async function statsFor(root, meetingCounts, dashboard) {
        const events = filesUnder(`${root}/events`).filter(f => f.extension === "md");
        let outstanding = meetingCounts.get(root) || 0;
        let last = null;
        for (const f of events) {
            const text = await app.vault.cachedRead(f);
            for (const line of text.split("\n")) if (isOpenTaskLine(line)) outstanding++;
            const d = toDate(f.basename) || moment(f.stat.mtime);
            if (!last || d.isAfter(last)) last = d;
        }
        const fm = app.metadataCache.getFileCache(dashboard)?.frontmatter || {};
        const today = moment().startOf("day");
        const created = toDate(fm.created_on);
        const closed = root.split("/")[1] === "Closed" ? toDate(fm.closed_on) : null;
        return {
            "outstanding-tasks": outstanding,
            events: events.length,
            documents: filesUnder(`${root}/reference`).length,
            "days-open": created ? Math.max(0, (closed || today).diff(created, "days")) : null,
            "last-activity": last ? last.format("YYYY-MM-DD") : null,
            "days-since-activity": last ? Math.max(0, today.diff(last.clone().startOf("day"), "days")) : null,
        };
    }

    async function update(roots) {
        const meetingCounts = await meetingActionCounts();
        let changed = 0;
        for (const root of roots) {
            const dashboard = dashboardOf(root);
            if (!dashboard) continue;
            const stats = await statsFor(root, meetingCounts, dashboard);
            const fm = app.metadataCache.getFileCache(dashboard)?.frontmatter || {};
            const differs = Object.entries(stats).some(([k, v]) => (fm[k] ?? null) !== v && String(fm[k] ?? "") !== String(v ?? ""));
            if (!differs) continue;
            await app.fileManager.processFrontMatter(dashboard, front => {
                for (const [k, v] of Object.entries(stats)) front[k] = v;
            });
            changed++;
        }
        return changed;
    }

    // ---- Auto-skip events ---------------------------------------------------------
    // Events created from a daily note have "auto-skip: true": keep "skip" true
    // while they only hold tasks, false once they have a "note::" line, so
    // task-only events stay out of the event log. (Same rule as
    // Lib/dailyInbox.js syncAutoSkip.)
    async function syncAutoSkip(file) {
        if (!(file instanceof TFile) || file.extension !== "md" || !/\/events\//.test(file.path)) return;
        const fm = app.metadataCache.getFileCache(file)?.frontmatter;
        if (!fm || fm["auto-skip"] !== true) return;
        const body = (await app.vault.cachedRead(file)).replace(/^---\n[\s\S]*?\n---\n?/, "");
        const shouldSkip = !/^\s*(?:[-*+]\s+)?note::/im.test(body);
        if ((fm.skip === true) !== shouldSkip) await app.fileManager.processFrontMatter(file, f => { f.skip = shouldSkip; });
    }

    // ---- Run now ----------------------------------------------------------------
    const roots = options.root ? [rootOf(options.root + "/x") || options.root] : allRoots();
    for (const root of roots) for (const f of filesUnder(`${root}/events`)) await syncAutoSkip(f);
    const changed = await update(roots);
    if (!options.quiet) new Notice(`Task stats: checked ${roots.length} task${roots.length === 1 ? "" : "s"}, updated ${changed}.`);

    // ---- Keep current while Obsidian is open --------------------------------------
    if (options.watch && !window.__ongoingTaskStatsWatcher) {
        const pending = new Set();
        let timer = null;
        let everything = false;
        const flush = async () => {
            timer = null;
            const list = everything ? allRoots() : [...pending];
            pending.clear();
            everything = false;
            if (!list.length) return;
            try { await update(list); } catch (e) { console.error("updateTaskStats watcher", e); }
        };
        const schedule = path => {
            if (!path) return;
            const root = rootOf(path);
            if (root) pending.add(root);
            else if (path.startsWith(MEETINGS_ROOT + "/")) everything = true; // a meeting action may point anywhere
            else return;
            clearTimeout(timer);
            timer = setTimeout(flush, DEBOUNCE_MS);
        };
        const refs = [
            [app.metadataCache, app.metadataCache.on("changed", f => { syncAutoSkip(f).catch(e => console.error("auto-skip", e)); schedule(f.path); })],
            [app.vault, app.vault.on("create", f => schedule(f.path))],
            [app.vault, app.vault.on("delete", f => schedule(f.path))],
            [app.vault, app.vault.on("rename", (f, oldPath) => { schedule(f.path); schedule(oldPath); })],
        ];
        const interval = setInterval(() => { everything = true; flush(); }, REFRESH_EVERY_MS);
        window.__ongoingTaskStatsWatcher = { refs, interval, stop() {
            refs.forEach(([emitter, ref]) => emitter.offref(ref));
            clearInterval(interval);
            delete window.__ongoingTaskStatsWatcher;
        } };
    }
    return "";
}

module.exports = updateTaskStats;
