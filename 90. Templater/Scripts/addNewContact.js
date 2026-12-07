//import moment from '.dev/types/moment';

/**
 * Add a contact through one form (modal) instead of a prompt per field.
 *
 * Creates 80. Data Warehouse/Contacts/<Name>.md with the same frontmatter and
 * body as the old Contact template, then opens it. Nothing is created if you
 * cancel, so the old "SomeContact" clean-up isn't needed.
 *
 * - Name is required and must not match an existing contact.
 * - Company and Personal assistant suggest existing values as you type.
 * - Mobile and Role accept several values separated by "," or "/"
 *   (stored as lists, as before).
 * - Enter in any field saves; Escape cancels.
 *
 * Uses Obsidian's own settings-row layout, so it looks right without any CSS.
 * .obsidian/snippets/contact-modal.css adds width, spacing and error styling
 * (enable it in Settings -> Appearance -> CSS snippets).
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function addNewContact(tp) {
    const CONTACTS_FOLDER = "80. Data Warehouse/Contacts";
    const { Modal, Notice, Setting } = tp.obsidian;
    const app = tp.app;

    // Existing contacts: for duplicate checks and suggestions
    const contactFiles = app.vault.getMarkdownFiles().filter(f => f.path.startsWith(CONTACTS_FOLDER + "/"));
    const existingNames = new Set(contactFiles.map(f => f.basename.toLowerCase()));
    const companies = [...new Set(contactFiles
        .map(f => app.metadataCache.getFileCache(f)?.frontmatter?.company)
        .filter(c => typeof c === "string" && c.trim())
        .map(c => c.trim()))].sort((a, b) => a.localeCompare(b));
    const people = contactFiles.map(f => f.basename).sort((a, b) => a.localeCompare(b));

    // Fields, grouped into sections
    const SECTIONS = [
        { title: "Details", fields: [
            { key: "name", label: "Name", required: true, placeholder: "First Last" },
            { key: "company", label: "Company", list: "companies", placeholder: "Start typing to see existing companies" },
            { key: "department", label: "Department" },
            { key: "role", label: "Role", multi: true, placeholder: "Several? Separate with , or /" },
        ] },
        { title: "Contact", fields: [
            { key: "email", label: "Email", placeholder: "name@example.com" },
            { key: "mobile", label: "Mobile", multi: true, placeholder: "Several? Separate with , or /" },
            { key: "landline", label: "Landline" },
            { key: "ext", label: "Extension" },
            { key: "pager", label: "Pager" },
        ] },
        { title: "Other", fields: [
            { key: "personal-assistant", label: "Personal assistant", list: "people", placeholder: "An existing contact (optional)" },
        ] },
    ];
    const FIELDS = SECTIONS.flatMap(s => s.fields);

    const sanitize = s => s.replace(/[<>:"/\\|?*#^\[\]]/g, "").replace(/\s+/g, " ").trim();

    class ContactModal extends Modal {
        constructor(onDone) {
            super(app);
            this.onDone = onDone;
            this.inputs = {};
            this.errors = {};
            this.submitted = false;
        }

        onOpen() {
            const { contentEl, modalEl } = this;
            modalEl.addClass("contact-modal");
            modalEl.style.width = "min(600px, 94vw)";
            this.titleEl.setText("New contact");

            // Suggestion lists for Company and Personal assistant
            for (const [id, values] of Object.entries({ companies, people })) {
                const dl = contentEl.createEl("datalist", { attr: { id: `contact-modal-${id}` } });
                values.forEach(v => dl.createEl("option", { attr: { value: v } }));
            }

            for (const section of SECTIONS) {
                new Setting(contentEl).setName(section.title).setHeading();
                for (const f of section.fields) {
                    const setting = new Setting(contentEl).setName(f.label + (f.required ? " *" : ""));
                    setting.settingEl.addClass("contact-modal-field");
                    // Layout set here so it works even if the CSS snippet isn't loaded:
                    // fixed label column, input takes the rest of the row
                    setting.settingEl.style.alignItems = "flex-start";
                    setting.infoEl.style.flex = "0 0 140px";
                    setting.infoEl.style.paddingTop = "6px";
                    setting.controlEl.style.flex = "1 1 auto";
                    setting.controlEl.style.justifyContent = "stretch";
                    setting.addText(text => {
                        text.setPlaceholder(f.placeholder || "");
                        const input = text.inputEl;
                        input.setAttr("autocomplete", "off");
                        input.setAttr("spellcheck", "false");
                        input.style.width = "100%";
                        if (f.list) input.setAttr("list", `contact-modal-${f.list}`);
                        input.addEventListener("input", () => this.clearError(f.key));
                        input.addEventListener("keydown", e => {
                            if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); this.save(); }
                        });
                        this.inputs[f.key] = input;
                    });
                    this.errors[f.key] = setting.descEl.createSpan({ cls: "contact-modal-error mod-warning" });
                }
            }

            new Setting(contentEl)
                .setClass("contact-modal-buttons")
                .addButton(b => b.setButtonText("Cancel").onClick(() => this.close()))
                .addButton(b => b.setButtonText("Create contact").setCta().onClick(() => this.save()));

            setTimeout(() => this.inputs.name.focus(), 0);
        }

        showError(key, message) {
            this.inputs[key].addClass("is-invalid");
            this.errors[key].setText(message);
        }

        clearError(key) {
            this.inputs[key].removeClass("is-invalid");
            this.errors[key].setText("");
        }

        save() {
            const values = {};
            for (const f of FIELDS) values[f.key] = this.inputs[f.key].value.trim();

            let ok = true;
            const name = sanitize(values.name);
            if (!name) { this.showError("name", "Name is required"); ok = false; }
            else if (existingNames.has(name.toLowerCase())) { this.showError("name", "A contact with this name already exists"); ok = false; }
            if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) { this.showError("email", "This doesn't look like an email address"); ok = false; }
            if (!ok) {
                const firstBad = FIELDS.find(f => this.inputs[f.key].hasClass("is-invalid"));
                if (firstBad) this.inputs[firstBad.key].focus();
                return;
            }

            values.name = name;
            this.submitted = true;
            this.close();
            this.onDone(values);
        }

        onClose() {
            this.contentEl.empty();
            if (!this.submitted) this.onDone(null);
        }
    }

    const values = await new Promise(resolve => new ContactModal(resolve).open());
    if (!values) return "";

    const splitList = s => (s ? s.split(/[,/]/).map(v => v.trim()).filter(Boolean) : []);
    const fm = {
        type: "contact",
        "date-created": tp.date.now("YYYY-MM-DD"),
        name: values.name,
        company: values.company,
        department: values.department,
        pager: values.pager,
        landline: values.landline,
        ext: values.ext,
        mobile: splitList(values.mobile),
        role: splitList(values.role),
        email: values.email,
    };
    if (values["personal-assistant"]) {
        const pa = values["personal-assistant"].replace(/^\[\[|\]\]$/g, "");
        fm["personal-assistant"] = `[[${pa}]]`;
    }

    const join = v => (Array.isArray(v) ? v.join(", ") : v);
    const body = [
        `# ${values.name}`,
        "",
        `**Company:** ${values.company}`,
        `**Department:** ${values.department}`,
        `**Role:** ${join(fm.role)}`,
        "",
        "## Contact Information",
        "",
        `- **Email:** ${values.email}`,
        `- **Mobile:** ${join(fm.mobile)}`,
        `- **Landline:** ${values.landline}`,
        `- **Extension:** ${values.ext}`,
        `- **Pager:** ${values.pager}`,
        "",
        "## Notes",
        "",
    ].join("\n");

    if (!app.vault.getFolderByPath(CONTACTS_FOLDER)) await app.vault.createFolder(CONTACTS_FOLDER);
    // Create with the body first (so on-create file templates leave it alone), then add the frontmatter
    const file = await app.vault.create(`${CONTACTS_FOLDER}/${values.name}.md`, body);
    await app.fileManager.processFrontMatter(file, front => {
        for (const [k, v] of Object.entries(fm)) front[k] = v === "" ? null : v;
    });

    await app.workspace.getLeaf("tab").openFile(file);
    new Notice(`Created contact: ${values.name}`);
    return "";
}

module.exports = addNewContact;
