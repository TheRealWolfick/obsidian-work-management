//import moment from '.dev/types/moment';

/**
 * Moves a task from "2. Ongoing Tasks/Closed" back to "2. Ongoing Tasks/Active"
 * and rewrites any paths inside it. The logic is in moveOngoingTask.js.
 *
 * @param {import('templater-obsidian').TemplaterApi} tp
 */
async function reopenClosedTask(tp) {
    return await tp.user.moveOngoingTask(tp, "reopen");
}

module.exports = reopenClosedTask;
