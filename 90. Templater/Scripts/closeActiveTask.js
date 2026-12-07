//import moment from '.dev/types/moment';

/**
 * Moves a task from "2. Ongoing Tasks/Active" to "2. Ongoing Tasks/Closed"
 * and rewrites any paths inside it. The logic is in moveOngoingTask.js.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function closeActiveTask(tp) {
    return await tp.user.moveOngoingTask(tp, "close");
}

module.exports = closeActiveTask;
