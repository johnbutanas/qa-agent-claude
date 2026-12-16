# Business Rules — AIM (AI Vick / FIT FOOD CALENDAR)

The authoritative list of what the product **allows, forbids, or enforces**. This is the agent's primary **bug-vs-intended oracle**: if observed behavior contradicts a rule here, it is a confirmed defect and the agent cites the rule ID. If a behavior is unusual but matches a rule, it is *not* a bug.

**Format per rule:**
- `Rule ID` — stable identifier (`BR-xx`) the agent cites in bug reports
- `Rule` — one atomic, testable statement
- `Applies to` — feature/flow it governs
- `On violation` — the expected user-facing behavior when the rule is enforced

---

| Rule ID | Rule | Applies to | On violation (expected behavior) |
|---------|------|-----------|----------------------------------|
| BR-01 | Meal recommendations are generated on an hourly schedule. Generation triggers only when the user has 3 or fewer days of remaining recommendations AND there are complete analyzed meal records within the last 7 days AND valid profile data. When triggered, 7 days of new recommendations are generated. | AIM-70 / meal_recommends / おすすめ取得処理 | No new recommendations are generated if any prerequisite is unmet (< last 7 days analyzed meals, invalid profile, or more than 3 days of recommendations remain). |
