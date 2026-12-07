# Obsidian Work Management

An Obsidian vault for running your work as a set of **active tasks**: every piece of work gets one page that pulls together its events, actions, meeting notes, documents and related data. A **daily note** is the inbox: you capture through the day, then route each line to a task or a meeting with one click.

It uses a calm, minimal look called **Paper**, and almost everything is buttons and forms, so you rarely type properties or Dataview queries by hand.

![Homepage](docs/screenshots/homepage.svg)

> The screenshots are mock-ups drawn from the vault's own styles with the sample data. Real pages can differ slightly in spacing and layout.

---

## Contents

- [How it works](#how-it-works)
- [Install](#install)
- [The pages](#the-pages)
  - [Homepage](#homepage)
  - [Active task](#active-task)
  - [Daily note](#daily-note)
  - [Meeting](#meeting)
  - [Event](#event)
- [Everyday workflow](#everyday-workflow)
- [Reference: formats and properties](#reference-formats-and-properties)
- [Customising](#customising)
- [Troubleshooting](#troubleshooting)
- [What's in the repo](#whats-in-the-repo)

---

## How it works

```
Active task ──► Events ──► Actions (task lines)
     ▲             ▲            │
     │             │            └─ tagged with meeting groups: [meeting:: Capital Works]
     │             │
Meetings ── note:: Task: … lines show on the task page
     ▲
Daily note ── capture, then Send to task / Send to meeting
```

- **Active task**: a folder under `2. Ongoing Tasks/Active/`. Its page (the "task page") shows everything about the task. Closing a task moves the folder to `Closed`; reopening moves it back.
- **Event**: a dated note inside the task (`events/2026-12-07.md`). Events hold the task's notes and **actions** (checkbox lines). An action can carry a priority, a due date, one or more **meeting groups** and a **details** section.
- **Meeting**: a note in a meeting group folder (`3. Meetings/Capital Works/`). Meetings hold **notes only**. A line `note:: Chiller Replacement: …` also shows on that task's page. A meeting can be linked to several tasks.
- **Daily note**: one per day. Type freely under **Capture**, then send lines to the task or meeting shown in the route bar.

---

## Install

You need **Obsidian 1.9 or later** (for Bases), in light mode.

1. **Get the vault.** Download this repo (Code → Download ZIP) and unzip it, or clone it. Open the folder as a vault in Obsidian (*Open folder as vault*).
2. **Turn on community plugins.** Settings → Community plugins → Turn on community plugins.
3. **Install these plugins** (Browse, search, Install, then Enable):

   | Plugin | Used for |
   |---|---|
   | **Templater** | All the scripts, forms and buttons |
   | **Dataview** | Drawing the pages (homepage, task page, headers, tables) |
   | **Buttons** | The notebook action buttons on the homepage |
   | **Homepage** | Opening the homepage at startup |
   | **Banners** (optional) | The picture across the top of the homepage |

   Their settings are already in `.obsidian/plugins/…`, so once enabled they're set up: Templater's commands and startup scripts are registered, Dataview JavaScript is on, and the homepage opens in Reading view.
4. **Restart Obsidian.** The startup scripts (task statistics, Reading view for task pages, button icons, daily note cursor) start with Obsidian.
5. **Check the look.** Settings → Appearance should show Theme: *Default*, Base colour: *Light*, Accent colour `#2F6F6A`, and CSS snippets **paper** and **contact-modal** turned on.

Open **0. Directory/Homepage** if it didn't open by itself. Have a look around the sample task **Chiller Replacement**, then delete the sample content when you're ready (see [Starting fresh](#starting-fresh)).

---

## The pages

Each page is built for how you use it:

| Page | Mode | Layout |
|---|---|---|
| Homepage | Reading view, all buttons | Wide, several columns |
| Active task | Reading view, changes through buttons and forms | Wide, actions at the bottom |
| Daily note | Live preview, you type in Capture | One column |
| Meeting | Live preview, you type notes | One column |
| Event | Live preview, you type notes and actions | One column |

Task pages and the homepage open in Reading view by themselves. Press **Ctrl/Cmd+E** to edit; they return to Reading view the next time you open them.

### Homepage

![Homepage](docs/screenshots/homepage.svg)

- **Header**: *Today's note*, *Quick capture*, *New meeting*.
- **Active tasks**: every active task, with open actions and days since anything happened (amber after 14 days).
- **Quick links** and **Bases**: from `0. Directory/config.md`.
- **Notebook actions**: create, close and reopen tasks, add a contact, refresh task statistics.
- **Inbox** (lighter band): everything still under Capture in the last 14 days of daily notes, grouped by day. Send each line to a task, mark it done, open it or delete it, one at a time or in bulk.
- **This week's meetings** and **Waiting on others** (the *Awaiting* entries of every task).
- **Outstanding tasks**: open actions across all tasks, grouped by task. *Choose tasks…* hides tasks you don't want here; *↻ Refresh* redraws.

The homepage redraws itself when a task is created, closed or reopened.

### Active task

![Active task](docs/screenshots/task-page.svg)

From top to bottom:

1. **Header**: title, *New event*, *Event on a date…*, *Add action*, *New note*, *Edit details*, *Close task*.
2. **Numbers**: outstanding actions, events, documents, days open, last activity, days idle. Kept up to date automatically.
3. **Details**: stakeholders, purchase orders, awaiting, quotes, links, related meetings, plus any **custom fields** (see below).
4. **Events**: each event with its notes, newest first.
5. **Meeting notes** (lighter band): every `note:: <this task>: …` line from linked meetings.
6. **Reference Materials**: file lists drawn from the task's folders. Folders fold out, there's a filter box, and file names are coloured by type (PDF red, pictures purple, spreadsheets green, documents blue, emails amber, drawings cyan, notes teal). *Add file list*, *Edit file list*, and *Remove* on each list.
7. **Related data** (lighter band): files and whole folders from **10. Processes**, **99. Reference** and **81. External Data** that relate to the task. Search, sort, give an entry a display name (✎), remove it (✕).
8. **Actions**: every action in the task's events. Click a status or priority to change it, click the due date to set it in plain words, hover **Details** to read or write the details, **Edit** for the full form. *Filter…* shows only certain statuses or priorities.

**Edit action form**

![Edit action](docs/screenshots/action-form.svg)

Action text, status, priority, due date (`fri`, `+3d`, `next week`, `15/12`), meeting groups (tick as many as apply) and the name of its details section.

**Edit details** opens a form for stakeholders (suggests your contacts), awaiting, purchase orders, quotes and links, plus **custom fields**: a name, a type (*Text*, *File*, *Web*, *Money*) and a value, for details that matter to this task only (a budget, a contract, a portal link).

### Daily note

![Daily note](docs/screenshots/daily-note.svg)

- **Header**: previous / next day, and the **route bar**:
  - *Route to task*: where *Send to task* puts things (*Change* to pick another).
  - *Route to meeting*: where *Send to meeting* puts things.
  - *Send N to <task>*, *Send to <meeting>*, *New meeting*, *Quick capture*.
- **Capture**: type here. When the note opens, the cursor is already on an empty line.
- **Today**: what you've routed today, the day's meetings (*Route here* picks one), the day's events, and what's still waiting from earlier days.
- **Sorted**: a link for each item sent, kept for the record.

**Send to task** moves the selected lines to that task's event for the day (created if needed): notes become `note::` lines, checkboxes become actions, indented lines go with their parent.

**Send to meeting** adds notes to the meeting as `note:: <route task>: …`, so they also appear on the task page, and links the task to the meeting. Checkbox lines go to the task's event instead, tagged with the meeting's group, because meetings don't hold actions.

### Meeting

![Meeting](docs/screenshots/meeting.svg)

- **Header**: previous / next meeting in the group, date, attendees, linked tasks (with how many notes each has here), *Note for a task…* (starts a `note:: Task: ` line at the cursor), *Link task*, *Open linked tasks*, *New meeting*.
- **Open actions** for this meeting group: every open action, in any task, tagged with the group.
- **Notes**: type freely. Plain notes stay in the meeting; `note:: Task: …` lines also go to the task. Callouts and admonitions are styled to match.

*New meeting* always asks for the meeting group first (or makes a new group), then a title, type, date and linked tasks.

### Event

![Event](docs/screenshots/event.svg)

- **Header**: which task the event belongs to, its date, open actions, previous / next event, *Add action*, *Open task*.
- **Notes**, **Tasks** (the actions) and **Tasks Details** below, typed as normal.

An event made only of actions sent from a daily note is hidden from the task's events list until it gets a note. Any event with `skip: true` is hidden the same way.

---

## Everyday workflow

1. **Morning**: open the homepage, then *Today's note*. Check the route bar is pointing at the task you're mostly working on.
2. **During the day**: type everything under Capture. Use `- [ ]` for things to do. Send lines as you go, or leave them.
3. **In a meeting**: open the meeting (*New meeting* if it's new). Type notes; use *Note for a task…* for anything a task should keep.
4. **End of day / week**: clear the homepage inbox: send, mark done or delete each line.
5. **When work starts**: *Create new active task*. When it finishes: *Close active task* (it moves to Closed, links keep working).

---

## Reference: formats and properties

### Action lines (in an event's `## Tasks`)

```markdown
- [ ] Get pricing for both options [created:: 2026-12-03] [priority:: high] [due:: 2026-12-11] [meeting:: Capital Works, Maintenance] [details:: pricing]
```

| Status | Meaning |
|---|---|
| `[ ]` | Todo |
| `[/]` | In progress |
| `[x]` | Done (adds `[completion:: date]`) |
| `[-]` | Skipped |

Priority: `low`, `medium`, `high`, `extreme`. `details:: pricing` points to a `### pricing` heading under `## Tasks Details` in the same event.

### Meeting notes for a task

```markdown
note:: Chiller Replacement: Plant room: shutdown needs 3 weeks' notice
```

The task name must match the task page's `title` (normally the folder name). Anything between the task name and a second `:` (here "Plant room") is shown in grey as a topic.

### Task page properties

| Property | Set by | Notes |
|---|---|---|
| `stakeholders`, `awaiting`, `purchase-orders`, `quotes`, `links` | Edit details | Lists |
| `custom-fields` | Edit details | `Name :: value`, e.g. `Budget :: $480,000` |
| `external-data` | Add external data | Files as links, folders as `path/` |
| `outstanding-tasks`, `events`, `documents`, `days-open`, `last-activity`, `days-since-activity` | Automatic | Updated when anything in the task changes |
| `hidden-tasks` (on the homepage) | Choose tasks… | Tasks hidden from Outstanding tasks |

### Any note

`view: reading` or `view: editing` in a note's properties sets which mode it opens in.

---

## Customising

- **Homepage links and buttons**: edit `0. Directory/config.md`. `quick-link::` and `quick-link2::` take note paths; `action::`, `action-2::`, `action-3::` take Buttons ids defined in `90. Templater/Templates/Buttons/Homepage Buttons.md`.
- **Homepage banner**: the picture is `0. Directory/attachments/homepage-banner.jpg`, set by `banner:` in the homepage's properties (`banner_y` moves it up or down). Replace the file or point `banner:` at another picture.
- **Colours and look**: everything is in `.obsidian/snippets/paper.css`. The palette is at the top (`--paper-accent` and friends).
- **Folder colours** in the file explorer: section 15 of `paper.css`. Folders take the colour of their root folder by number; copy an "exact" line to give a root its own colour.
- **Folder names**: the scripts use the names in this repo (`1. Daily Notes`, `2. Ongoing Tasks`, `3. Meetings`, `80. Data Warehouse/Contacts`, …). If you rename one, search the `90. Templater` folder for the old name and replace it.
- **Related data sources**: the folders searched by *Add external data* are listed at the top of `90. Templater/Scripts/addExternalData.js`.

### Starting fresh

Delete the sample content and keep the structure:

- `2. Ongoing Tasks/Active/*` and `2. Ongoing Tasks/Closed/*`
- the meeting group folders in `3. Meetings/`
- the notes in `1. Daily Notes/`, `80. Data Warehouse/Contacts/`, `10. Processes/`, `81. External Data/`, `99. Reference/`

Keep `0. Directory/`, `90. Templater/` and `.obsidian/`. The `_About …` notes explain each folder and can be deleted too.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Pages show code blocks instead of content | Dataview isn't enabled, or *Enable JavaScript queries* is off (Settings → Dataview). |
| A button says "Register Function Calls/… under Template hotkeys" | Settings → Templater → Template hotkeys → add that file from `90. Templater/Templates/Function Calls/`. |
| Task numbers don't update / task pages open for editing | The startup templates aren't running: Settings → Templater → Startup templates should list `startupTaskStats` and `startupViewMode`. Restart Obsidian. |
| Homepage buttons (Create new active task…) don't appear | The Buttons plugin isn't enabled. |
| Everything looks like default Obsidian | Turn on the **paper** snippet (Settings → Appearance → CSS snippets) and use Light mode. |
| Meeting notes don't show on a task | The `note::` line must start with the task's title exactly, and the meeting must be linked to the task (*Link task*). |

---

## What's in the repo

```
.obsidian/
  snippets/paper.css            the whole look
  snippets/contact-modal.css    the New contact form
  plugins/*/data.json           settings for Templater, Dataview, Homepage
0. Directory/                   Homepage, config, Bases
1. Daily Notes/                 sample daily notes
2. Ongoing Tasks/Active|Closed/ sample tasks
3. Meetings/                    sample meeting groups
10. Processes/  80. Data Warehouse/  81. External Data/  99. Reference/
90. Templater/
  Scripts/                      Templater user scripts (forms and actions)
  Lib/                          shared code loaded by scripts and views
  Views/                        Dataview views that draw each page
  Templates/                    note templates, Function Calls, Buttons
docs/screenshots/               images for this README
```

## Licence

[MIT](LICENSE)
