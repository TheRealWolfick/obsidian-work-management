# Obsidian Work Management

A ready-to-use Obsidian vault for keeping track of your work. Each piece of work is an **active task** with one page that pulls together its notes, actions, meetings and documents. You jot things down in a **daily note** through the day, then send each line to the right task or meeting with a click.

![Homepage](docs/screenshots/homepage.svg)

> Screenshots are mock-ups made from the vault's own styles and sample data.

## What's what

| Page | What it's for |
|---|---|
| **Homepage** | Your starting point: every active task, the inbox of things not yet sorted, this week's meetings, and all open actions. |
| **Active task** | One page per piece of work. Shows its details, notes by date, meeting notes, files and its actions. |
| **Event** | A dated note inside a task, such as a site visit or a phone call. It holds that day's notes and any actions that came out of it. |
| **Action** | A to-do inside an event, with a status (Todo, In progress, Done, Skipped), priority, due date and the meeting groups it belongs to. |
| **Meeting** | Notes from a meeting, kept in a meeting group (such as "Capital Works"). One meeting can cover several tasks. |
| **Daily note** | Your scratch pad for the day, where you capture everything before sending it on. |

**Action lists** show the same actions in three places:

- **Task page**: that task's actions. Filter by status or priority, and click to change status, priority or due date.
- **Homepage, Outstanding tasks**: open actions across all tasks, grouped by task. **Choose tasks…** hides the ones you don't need.
- **Meeting**: open actions tagged with that meeting's group, so you can run through them in the meeting.

## Install

1. Download this repo (**Code → Download ZIP**), unzip it, and open the folder in Obsidian with **Open folder as vault**.
2. Turn on community plugins, then install and enable **Templater**, **Dataview**, **Buttons** and **Homepage** (plus **Banners** for the homepage picture).
3. Restart Obsidian.

The settings are already included, so the homepage opens and everything works after the restart. Look around the sample task **Chiller Replacement**, then delete the sample notes when you're ready.

## How it works

### 1. Capture in your daily note

Click **Today's note** on the homepage and type under **Capture**. The cursor is already waiting there. Use `- [ ]` for things to do and plain bullets for notes.

![Daily note](docs/screenshots/daily-note.svg)

The **route bar** at the top shows where things will go: a task and, if you're in one, a meeting. Click **Change** to pick another.

### 2. Send it to a task

Click **Send to task**, pick the lines, and they move to that task's notes for the day. Things to do become actions. Anything you don't send waits in the **Inbox** on the homepage, so you can sort it later.

### 3. Send it to a meeting

Click **Send to meeting** to add notes to the meeting. They're also shown on the task's page, so meeting notes never get lost. In a meeting note itself, **Note for a task…** does the same as you type.

![Meeting](docs/screenshots/meeting.svg)

### 4. See everything on the task page

Each task page has its key details, notes by date, meeting notes, files and related documents, with the **actions** at the bottom. Click a status or priority to change it, or **Edit** to change anything else.

![Task page](docs/screenshots/task-page.svg)

When the work starts, click **Create new active task** on the homepage. When it's finished, click **Close active task**.

## Good to know

- The homepage and task pages are all buttons; you type in daily notes, meetings and task notes.
- Due dates can be typed in plain words: `fri`, `+3d`, `next week`, `15/12`.
- **Edit details** on a task page lets you add your own fields, such as a budget or a contract link.
- To change the homepage links and buttons, edit `0. Directory/config.md`. The look is all in `.obsidian/snippets/paper.css`.
- If a page shows code instead of content, check that Dataview is enabled with JavaScript queries turned on.

## Licence

[MIT](LICENSE)
