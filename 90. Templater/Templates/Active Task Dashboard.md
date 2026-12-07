---
title: <% tp.file.folder(false) %>
type: Dashboard
created_on: <% tp.date.now("YYYY-MM-DD") %>
stakeholders: []
awaiting: []
purchase-orders: []
quotes: []
links: []
external-data: []
accepts-new-tasks: true
homepage: "[[Homepage]]"
cssclasses:
  - restrict-embeds-500
  - wide-page
tags:
outstanding-tasks: 0
events: 0
documents: 0
days-open: 0
last-activity:
days-since-activity:
---
```dataviewjs
await dv.view("90. Templater/Views/taskPage")
```

## Events
```dataviewjs
await dv.view("90. Templater/Views/taskEvents")
```

## Meeting notes
```dataviewjs
await dv.view("90. Templater/Views/meetingNotes")
```

## Reference Materials
```dataviewjs
await dv.view("90. Templater/Views/taskPage", { part: "reference" })
```

## Related data
```dataviewjs
await dv.view("90. Templater/Views/relatedData")
```

## Actions
```dataviewjs
await dv.view("90. Templater/Views/taskTable", { scope: "task", statuses: [] })
```
