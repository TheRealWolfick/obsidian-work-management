//import moment from '.dev/types/moment';

/**
 * Edit a task's details in one form: Stakeholders, Awaiting, Purchase orders,
 * Quotes and Links. Run it from the task's dashboard or any note inside the task.
 *
 * Each field is a list: type an item and press Enter to add it (or paste
 * several lines at once); click × to remove one; Backspace in an empty box
 * removes the last.
 *   Stakeholders  suggests your contacts and stores them as [[links]]
 *   Awaiting      what you're waiting for. Start with a contact's name to link
 *                 them, e.g. "Alex Chen – pricing for the chiller"
 *   Quotes, Links suggest files in the task's reference/attachments folders
 *                 (stored as [[links]]); web addresses are kept as they are
 *
 * Custom fields: details that matter for this task only (e.g. "Budget",
 * "Contract", "Portal"). Each has a name, a type and a value:
 *   Text · File (a note or file in the vault, stored as a [[link]]) ·
 *   Web address · Money (stored as $48,200)
 * They're kept in the property custom-fields as "Name :: value" and shown
 * with the other details on the task page.
 *
 * Ctrl/Cmd+Enter saves. The form also shows the task's current numbers.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function editTaskDetails(tp) {
    const TASKS_ROOT = "2. Ongoing Tasks";
    const CONTACTS_FOLDER = "80. Data Warehouse/Contacts";
    const { Modal, Notice, Setting, TFile, TFolder } = tp.obsidian;
    const app = tp.app;

    // ---- Which task ---------------------------------------------------------
    const active = app.workspace.getActiveFile();
    const parts = active?.path.split("/") || [];
    if (!active || !active.path.startsWith(TASKS_ROOT + "/") || parts.length < 4) {
        new Notice("Open a task's dashboard (or a note inside the task) first");
        return "";
    }
    const root = parts.slice(0, 3).join("/");
    const name = parts[2];
    const dashboard = app.vault.getFileByPath(`${root}/${name}.md`) || app.vault.getFileByPath(`${root}/Dashboard.md`);
    if (!dashboard) {
        new Notice(`Couldn't find the dashboard for ${name}`);
        return "";
    }
    const fm = app.metadataCache.getFileCache(dashboard)?.frontmatter || {};

    // ---- Suggestions ----------------------------------------------------------
    const contacts = app.vault.getMarkdownFiles().filter(f => f.path.startsWith(CONTACTS_FOLDER + "/")).map(f => f.basename)
        .sort((a, b) => a.localeCompare(b));
    const contactSet = new Map(contacts.map(c => [c.toLowerCase(), c]));
    const refFiles = [];
    for (const sub of ["reference", "attachments"]) {
        const folder = app.vault.getFolderByPath(`${root}/${sub}`);
        if (folder) tp.obsidian.Vault.recurseChildren(folder, f => { if (f instanceof TFile) refFiles.push(f); });
    }
    const refByName = new Map();
    for (const f of refFiles) { refByName.set(f.name.toLowerCase(), f); refByName.set(f.basename.toLowerCase(), f); }

    // ---- Converting between stored values and what's shown --------------------
    const asList = v => (v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : [v]).map(x => String(x));
    const label = v => v.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, (m, p) => p.split("/").pop().replace(/\.md$/, ""));
    const linkContact = text => {
        const exact = contactSet.get(text.toLowerCase());
        if (exact) return `[[${exact}]]`;
        // "Name – something": link the name if it's a contact (longest match wins)
        const lower = text.toLowerCase();
        const hit = contacts.filter(c => lower.startsWith(c.toLowerCase()) && /^[\s,:;–-]/.test(text.slice(c.length))).sort((a, b) => b.length - a.length)[0];
        return hit ? `[[${hit}]]${text.slice(hit.length)}` : text;
    };
    const linkFile = text => {
        if (/^[a-z]+:\/\//i.test(text) || text.startsWith("[[")) return text;
        const f = refByName.get(text.toLowerCase());
        return f ? `[[${f.path}|${f.name}]]` : text;
    };

    const FIELDS = [
        { key: "stakeholders", label: "Stakeholders", hint: "Contacts involved", list: contacts, toValue: t => (t.startsWith("[[") ? t : contactSet.has(t.toLowerCase()) ? `[[${contactSet.get(t.toLowerCase())}]]` : t), placeholder: "Type a contact's name…" },
        { key: "awaiting", label: "Awaiting", hint: "What you're waiting on, and from whom", list: contacts, toValue: t => (t.startsWith("[[") ? t : linkContact(t)), placeholder: "e.g. Alex Chen – pricing" },
        { key: "purchase-orders", label: "Purchase orders", hint: "PO numbers or descriptions", list: [], toValue: t => t, placeholder: "e.g. PO 4500123456 – chiller service" },
        { key: "quotes", label: "Quotes", hint: "Quote files or notes", list: refFiles.map(f => f.name), toValue: linkFile, placeholder: "File name, link or note" },
        { key: "links", label: "Links", hint: "Web pages, SharePoint, files", list: refFiles.map(f => f.name), toValue: linkFile, placeholder: "https://… or a file name" },
    ];

    // ---- Themed suggestions (instead of the browser's own list) ---------------------
    const popups = [];
    function attachSuggest(input, items, onPick, limit = 12) {
        const pop = document.body.createDiv({ cls: "nb-suggest" });
        pop.style.display = "none";
        popups.push(pop);
        let shown = [];
        let idx = 0;
        const hide = () => { pop.style.display = "none"; shown = []; };
        const place = () => {
            const r = input.getBoundingClientRect();
            pop.style.left = `${r.left}px`;
            pop.style.top = `${r.bottom + 4}px`;
            pop.style.width = `${Math.max(r.width, 340)}px`;
        };
        const draw = () => {
            pop.empty();
            if (!shown.length) { hide(); return; }
            shown.forEach((it, i) => {
                const slash = it.lastIndexOf("/");
                const row = pop.createDiv({ cls: "nb-suggest-item" + (i === idx ? " is-selected" : "") });
                row.createSpan({ cls: "nb-suggest-name", text: slash === -1 ? it : it.slice(slash + 1) });
                if (slash !== -1) row.createSpan({ cls: "nb-suggest-path", text: it.slice(0, slash).replace(/\//g, " › ") });
                row.addEventListener("mousedown", e => { e.preventDefault(); pick(it); });
                row.addEventListener("mousemove", () => { if (idx !== i) { idx = i; draw(); } });
            });
            place();
            pop.style.display = "block";
        };
        const update = () => {
            const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
            if (!words.length) { hide(); return; }
            shown = items().filter(it => { const l = it.toLowerCase(); return words.every(w => l.includes(w)); }).slice(0, limit);
            idx = 0;
            draw();
        };
        const pick = it => { hide(); onPick(it); };
        input.addEventListener("input", update);
        input.addEventListener("focus", update);
        input.addEventListener("blur", () => setTimeout(hide, 120));
        input.addEventListener("keydown", e => {
            if (!shown.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); idx = (idx + 1) % shown.length; draw(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); idx = (idx - 1 + shown.length) % shown.length; draw(); }
            else if ((e.key === "Enter" || e.key === "Tab") && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopImmediatePropagation(); pick(shown[idx]); }
            else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
        }, true);
    }

    // ---- List ("chips") input -------------------------------------------------
    function chipField(container, field, initial) {
        const values = initial.slice();
        const box = container.createDiv({ cls: "nb-chips" });
        Object.assign(box.style, {
            display: "flex", flexWrap: "wrap", gap: "4px", alignItems: "center", width: "100%",
            padding: "4px", border: "1px solid var(--background-modifier-border)", borderRadius: "var(--input-radius, 5px)",
            background: "var(--background-modifier-form-field)", minHeight: "34px", boxSizing: "border-box", cursor: "text",
        });
        const input = createEl("input", { type: "text", attr: { placeholder: field.placeholder, autocomplete: "off" } });
        Object.assign(input.style, { flex: "1 1 160px", minWidth: "120px", border: "none", background: "transparent", boxShadow: "none", padding: "2px 4px", height: "auto" });

        const render = () => {
            box.querySelectorAll(".nb-chip").forEach(el => el.remove());
            values.forEach((v, i) => {
                const chip = createDiv({ cls: "nb-chip" });
                Object.assign(chip.style, {
                    display: "inline-flex", alignItems: "center", gap: "4px", maxWidth: "100%",
                    padding: "2px 4px 2px 8px", borderRadius: "999px", fontSize: "var(--font-ui-small)",
                    background: "var(--background-modifier-hover)", border: "1px solid var(--background-modifier-border)",
                });
                const text = chip.createSpan({ text: label(v), attr: { title: v } });
                Object.assign(text.style, { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" });
                const x = chip.createEl("button", { text: "×", attr: { type: "button", "aria-label": `Remove ${label(v)}` } });
                Object.assign(x.style, { padding: "0 4px", height: "auto", minHeight: "0", lineHeight: "1", background: "transparent", boxShadow: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" });
                x.addEventListener("click", e => { e.stopPropagation(); values.splice(i, 1); render(); input.focus(); });
                box.insertBefore(chip, input);
            });
        };
        const add = raw => {
            for (const piece of String(raw).split(/\r?\n/)) {
                const t = piece.trim();
                if (!t) continue;
                const v = field.toValue(t);
                if (!values.includes(v)) values.push(v);
            }
            input.value = "";
            render();
        };
        if (field.list.length) attachSuggest(input, () => field.list, it => add(it));
        input.addEventListener("keydown", e => {
            if (e.key === "Enter" && !e.isComposing && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); add(input.value); }
            else if (e.key === "Backspace" && !input.value && values.length) { values.pop(); render(); }
        });
        input.addEventListener("paste", e => {
            const text = e.clipboardData?.getData("text") || "";
            if (text.includes("\n")) { e.preventDefault(); add(text); }
        });
        box.addEventListener("click", () => input.focus());
        box.appendChild(input);
        render();
        return { input, get: () => { if (input.value.trim()) add(input.value); return values.slice(); } };
    }

    // ---- Custom fields ------------------------------------------------------------
    const CUSTOM = "custom-fields";
    const TYPES = [["text", "Text"], ["file", "File"], ["url", "Web address"], ["money", "Money"]];
    const allFiles = app.vault.getFiles().filter(f => !f.path.startsWith("90. Templater/")).map(f => f.path).sort();
    const fileByKey = new Map();
    for (const p of allFiles) {
        const f = app.vault.getFileByPath(p);
        fileByKey.set(p.toLowerCase(), f);
        if (!fileByKey.has(f.name.toLowerCase())) fileByKey.set(f.name.toLowerCase(), f);
        if (!fileByKey.has(f.basename.toLowerCase())) fileByKey.set(f.basename.toLowerCase(), f);
    }
    const parseCustom = raw => {
        const s = String(raw);
        const i = s.indexOf("::");
        const name = i === -1 ? "" : s.slice(0, i).trim();
        const value = (i === -1 ? s : s.slice(i + 2)).trim();
        const type = /^\[\[/.test(value) ? "file" : /^https?:\/\//i.test(value) ? "url" : /^-?\$\s?[\d,]+(\.\d+)?$/.test(value) ? "money" : "text";
        return { name, value, type };
    };
    const showValue = (type, value) => type === "file" ? value.replace(/^\[\[|\]\]$/g, "").split("|").pop() : value;
    const toStored = (type, text) => {
        const t = text.trim();
        if (!t) return "";
        if (type === "file") {
            if (t.startsWith("[[")) return t;
            const f = fileByKey.get(t.toLowerCase());
            return f ? `[[${f.path}|${f.basename}]]` : t;
        }
        if (type === "url") return /^[a-z]+:\/\//i.test(t) ? t : `https://${t}`;
        if (type === "money") {
            const n = Number(t.replace(/[^\d.-]/g, ""));
            if (!Number.isFinite(n) || t.replace(/[^\d]/g, "") === "") return t;
            return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-AU", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
        }
        return t;
    };

    function customFields(container, initial) {
        const rows = [];
        const list = container.createDiv({ cls: "nb-cf-list" });
        const addRow = (entry = { name: "", value: "", type: "text" }) => {
            const row = list.createDiv({ cls: "nb-cf-row" });
            const nameIn = row.createEl("input", { cls: "nb-cf-name", attr: { type: "text", placeholder: "Name, e.g. Budget" } });
            nameIn.value = entry.name;
            let type = entry.type;
            const seg = row.createDiv({ cls: "nb-cf-types" });
            const valueIn = row.createEl("input", { cls: "nb-cf-value", attr: { type: "text", autocomplete: "off" } });
            valueIn.value = showValue(entry.type, entry.value);
            const segButtons = TYPES.map(([v, l]) => {
                const b = seg.createEl("button", { cls: "nb-cf-type", text: l === "Web address" ? "Web" : l, attr: { type: "button", title: l } });
                b.addEventListener("click", () => { type = v; paint(); valueIn.focus(); });
                return [v, b];
            });
            const paint = () => {
                segButtons.forEach(([v, b]) => b.toggleClass("is-on", v === type));
                valueIn.placeholder = type === "file" ? "Start typing a file name…" : type === "url" ? "https://…" : type === "money" ? "48200" : "Value";
            };
            paint();
            attachSuggest(valueIn, () => (type === "file" ? allFiles : []), it => { valueIn.value = it; });
            const x = row.createEl("button", { cls: "nb-cf-remove", text: "✕", attr: { type: "button", "aria-label": "Remove field" } });
            const item = { row, get: () => ({ name: nameIn.value.trim(), type, value: valueIn.value }), original: entry };
            x.addEventListener("click", () => { row.remove(); rows.splice(rows.indexOf(item), 1); });
            rows.push(item);
            return nameIn;
        };
        initial.forEach(addRow);
        const add = container.createEl("button", { cls: "nb-b is-small", text: "Add field", attr: { type: "button" } });
        add.addEventListener("click", () => addRow().focus());
        return {
            get: () => rows.map(r => {
                const v = r.get();
                // keep a stored link as it was if the shown text didn't change
                const unchanged = r.original.type === v.type && showValue(r.original.type, r.original.value) === v.value.trim();
                const stored = unchanged ? r.original.value : toStored(v.type, v.value);
                return v.name && stored ? `${v.name.replace(/::/g, ":")} :: ${stored}` : null;
            }).filter(Boolean),
        };
    }

    // ---- The form -------------------------------------------------------------
    class DetailsModal extends Modal {
        onOpen() {
            const { contentEl, modalEl } = this;
            modalEl.addClass("task-details-modal");
            modalEl.style.width = "min(680px, 94vw)";
            this.titleEl.setText(`Task details: ${name}`);

            const n = k => (fm[k] === null || fm[k] === undefined || fm[k] === "" ? "–" : fm[k]);
            const stats = contentEl.createDiv({ cls: "task-details-stats" });
            Object.assign(stats.style, { color: "var(--text-muted)", fontSize: "var(--font-ui-small)", marginBottom: "var(--size-4-2)" });
            stats.setText(`Outstanding ${n("outstanding-tasks")} · Events ${n("events")} · Documents ${n("documents")} · Open ${n("days-open")} days · Last activity ${n("last-activity")}`);

            this.fields = {};
            for (const f of FIELDS) {
                const s = new Setting(contentEl).setName(f.label).setDesc(f.hint);
                s.settingEl.style.alignItems = "flex-start";
                s.infoEl.style.flex = "0 0 150px";
                s.controlEl.style.flex = "1 1 auto";
                s.controlEl.style.justifyContent = "stretch";
                s.controlEl.style.flexDirection = "column";
                s.controlEl.style.alignItems = "stretch";
                this.fields[f.key] = chipField(s.controlEl, f, asList(fm[f.key]));
                this.fields[f.key].input.addEventListener("keydown", e => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.save(); }
                });
            }

            new Setting(contentEl).setHeading().setName("Custom fields").setDesc("Details that matter for this task only");
            this.custom = customFields(contentEl.createDiv({ cls: "nb-cf" }), asList(fm[CUSTOM]).map(parseCustom));

            new Setting(contentEl)
                .addButton(b => b.setButtonText("Cancel").onClick(() => this.close()))
                .addButton(b => b.setButtonText("Save").setCta().onClick(() => this.save()));
            setTimeout(() => this.fields.stakeholders.input.focus(), 0);
        }

        async save() {
            const values = {};
            for (const f of FIELDS) values[f.key] = this.fields[f.key].get();
            values[CUSTOM] = this.custom.get();
            try {
                await app.fileManager.processFrontMatter(dashboard, front => {
                    for (const [k, v] of Object.entries(values)) {
                        if (k === CUSTOM && !v.length) delete front[k];
                        else front[k] = v;
                    }
                });
            } catch (error) {
                console.error("editTaskDetails", error);
                new Notice(`Couldn't save: ${error.message}`, 8000);
                return;
            }
            new Notice(`Saved details for ${name}`);
            this.close();
        }

        onClose() {
            popups.forEach(p => p.remove());
            this.contentEl.empty();
            this.onDone?.();
        }
    }

    await new Promise(resolve => {
        const modal = new DetailsModal(app);
        modal.onDone = resolve;
        modal.open();
    });
    return "";
}

module.exports = editTaskDetails;
