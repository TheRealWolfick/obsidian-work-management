---
title: Chiller Replacement
type: Dashboard
created_on: 2026-09-14
stakeholders:
  - "[[Alex Chen]]"
  - "[[Priya Nair]]"
  - "[[Sam Rivera]]"
awaiting:
  - "[[Alex Chen]] – budget approval for stage 1"
purchase-orders:
  - PO 4500012345 – design fee (Coastline Engineering)
quotes:
  - "[[2. Ongoing Tasks/Active/Chiller Replacement/reference/Quotes/Coolserv chiller quote.txt|Coolserv chiller quote]]"
links:
  - https://example.com/projects/chiller-replacement
external-data:
  - "[[10. Processes/Procurement/Purchase Order Process|PO process]]"
  - "[[81. External Data/Assets/Asset Register.csv|Asset Register.csv]]"
  - 99. Reference/Standards/
custom-fields:
  - "Budget :: $480,000"
  - "Contract :: [[2. Ongoing Tasks/Active/Chiller Replacement/reference/Contracts/Head contract summary|Head contract]]"
  - "Shutdown window :: 2027-01-18 to 2027-01-22"
accepts-new-tasks: true
homepage: "[[Homepage]]"
cssclasses:
  - restrict-embeds-500
  - wide-page
tags:
outstanding-tasks: 4
events: 4
documents: 9
days-open: 85
last-activity: 2026-12-07
days-since-activity: 1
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

###### reference
```dataviewjs
await dv.view("90. Templater/Views/fileList", { folder: "./reference", cols: 3, depth: "all" })
```

## Related data
```dataviewjs
await dv.view("90. Templater/Views/relatedData")
```

## Actions
```dataviewjs
await dv.view("90. Templater/Views/taskTable", { scope: "task", statuses: [] })
```
