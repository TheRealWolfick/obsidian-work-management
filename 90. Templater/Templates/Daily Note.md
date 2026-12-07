---
type: daily
date: <% tp.file.title %>
active-task:
active-meeting:
cssclasses:
  - daily-page
tags: []
---
```dataviewjs
await dv.view("90. Templater/Views/dailyNote")
```

## Capture
%% Type here during the day. Send items to the task or meeting in the route bar, or sort them later from the Homepage inbox. %%
- <% tp.file.cursor() %>

## Today
```dataviewjs
await dv.view("90. Templater/Views/dailyNote", { part: "today" })
```

## Sorted
%% Filled in automatically: a link for each item sent, and items marked done. %%
