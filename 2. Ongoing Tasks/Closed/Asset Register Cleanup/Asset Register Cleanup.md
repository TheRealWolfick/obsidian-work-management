---
title: Asset Register Cleanup
type: Dashboard
created_on: 2026-06-01
stakeholders: []
awaiting: []
purchase-orders: []
quotes: []
links: []
external-data: []
closed_on: 2026-10-31
accepts-new-tasks: true
homepage: "[[Homepage]]"
cssclasses:
  - restrict-embeds-500
  - wide-page
tags:
outstanding-tasks: 0
events: 1
documents: 0
days-open: 152
last-activity: 2026-10-31
days-since-activity: 38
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
