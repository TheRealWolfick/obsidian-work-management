/*
 * Shared "Edit action" / "Add action" form and task-line helpers.
 * Used by the taskTable, taskPage and eventHeader views.
 *
 * Load with:
 *   const ACT = new Function("app", "moment", await app.vault.adapter.read("90. Templater/Lib/actionModal.js"))(app, window.moment);
 *
 * An action is a task line in an event:
 *   - [ ] Text [created:: 2026-12-07] [priority:: high] [due:: 2026-12-11] [meeting:: Capital] [details:: pricing]
 */

const MEETINGS_ROOT = "3. Meetings";
const GROUP_SKIP = /^000_/;

const STATUSES = [
    { value: " ", label: "Todo", cls: "todo" },
    { value: "/", label: "Prog", cls: "prog" },
    { value: "x", label: "Done", cls: "done" },
    { value: "-", label: "Skip", cls: "skip" },
];
const PRIORITIES = [
    { value: "", label: "None", cls: "none" },
    { value: "low", label: "Low", cls: "lo" },
    { value: "medium", label: "Med", cls: "md" },
    { value: "high", label: "High", cls: "hi" },
    { value: "extreme", label: "Ext", cls: "ext" },
];

const FIELD_RE = /\s*\[([\w-]+)::\s*([^\]]*)\]/g;
const TASK_RE = /^(\s*[-*+]\s\[)(.)(\]\s?)(.*)$/;

/** Meeting groups: folders under "3. Meetings" */
function meetingGroups() {
    const root = app.vault.getFolderByPath(MEETINGS_ROOT);
    return (root?.children || [])
        .filter(c => c.children && !GROUP_SKIP.test(c.name))
        .map(c => c.name)
        .sort((a, b) => a.localeCompare(b));
}

/** "Capital, HVAC" → ["Capital", "HVAC"] */
function splitGroups(value) {
    return String(value || "").split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
}

/** Split a task line into its parts */
function parseLine(line) {
    const m = line.match(TASK_RE);
    if (!m) return null;
    const fields = [];
    for (const f of m[4].matchAll(FIELD_RE)) fields.push([f[1], f[2].trim()]);
    const text = m[4].replace(FIELD_RE, "").replace(/\s+$/, "").trim();
    return { prefix: m[1], status: m[2], close: "] ", text, fields };
}

/** Rebuild a task line with new values; other fields are kept in place */
function applyToLine(line, values, today) {
    const p = parseLine(line);
    if (!p) return line;
    const set = new Map(p.fields);
    const order = p.fields.map(f => f[0]);
    const put = (k, v) => {
        if (v === null || v === undefined || v === "") { set.delete(k); return; }
        if (!set.has(k)) order.push(k);
        set.set(k, v);
    };
    if ("priority" in values) put("priority", values.priority);
    if ("due" in values) put("due", values.due);
    if ("meeting" in values) put("meeting", values.meeting);
    if ("details" in values) put("details", values.details);
    const status = values.status ?? p.status;
    if (status === "x" && p.status !== "x") put("completion", today);
    if (status !== "x") put("completion", "");
    const text = (values.text ?? p.text).replace(/\s+/g, " ").trim();
    const fields = order.filter((k, i) => set.has(k) && order.indexOf(k) === i).map(k => ` [${k}:: ${set.get(k)}]`).join("");
    return `${p.prefix}${status}${p.close}${text}${fields}`;
}

/** A new action line */
function newLine(values, today) {
    return applyToLine(`- [ ] x [created:: ${today}]`, { ...values, text: values.text }, today);
}

/** Make sure "### name" exists under "## Tasks Details" in a note */
async function ensureDetails(file, name) {
    if (!file || !name) return;
    await app.vault.process(file, data => {
        const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`^#{1,6}\\s+${esc}\\s*$`, "im").test(data)) return data;
        const lines = data.replace(/\s+$/, "").split("\n");
        if (!lines.some(l => /^##\s+Tasks? Details\s*$/i.test(l))) lines.push("", "## Tasks Details");
        lines.push("", `### ${name}`, "");
        return lines.join("\n") + "\n";
    });
}

/** Add an action under "## Tasks" in an event note */
async function addToEvent(file, line) {
    await app.vault.process(file, data => {
        const lines = data.split("\n");
        let h = lines.findIndex(l => /^##\s+Tasks\s*$/i.test(l));
        if (h === -1) {
            while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
            lines.push("", "## Tasks", line, "");
            return lines.join("\n");
        }
        let end = lines.findIndex((l, i) => i > h && /^#{1,2}\s/.test(l));
        if (end === -1) end = lines.length;
        let at = end;
        while (at > h + 1 && !lines[at - 1].trim()) at--;
        lines.splice(at, 0, line);
        return lines.join("\n");
    });
}

/**
 * Open the form.
 *   title     "Edit action" / "Add action"
 *   initial   { text, status, priority, due, meeting, details }
 *   parse     text -> "YYYY-MM-DD" | null   (natural dates)
 *   extra     optional { label, options: [{ value, label }], value } select shown first (e.g. which event)
 *   onSave    async values -> void
 */
function openActionModal({ title, initial = {}, parse, extra, onSave }) {
    const v = {
        text: initial.text || "",
        status: initial.status ?? " ",
        priority: initial.priority || "",
        due: initial.due || "",
        meeting: initial.meeting || "",
        details: initial.details || "",
        extra: extra?.value,
    };

    const overlay = document.body.createDiv({ cls: "task-modal-overlay" });
    const dialog = overlay.createDiv({ cls: "task-modal-dialog nb-action-modal" });
    const head = dialog.createDiv({ cls: "nb-am-head" });
    head.createDiv({ cls: "task-modal-title", text: title });
    const x = head.createEl("button", { cls: "nb-b is-quiet is-small", text: "×", attr: { "aria-label": "Close" } });

    const field = (label, cls = "") => {
        const f = dialog.createDiv({ cls: `nb-am-field ${cls}`.trim() });
        f.createDiv({ cls: "nb-lbl", text: label });
        return f;
    };
    const row = () => dialog.createDiv({ cls: "nb-am-row" });

    if (extra) {
        const f = field(extra.label);
        const sel = f.createEl("select", { cls: "nb-am-input" });
        for (const o of extra.options) sel.createEl("option", { value: o.value, text: o.label });
        sel.value = v.extra ?? extra.options[0]?.value;
        v.extra = sel.value;
        sel.addEventListener("change", () => (v.extra = sel.value));
    }

    const tf = field("Action");
    const text = tf.createEl("textarea", { cls: "nb-am-input", attr: { rows: "2" } });
    text.value = v.text;
    text.addEventListener("input", () => (v.text = text.value));

    const chipRow = (container, list, key) => {
        const wrap = container.createDiv({ cls: "nb-am-chips" });
        const buttons = list.map(o => {
            const b = wrap.createEl("button", { cls: `nb-s ${o.cls}`, text: o.label });
            b.addEventListener("click", () => { v[key] = o.value; paint(); });
            return [o, b];
        });
        const paint = () => buttons.forEach(([o, b]) => b.toggleClass("is-selected", v[key] === o.value));
        paint();
    };
    const r1 = row();
    chipRow(r1.createDiv({ cls: "nb-am-field" }).createDiv({ cls: "nb-lbl", text: "Status" }).parentElement, STATUSES, "status");
    chipRow(r1.createDiv({ cls: "nb-am-field" }).createDiv({ cls: "nb-lbl", text: "Priority" }).parentElement, PRIORITIES, "priority");

    const r2 = row();
    const df = r2.createDiv({ cls: "nb-am-field" });
    df.createDiv({ cls: "nb-lbl", text: "Due" });
    const due = df.createEl("input", { cls: "nb-am-input", attr: { type: "text", placeholder: "fri, +3d, next week, 15/12 · blank for none" } });
    due.value = v.due;
    const dueHint = df.createDiv({ cls: "nb-am-hint" });
    const showDue = () => {
        const s = due.value.trim();
        if (!s) { v.due = ""; dueHint.setText("No due date"); dueHint.removeClass("is-bad"); return; }
        const iso = parse(s);
        if (iso) { v.due = iso; dueHint.setText(`→ ${moment(iso).format("ddd D MMM YYYY")}`); dueHint.removeClass("is-bad"); }
        else { dueHint.setText("Not a date I recognise"); dueHint.addClass("is-bad"); }
    };
    due.addEventListener("input", showDue);
    showDue();

    // Meeting groups: any number, as tick pills
    const mf = field("Meeting groups");
    const chosen = new Set(splitGroups(v.meeting));
    const groups = meetingGroups();
    for (const g of chosen) if (!groups.includes(g)) groups.unshift(g);
    const pills = mf.createDiv({ cls: "nb-am-chips nb-group-pills" });
    if (!groups.length) pills.createSpan({ cls: "nb-faint nb-small", text: "No meeting groups yet" });
    for (const g of groups) {
        const b = pills.createEl("button", { cls: "nb-pick", text: g });
        const paint = () => b.toggleClass("is-on", chosen.has(g));
        b.addEventListener("click", () => { chosen.has(g) ? chosen.delete(g) : chosen.add(g); paint(); v.meeting = [...chosen].join(", "); });
        paint();
    }
    v.meeting = [...chosen].join(", ");

    const sf = field("Details section");
    const det = sf.createEl("input", { cls: "nb-am-input", attr: { type: "text", placeholder: "Name of the details heading, e.g. pricing" } });
    det.value = v.details;
    det.addEventListener("input", () => (v.details = det.value.trim()));
    sf.createDiv({ cls: "nb-am-hint", text: "Creates the heading under Tasks Details if it's new. Hover the Details link to write in it." });

    const foot = dialog.createDiv({ cls: "nb-am-foot" });
    const cancel = foot.createEl("button", { cls: "nb-b is-quiet", text: "Cancel" });
    const save = foot.createEl("button", { cls: "nb-b is-primary", text: "Save" });

    const close = () => overlay.remove();
    x.addEventListener("click", close);
    cancel.addEventListener("click", close);
    overlay.addEventListener("mousedown", e => { if (e.target === overlay) close(); });
    const submit = async () => {
        if (!v.text.trim()) { text.focus(); return; }
        if (due.value.trim() && !parse(due.value.trim())) { due.focus(); return; }
        save.disabled = true;
        try { await onSave({ ...v, text: v.text.trim() }); close(); }
        catch (e) { console.error(e); save.disabled = false; const m = "Couldn't save: " + e.message; window.Notice ? new window.Notice(m) : console.warn(m); }
    };
    save.addEventListener("click", submit);
    dialog.addEventListener("keydown", e => {
        if (e.key === "Escape") close();
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
    });
    setTimeout(() => text.focus(), 0);
}

return { STATUSES, PRIORITIES, meetingGroups, splitGroups, parseLine, applyToLine, newLine, ensureDetails, addToEvent, openActionModal };
