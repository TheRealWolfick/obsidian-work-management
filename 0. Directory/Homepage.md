---
aliases: []
created_on: 2026-12-01
cssclasses:
  - home-page
tags:
banner: "![[homepage-banner.jpg]]"
banner_y: 0.52667
---
```dataviewjs
await dv.view("90. Templater/Views/homepage", { part: "top" })
```

```dataviewjs
await dv.view("90. Templater/Views/homepage", { part: "incoming" })
```

## Outstanding tasks
```dataviewjs
await dv.view("90. Templater/Views/taskTable", { scope: "active", statuses: [" ", "/"] })
```
