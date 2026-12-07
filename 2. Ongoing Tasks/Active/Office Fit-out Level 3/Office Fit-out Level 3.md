---
title: Office Fit-out Level 3
type: Dashboard
created_on: 2026-10-20
stakeholders:
  - "[[Jordan Lee]]"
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
outstanding-tasks: 2
events: 1
documents: 0
days-open: 49
last-activity: 2026-12-02
days-since-activity: 6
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
