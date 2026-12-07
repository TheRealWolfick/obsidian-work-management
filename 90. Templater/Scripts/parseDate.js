//import moment from '.dev/types/moment';

/**
 * Turn a typed date into YYYY-MM-DD. Day/month order is Australian (D/M).
 *
 *   await tp.user.parseDate(tp, "fri")                      -> { iso: "2026-12-04", label: "Fri 4 Dec 2026" }
 *   await tp.user.parseDate(tp, "mon", { prefer: "past" })  -> last Monday (or today if it's Monday)
 *   await tp.user.parseDate(tp, "Site visit")                -> null (not a date)
 *
 * Understands
 *   today, tod, tomorrow, tom, tmr, yesterday, yest
 *   +3d, 3d, -2d, +2w, +1m, +1y, "in 3 days", "2 weeks ago"
 *   mon … sun, monday … sunday    (prefer "future": the coming one, today included;
 *                                  prefer "past": the most recent one, today included)
 *   next fri                       (Friday of next week, weeks starting Monday)
 *   last fri                       (the most recent Friday before today)
 *   next week (next Monday), eow / end of week (Friday), next month (1st), eom / end of month
 *   15/12, 15/12/26, 15-12-2026, 15.12, 2026-12-15
 *   15 dec, 15th december, dec 15, 15 dec 2026
 * A date without a year is moved to next year (prefer "future") or last year
 * (prefer "past") if it would otherwise land on the wrong side of today.
 *
 * The same rules are copied into 90. Templater/Views/taskTable/view.js for
 * the due-date popup; keep the two in step if you change them.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 * @param {string} text
 * @param {{ prefer?: "future" | "past", base?: string, core?: boolean }} [options]
 * @returns {Promise<{ iso: string, label: string } | null>}
 */
async function parseDate(tp, text, options = {}) {
    // Other scripts can get the rules themselves (for live previews):
    //   const parse = await tp.user.parseDate(tp, null, { core: true });  parse(moment, "fri", { prefer: "future" })
    if (options.core) return parseDateCore;
    const m = parseDateCore(window.moment, text, options);
    return m ? { iso: m.format("YYYY-MM-DD"), label: m.format("ddd D MMM YYYY") } : null;
}

function parseDateCore(moment, text, { prefer = "future", base } = {}) {
    if (text === null || text === undefined) return null;
    const s = String(text).trim().toLowerCase().replace(/\s+/g, " ");
    if (!s) return null;
    const today = (base ? moment(base, "YYYY-MM-DD") : moment()).startOf("day");
    const future = prefer !== "past";
    const ok = d => (d && d.isValid() ? d.startOf("day") : null);

    // Words
    const words = {
        today: 0, tod: 0, now: 0,
        tomorrow: 1, tom: 1, tmr: 1, tmrw: 1,
        yesterday: -1, yest: -1, yday: -1,
    };
    if (s in words) return today.clone().add(words[s], "days");

    // Relative: +3d, -2w, 3d, in 3 days, 2 weeks ago
    const units = { d: "days", day: "days", days: "days", w: "weeks", wk: "weeks", week: "weeks", weeks: "weeks", m: "months", mo: "months", month: "months", months: "months", y: "years", yr: "years", year: "years", years: "years" };
    let r = s.match(/^(?:in )?([+-]?)(\d+) ?([a-z]+)( ago)?$/);
    if (r && units[r[3]]) {
        const n = parseInt(r[2], 10) * (r[1] === "-" || r[4] ? -1 : 1);
        return today.clone().add(n, units[r[3]]);
    }

    // Weekdays
    const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const wd = s.match(/^(next |last |this )?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)$/);
    if (wd) {
        const target = dayNames.indexOf(wd[2].slice(0, 3));
        const diffAhead = (target - today.day() + 7) % 7;      // 0..6
        const diffBack = (today.day() - target + 7) % 7;       // 0..6
        const mod = (wd[1] || "").trim();
        let d;
        if (mod === "next") d = today.clone().add(1, "weeks").isoWeekday(target === 0 ? 7 : target);
        else if (mod === "last") d = today.clone().subtract(diffBack === 0 ? 7 : diffBack, "days");
        else d = future ? today.clone().add(diffAhead, "days") : today.clone().subtract(diffBack, "days");
        return d;
    }

    // Week / month shortcuts
    if (s === "next week") return today.clone().add(1, "weeks").startOf("isoWeek");
    if (s === "eow" || s === "end of week") {
        const fri = today.clone().isoWeekday(5);
        return fri.isBefore(today) ? fri.add(1, "weeks") : fri;
    }
    if (s === "next month") return today.clone().add(1, "months").startOf("month");
    if (s === "eom" || s === "end of month") return today.clone().endOf("month").startOf("day");

    // Fix a year-less date onto the right side of today
    const settle = d => {
        if (!d || !d.isValid()) return null;
        if (future && d.isBefore(today)) d.add(1, "years");
        if (!future && d.isAfter(today)) d.subtract(1, "years");
        return d;
    };

    // ISO
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return ok(moment(s, ["YYYY-M-D", "YYYY/M/D", "YYYY.M.D"], true));

    // D/M, D/M/YY, D/M/YYYY
    let n = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
    if (n) {
        if (n[3]) return ok(moment(`${n[1]}/${n[2]}/${n[3]}`, n[3].length === 2 ? "D/M/YY" : "D/M/YYYY", true));
        return settle(moment(`${n[1]}/${n[2]}/${today.year()}`, "D/M/YYYY", true));
    }

    // 15 dec [2026], 15th december, dec 15 [2026]
    const t = s.replace(/(\d+)(st|nd|rd|th)\b/, "$1").replace(/,/g, "");
    let w = t.match(/^(\d{1,2}) ([a-z]{3,})(?: (\d{4}))?$/) || null;
    let parts = w ? { d: w[1], mon: w[2], y: w[3] } : null;
    if (!parts) {
        w = t.match(/^([a-z]{3,}) (\d{1,2})(?: (\d{4}))?$/);
        if (w) parts = { d: w[2], mon: w[1], y: w[3] };
    }
    if (parts) {
        const mon = parts.mon.slice(0, 3);
        const d = moment(`${parts.d} ${mon} ${parts.y || today.year()}`, "D MMM YYYY", true);
        return parts.y ? ok(d) : settle(d);
    }

    return null;
}

module.exports = parseDate;
