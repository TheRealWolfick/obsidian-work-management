//import moment from '.dev/types/moment';

/**
 * Quick capture: add a line to today's daily note under "## Capture" from
 * anywhere, without opening the daily note. Creates today's note (from the
 * Daily Note template) if it doesn't exist yet.
 *
 * Form: the text, a Task switch, a Due date (typed naturally: fri, +3d,
 * 15/12…; typing one turns Task on) and a Priority.
 *   Enter            add and close
 *   "Add another"    add and clear the form for the next item
 *
 *   - [ ] Call Sam about the chillers [priority:: high] [due:: 2026-12-04]
 *   - Remember the BMS login moved
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function quickCapture(tp) {
    const DAILY_ROOT = "1. Daily Notes";
    const DAILY_TEMPLATE = "90. Templater/Templates/Daily Note.md";
    const CAPTURE_HEADING = "## Capture";
    const PRIORITIES = { "": "None", low: "Low", medium: "Medium", high: "High", extreme: "Extreme" };

    const { Modal, Notice, Setting } = tp.obsidian;
    const app = tp.app;
    const moment = window.moment;
    const today = moment().format("YYYY-MM-DD");
    const parseDateCore = await tp.user.parseDate(tp, null, { core: true });

    // ---- Writing to the daily note ------------------------------------------
    async function dailyNote() {
        const path = `${DAILY_ROOT}/${today}.md`;
        let file = app.vault.getFileByPath(path);
        if (file) return file;
        const template = app.vault.getFileByPath(DAILY_TEMPLATE);
        if (template) {
            try {
                await tp.file.create_new(template, today, false, DAILY_ROOT);
            } catch (error) {
                console.error("quickCapture: daily note template failed", error);
            }
            file = app.vault.getFileByPath(path);
        }
        if (!file) file = await app.vault.create(path, `# ${today}\n${CAPTURE_HEADING}\n- \n`);
        return file;
    }

    async function addLine(line) {
        const file = await dailyNote();
        await app.vault.process(file, data => {
            const lines = data.split("\n");
            const start = lines.findIndex(l => l.trim() === CAPTURE_HEADING);
            if (start === -1) {
                while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
                return [...lines, "", CAPTURE_HEADING, line, ""].join("\n");
            }
            let end = lines.findIndex((l, i) => i > start && /^#{1,2}\s/.test(l));
            if (end === -1) end = lines.length;
            // Reuse the empty "- " placeholder if there is one
            const empty = lines.findIndex((l, i) => i > start && i < end && /^\s*[-*+]\s*$/.test(l));
            if (empty !== -1) {
                lines[empty] = line;
            } else {
                let at = end;
                while (at > start + 1 && !lines[at - 1].trim()) at--;
                lines.splice(at, 0, line);
            }
            return lines.join("\n");
        });
    }

    // ---- The form -----------------------------------------------------------
    class CaptureModal extends Modal {
        onOpen() {
            const { contentEl, modalEl } = this;
            modalEl.addClass("qc-modal");
            modalEl.style.width = "min(560px, 94vw)";
            this.titleEl.setText("Quick capture");
            this.state = { text: "", task: false, due: "", priority: "" };

            const row = (setting, labelWidth = "90px") => {
                setting.settingEl.style.alignItems = "flex-start";
                setting.infoEl.style.flex = `0 0 ${labelWidth}`;
                setting.infoEl.style.paddingTop = "6px";
                setting.controlEl.style.flex = "1 1 auto";
                setting.controlEl.style.justifyContent = "flex-start";
                return setting;
            };

            row(new Setting(contentEl).setName("Capture")).addText(t => {
                this.textEl = t.inputEl;
                t.inputEl.style.width = "100%";
                t.setPlaceholder("What's on your mind?");
                t.inputEl.addEventListener("keydown", e => this.onKey(e));
            });

            row(new Setting(contentEl).setName("Task")).addToggle(t => {
                this.taskToggle = t;
                t.onChange(v => { this.state.task = v; this.refresh(); });
            });

            const dueSetting = row(new Setting(contentEl).setName("Due"));
            dueSetting.addText(t => {
                this.dueEl = t.inputEl;
                t.inputEl.style.width = "100%";
                t.setPlaceholder("fri, +3d, next week, 15/12 (optional)");
                t.inputEl.addEventListener("input", () => {
                    if (t.inputEl.value.trim() && !this.state.task) this.taskToggle.setValue(true);
                    this.refresh();
                });
                t.inputEl.addEventListener("keydown", e => this.onKey(e));
            });
            dueSetting.controlEl.style.flexDirection = "column";
            dueSetting.controlEl.style.alignItems = "stretch";
            this.dueHint = dueSetting.controlEl.createDiv({ cls: "qc-hint" });
            Object.assign(this.dueHint.style, { fontSize: "var(--font-ui-smaller)", marginTop: "4px", minHeight: "1.2em" });
            this.dueSetting = dueSetting;

            this.prioritySetting = row(new Setting(contentEl).setName("Priority")).addDropdown(d => {
                this.priorityDropdown = d;
                for (const [value, label] of Object.entries(PRIORITIES)) d.addOption(value, label);
                d.onChange(v => (this.state.priority = v));
            });

            new Setting(contentEl)
                .setClass("qc-buttons")
                .addButton(b => b.setButtonText("Add another").onClick(() => this.save(true)))
                .addButton(b => b.setButtonText("Add").setCta().onClick(() => this.save(false)));

            this.refresh();
            setTimeout(() => this.textEl.focus(), 0);
        }

        onKey(e) {
            if (e.key === "Enter" && !e.isComposing) {
                e.preventDefault();
                this.save(e.ctrlKey || e.metaKey);
            }
        }

        parsedDue() {
            const v = this.dueEl.value.trim();
            if (!v) return { ok: true, iso: "" };
            const d = parseDateCore(moment, v, { prefer: "future" });
            return d ? { ok: true, iso: d.format("YYYY-MM-DD"), label: d.format("ddd D MMM YYYY") } : { ok: false };
        }

        refresh() {
            const due = this.parsedDue();
            this.dueHint.setText(this.dueEl.value.trim() ? (due.ok ? `→ ${due.label}` : "Not a date I recognise") : "");
            this.dueHint.toggleClass("mod-warning", !due.ok);
            this.dueHint.style.color = due.ok ? "var(--text-muted)" : "var(--text-error)";
            // Priority only applies to tasks
            this.prioritySetting.settingEl.style.opacity = this.state.task ? "1" : "0.45";
            this.priorityDropdown.setDisabled(!this.state.task);
        }

        async save(keepOpen) {
            const text = this.textEl.value.trim();
            if (!text) { this.textEl.focus(); return; }
            const due = this.parsedDue();
            if (!due.ok) { this.dueEl.focus(); return; }

            let line;
            if (this.state.task) {
                const fields = [];
                if (this.state.priority) fields.push(`[priority:: ${this.state.priority}]`);
                if (due.iso) fields.push(`[due:: ${due.iso}]`);
                line = `- [ ] ${text}${fields.length ? " " + fields.join(" ") : ""}`;
            } else {
                line = `- ${text}`;
            }

            try {
                await addLine(line);
            } catch (error) {
                console.error("quickCapture", error);
                new Notice(`Couldn't add to today's note: ${error.message}`, 8000);
                return;
            }
            new Notice(`Captured to ${today}`);

            if (keepOpen) {
                this.textEl.value = "";
                this.dueEl.value = "";
                this.taskToggle.setValue(false);
                this.priorityDropdown.setValue("");
                this.state.priority = "";
                this.refresh();
                this.textEl.focus();
            } else {
                this.close();
            }
        }

        onClose() {
            this.contentEl.empty();
            this.onDone?.();
        }
    }

    await new Promise(resolve => {
        const modal = new CaptureModal(app);
        modal.onDone = resolve;
        modal.open();
    });
    return "";
}

module.exports = quickCapture;
