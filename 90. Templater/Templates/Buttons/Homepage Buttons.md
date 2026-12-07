Buttons shown under **Notebook actions** on the homepage. They're listed in
`0. Directory/config.md` (`action::`, `action-2::`, `action-3::`). To add one,
copy a block, give it a new `^button-…` id and add that id to the config.

```button
name Create new active task
type command
action Templater: Insert Function Calls/createNewActiveTask
templater true
```
^button-create-new-active-task

```button
name Close active task
type command
action Templater: Insert Function Calls/closeActiveTask
templater true
```
^button-close-active-task

```button
name Reopen closed task
type command
action Templater: Insert Function Calls/reopenClosedTask
templater true
```
^button-reopen-closed-task

```button
name Add new contact
type command
action Templater: Insert Function Calls/addNewContact
templater true
```
^button-add-new-contact

```button
name Refresh task stats
type command
action Templater: Insert Function Calls/updateTaskStats
templater true
```
^button-refresh-task-stats
