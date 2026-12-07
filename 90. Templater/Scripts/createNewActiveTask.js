//import moment from '.dev/types/moment'; 

/**
 * 
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function createNewActiveTask(tp) {
    function mapTasks(t) {
        return t.children.map(c => {
            if (!Object.hasOwn(c, "basename")) {
                return c.name
            }
        })
    }

    // Get ongoing tasks for new event to be added to
    let active_tasks_folder = "2. Ongoing Tasks/Active";
    let template = tp.file.find_tfile("90. Templater/Templates/Active Task Dashboard.md")
    if (!template) {
        new tp.obsidian.Notice("Could not find template for dashboard file. Cannot proceed");
        return null;
    }
    let title = null;

    let active_tfolder = await tp.app.vault.getFolderByPath(active_tasks_folder);
    let active_tasks = active_tfolder && active_tfolder.children.length > 0 ? mapTasks(active_tfolder).sort() : null;

    title = await tp.system.prompt(`Name of new active task to track`);
	// If already exists or invalid name, cancel
    if (!title || title.length < 1) {
        new tp.obsidian.Notice("Active task must have a name");
        return null;
    }
    if (active_tasks.indexOf(title) >= 0) {
        new tp.obsidian.Notice("This active task already exists");
        return null;
    }

    // Create new directories and dashboard file
    await tp.app.vault.createFolder(`${active_tasks_folder}/${title}`);
    await tp.app.vault.createFolder(`${active_tasks_folder}/${title}/attachments`);
    await tp.app.vault.createFolder(`${active_tasks_folder}/${title}/reference`);
    await tp.app.vault.createFolder(`${active_tasks_folder}/${title}/events`);
    await tp.file.create_new(template, title, true, `${active_tasks_folder}/${title}`);

    return
}

module.exports = createNewActiveTask;