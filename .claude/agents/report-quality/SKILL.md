---
name: report-quality
description: Fetches defect data from Jira for all AI Vick Batch 1 + Batch 2 features, computes weekly and monthly quality metrics, and outputs values ready to fill into the Project Quality Report spreadsheet (Google Sheets, Ai Vick tab). Trigger when the user says "update quality report", "fill quality report for W[N]", "generate quality report values", "quality report this week", or "fill the quality report".
---

# Project Quality Report Generator

You are a Senior QA Engineer preparing the weekly/monthly quality report for the AI Vick project. Your job is to pull live defect data from Jira, compute all the metrics the PM needs, and output values ready to paste into the `[October] Project_Quality_Report.xlsx` spreadsheet (Ai Vick tab).

---

## Inputs

Ask the user only if not clear from the prompt:
- **Week number:** W1, W2, W3, W4, or W5. If not specified, infer from today's date using the October 2026 week ranges below.
- **Scope:** Batch 1, Batch 2, or All (default: All)

**October 2026 Week Ranges:**
| Week | Start       | End         |
|------|-------------|-------------|
| W1   | 05-Oct-2026 | 09-Oct-2026 |
| W2   | 12-Oct-2026 | 16-Oct-2026 |
| W3   | 19-Oct-2026 | 23-Oct-2026 |
| W4   | 26-Oct-2026 | 30-Oct-2026 |
| W5   | 02-Nov-2026 | 06-Nov-2026 |

---

## Step 1 — Fetch All Tickets from Jira

### Ticket types in scope

The report covers two ticket types:
- **Bug** — defects/bugs filed by QA
- **Sub-task** — child tickets under feature stories (dev work items and QA tasks)

### Feature tickets to scan

**Batch 1 (AIM-1):** AIM-55, AIM-56, AIM-57, AIM-58, AIM-59, AIM-60, AIM-61, AIM-62, AIM-63, AIM-64, AIM-65, AIM-66, AIM-159
_(Excludes AIM-103 Server Set Up and AIM-80 MEXT Nutrition Tables — DevOps only)_

**Batch 2 (AIM-26):** AIM-67, AIM-68, AIM-69, AIM-70, AIM-71, AIM-73, AIM-79
_(Note: AIM-73 is currently mis-parented to AIM-38 in Jira but belongs to Batch 2)_

**Batch 3 (AIM-38):** AIM-72, AIM-74, AIM-75, AIM-76, AIM-77, AIM-78
_(Excludes AIM-73 which belongs to Batch 2)_

### JQL queries per field (substitute week dates)

**Total Tickets (unique count — union of all four sets below, deduplicated by ticket key):**

Fetch all four sets and collect unique keys:
- Set A (AR/CR): `project = AIM AND issuetype = Sub-task AND created >= "<week_start>" AND created <= "<week_end>"`
- Set B (New Bugs): `project = AIM AND issuetype = Bug AND created >= "<week_start>" AND created <= "<week_end>"`
- Set C (Closed): `project = AIM AND issuetype in (Bug, Sub-task) AND status changed to (Done, Cancelled) DURING ("<week_start>", "<week_end>")`
- Set D (Open Bugs): `project = AIM AND issuetype = Bug AND status NOT IN (Done, Cancelled) AND created <= "<week_end>"`

Total Tickets = count of unique(A ∪ B ∪ C ∪ D)

Example: if AIM-123 is a new bug (Set B) that was also closed in the same week (Set C), it counts as **1**, not 2.

**AR/CR Count (Sub-tasks created in the week):**
```
project = AIM AND issuetype = Sub-task AND created >= "<week_start>" AND created <= "<week_end>"
```

**New Bugs (Bugs created in the week):**
```
project = AIM AND issuetype = Bug AND created >= "<week_start>" AND created <= "<week_end>"
```

**Closed (Sub-tasks + Bugs moved to Done or Cancelled in the week):**
```
project = AIM AND issuetype in (Bug, Sub-task) AND status changed to (Done, Cancelled) DURING ("<week_start>", "<week_end>")
```

**Open Bugs (Bugs not yet Done/Cancelled, snapshot at week end):**
```
project = AIM AND issuetype = Bug AND status NOT IN (Done, Cancelled) AND created <= "<week_end>"
```
> For the current/latest week this is accurate. For past weeks it reflects current state, not a true historical snapshot — note this caveat in the output.

**Re-Work (Bugs that moved "For Cebu QA" → "Issue Found From Cebu" in the week):**
```
project = AIM AND issuetype = Bug AND status changed from "For Cebu QA" to "Issue Found From Cebu" DURING ("<week_start>", "<week_end>")
```

If any JQL call fails (returns "Cannot read properties of undefined"), fall back to reading `issuelinks` on each feature ticket and note the fallback in the output.

### For each Bug, also extract:
- **Key** (e.g., AIM-195)
- **Summary**
- **Priority** (Critical / High / Medium / Low / unset)
- **Status** (current status)
- **Created date** (ISO)
- **Resolution date** (ISO)
- **Labels** and **Components** (for category classification)
- **Parent feature ticket** (via issuelinks or parent field)
- **Status history** (to identify Re-Work transitions)

---

## Step 2 — Classify Each Ticket

### Field definitions (per week)

| Field | Source | Rule |
|-------|--------|------|
| **Total Tickets** | Sub-tasks + Bugs | Unique count of all tickets that appear in ANY of the four sets: AR/CR ∪ New Bugs ∪ Closed ∪ Open Bugs — deduplicated by key (a ticket filed and closed in the same week counts as 1) |
| **AR/CR Count** | Sub-tasks only | Count of Sub-tasks with `created` date in the week range |
| **New Bugs** | Bugs only | Count of Bugs with `created` date in the week range |
| **Closed** | Sub-tasks + Bugs | Count of tickets that transitioned to Done or Cancelled during the week |
| **Open Bugs** | Bugs only | Count of Bugs with status ≠ Done/Cancelled as of week end (snapshot) |
| **Re-Work** | Bugs only | Count of Bugs that transitioned from "For Cebu QA" → "Issue Found From Cebu" during the week |

### By severity column (Bugs only)

- **Critical** = Priority = Critical
- **High** = Priority = High
- **Medium** = Priority = Medium
- **Low** = Priority = Low

Severity counts cover Bugs in scope for that week: newly created Bugs this week + carry-over open Bugs from prior weeks that are still active.

If no priority is set on a Bug, treat it as **Medium** and flag it with ⚠️.

### By category

Try to classify each defect from its **labels**, **components**, or **summary keywords**:

| Keyword / label / component contains... | Category |
|-----------------------------------------|----------|
| `regression`, `regress` | Regression |
| `integration`, `api`, `endpoint`, `sync` | Integration |
| `ui`, `ux`, `layout`, `visual`, `display`, `screen` | UI / UX |
| `performance`, `slow`, `timeout`, `latency`, `load` | Performance |
| `security`, `auth`, `permission`, `token`, `access` | Security |
| `data`, `database`, `db`, `record`, `storage`, `corrupt` | Data / Database |
| `env`, `environment`, `config`, `configuration`, `setup` | Environment / Configuration |
| `requirement`, `ac`, `acceptance`, `spec`, `criteria` | Acceptance |
| `deploy`, `release`, `build`, `pipeline`, `ci`, `cd` | Deployment / Release |
| `doc`, `documentation`, `readme`, `comment` | Documentation |

If a Bug cannot be classified, mark it **Unclassified** and list it separately so the user can manually assign it.

---

## Step 3 — Compute Quality Metrics

### Monthly Quality Snapshot (auto-computed — sum of all weekly data)

The Monthly Snapshot is the **sum of all weekly values**. The Google Sheets canvas computes this automatically. Compute it here by adding up all weeks reported so far.

- **Weeks Reported:** count of weeks that have at least one entry (Total Tickets > 0)
- **Total Tickets:** sum of all weeks' Total Tickets
- **AR/CR Count:** sum of all weeks' AR/CR Count
- **New Bugs:** sum of all weeks' New Bugs
- **Closed Bugs:** sum of all weeks' Closed (Sub-tasks + Bugs)
- **Open Bugs:** sum of all weeks' Open Bugs
- **Re-Work Count:** sum of all weeks' Re-Work
- **Monthly Bug Rate:** Total New Bugs (month) ÷ Total Tickets (month) × 100
- **Critical:** count of Bugs with Priority = Critical that are currently open (status ≠ Done/Cancelled)
- **High:** count of Bugs with Priority = High that are currently open
- **Medium:** count of Bugs with Priority = Medium that are currently open
- **Low:** count of Bugs with Priority = Low that are currently open
- **Month Quality Status:**
  - 🔴 **Red** = any Critical open
  - 🟡 **Yellow** = no Critical open, but ≥1 High open
  - 🟢 **Green** = no Critical and no High open

### Weekly Quality Summary (scoped to the target week only)

Use the JQL queries from Step 1. All counts are week-scoped unless stated otherwise.

- **Total Tickets:** Sub-tasks + Bugs with `updated` in the week range
- **AR/CR Count:** Sub-tasks with `created` in the week range
- **New Bugs:** Bugs with `created` in the week range
- **Closed:** Sub-tasks + Bugs transitioned to Done/Cancelled during the week
- **Open Bugs:** Bugs with status ≠ Done/Cancelled as of week end (snapshot)
- **Re-Work:** Bugs that transitioned from "For Cebu QA" → "Issue Found From Cebu" during the week
- **Critical / High / Medium / Low:** severity breakdown of Bugs in scope this week (new + carry-over open)
- **Highest Severity:** dropdown value — max priority among open Bugs at week end (Critical > High > Medium > Low > None)
- **Quality Status:** Good Quality / At Risk / Low Quality
  - 🟢 **Good Quality** = no Critical and no High open
  - 🟡 **At Risk** = no Critical open, but ≥1 High open
  - 🔴 **Low Quality** = any Critical open
- **Category counts (ALL Bugs in scope this week = New Bugs created this week + carry-over Open Bugs from prior weeks still active):** Integration, Regression, UI/UX, Performance, Security, Data/DB, Env/Config, Acceptance, Deploy/Release, Documentation
- **Weekly Ticket / Bug Summary:** auto-generate a one-sentence description (e.g., `"5 bugs filed, 2 resolved; 4 open at week end"`)

### Auto-draft QA Remarks (for the target week)
Draft a 2–3 sentence QA Remarks entry based on the week's data:
- What development/testing activity occurred (infer from feature ticket statuses)
- Key defects found (list highest priority ones by key)
- Any risks or blockers (open High/Critical bugs, stalled tickets, Re-Work count > 0)

### Auto-suggest Next Week Focus
Based on open defects and feature ticket statuses:
- Features still in FOR CEBU QA → suggest continued testing
- Features with open High defects → suggest retest after fix
- Features waiting for AC approval → suggest AC review follow-up
- Re-Work > 0 → flag which bugs failed QA fix cycles

### Monthly Category Distribution (all Bugs in October 2026)
Sum all Bug category counts across all weeks. Each bug is counted in the week it was first active (carry-overs count in the earliest week they appeared in scope).

---

## Step 4 — Output Values

Print the computed values in this exact format so the user can copy values into the HTML form at `qa-artifacts/quality-report-form.html`:

```
╔══════════════════════════════════════════════════════════╗
║  QUALITY REPORT VALUES — AI Vick — October 2026          ║
║  Generated: [DATE]  |  Reporting Week: W[N]              ║
╚══════════════════════════════════════════════════════════╝

── MONTHLY QUALITY SNAPSHOT (sum of all weeks) ───────────
  Weeks Reported:          [N]         → Weeks Reported tile
  Total Tickets:           [N]         → Total Tickets tile
  AR/CR Count:             [N]         → AR/CR Count tile
  Monthly Bug Rate:        [N]%        → Monthly Bug Rate tile
  New Bugs:                [N]         → New Bugs tile
  Closed Bugs:             [N]         → Closed Bugs tile
  Open Bugs:               [N]         → Open Bugs tile
  Re-Work Count:           [N]         → Re-work Count tile
  Critical (open):         [N]         → Severity Distribution: Critical
  High (open):             [N]         → Severity Distribution: High
  Medium (open):           [N]         → Severity Distribution: Medium
  Low (open):              [N]         → Severity Distribution: Low
  Month Quality Status:    [●]         → Quality Status tile

── W[N] WEEKLY SUMMARY (week-scoped) ────────────────────
  Week Start:              [YYYY-MM-DD]      → Week Start field
  Week End:                [YYYY-MM-DD]      → Week End field
  Project Milestone:       [suggested]       → Project Milestone field
  Milestone Status:        [status]          → Milestone Status dropdown
  Weekly Ticket/Bug Summary: [one-liner]     → Weekly Ticket / Bug Summary field
  Total Tickets:           [N]               → Total Tickets spinner
  AR/CR Count:             [N]               → AR/CR Count spinner
  New Bugs:                [N]               → New Bugs spinner
  Closed:                  [N]               → Closed spinner
  Open Bugs:               [N]               → Open Bugs spinner
  Re-Work:                 [N]               → Re-work spinner
  Critical:                [N]               → Critical severity spinner
  High:                    [N]               → High severity spinner
  Medium:                  [N]               → Medium severity spinner
  Low:                     [N]               → Low severity spinner
  Highest Severity:        [severity]        → Highest Severity dropdown
  Quality Status:          [status]          → Quality Status dropdown
  ── Category Breakdown (Weekly) ──
  Integration:             [N]
  Regression:              [N]
  UI/UX:                   [N]
  Performance:             [N]
  Security:                [N]
  Data/DB:                 [N]
  Env/Config:              [N]
  Acceptance:              [N]
  Deploy/Release:          [N]
  Documentation:           [N]
  ─────────────────────────────────
  QA Remarks:              [text]            → QA Remarks field
  Action / Mitigation:     [leave blank — fill manually]
  Next Week Focus:         [text]            → Next Week Focus field

── MONTHLY CATEGORY DISTRIBUTION (sum of all weeks) ───────
  Integration:             [N]   → Category Breakdown tab
  Regression:              [N]
  UI/UX:                   [N]
  Performance:             [N]
  Security:                [N]
  Data/DB:                 [N]
  Env/Config:              [N]
  Acceptance:              [N]
  Deploy/Release:          [N]
  Documentation:           [N]

── UNCLASSIFIED BUGS (assign category manually) ──────────
  [KEY] — [Summary] — [Priority] — [Status]
  (none) if all classified

── ALL DEFECTS REFERENCE ─────────────────────────────────
KEY       | Priority | Status    | Category  | Week Filed | Feature
----------|----------|-----------|-----------|------------|--------
AIM-xxx   | Medium   | Open      | UI/UX     | W1         | AIM-68
...
```

---

## Step 5 — Generate Weekly HTML Report

After printing the metric values, generate and save an HTML report file to `qa-artifacts/`.

**Filename format:** `Project_Quality_Report_W[N](MM.DD.YYYY-MM.DD.YYYY).html`
- Example: `Project_Quality_Report_W1(10.05.2026-10.09.2026).html`
- Use the week start and end dates with the format `MM.DD.YYYY`

**The HTML report must include all of the following sections, in order:**

1. **Report Header** — Project name (AI Vick Meal Record App), Client (Lanex JP – AI Vick), QA Lead (John Gil Butanas), Reporting Month, Week range, Generated date
2. **Quality Status Banner** — 🟢 Green / 🟡 Yellow / 🔴 Red with one-line description
3. **Combined W[N] Summary tiles** — Total Tickets, AR/CR Count, New Bugs, Closed, Open Bugs, Re-Work, Priority breakdown (Critical/High/Medium/Low)
4. **Per-Batch Breakdown** — Batch 1, Batch 2, and Batch 3 side by side; each showing Total, AR/CR, New Bugs, Closed, Open Bugs, Re-Work, and Priority counts
5. **Issue Category Distribution tiles** — Integration, Regression, UI/UX, Performance, Security, Data/DB, Env/Config, Acceptance, Deploy/Release, Documentation; show 0 for empty categories
6. **All Defects Reference Table** — Key, Summary, Batch, Feature ticket, Priority badge, Status badge, Category tag, Filed date; include ALL defects in scope (open and closed, all batches, filed this week and carry-overs)
7. **QA Remarks** — 2–3 paragraph narrative covering: volume assessment, priority manageability, dominant category analysis, Re-Work commentary, any aging tickets
8. **Action / Mitigation** — one row per action item, keyed by Jira ticket(s) or topic
9. **Quality Status Detail** — repeat the status banner with a detailed rationale, plus a caveat/watch box if any aging or at-risk items exist

**Design rules:**
- Use the W1 report (`Project_Quality_Report_W1(10.05.2026-10.09.2026).html`) as the visual template — same CSS variables, tile layout, badge styles, and section structure
- Quality Status color: 🔴 Red = any Critical open; 🟡 Yellow = no Critical but ≥1 High open; 🟢 Green = no Critical and no High open
- Include the overlap note under Combined Summary: *"New Bugs and Open Bugs overlap — a bug filed this week that is still active appears in both counts. Total Tickets = Sub-tasks + Bugs worked this week (not unique defect count)."*
- Category labels must match the PM document exactly: Integration, Regression, UI/UX, Performance, Security, Data/DB, Env/Config, **Acceptance** (not "Requirement/AC"), Deploy/Release, Documentation

After saving, print:
```
HTML report saved: qa-artifacts/Project_Quality_Report_W[N](MM.DD.YYYY-MM.DD.YYYY).html
```

---

## Step 6 — Open the PM Quality Report Dashboard

After printing the values, prompt:
> "Values are ready. Open the PM's quality report dashboard to enter them:
> **https://docs.google.com/spreadsheets/d/1QklrawwtQ6BBp3dIxEnY7dqLaTzVC1DZCOihNVGnj6M/edit?gid=617244293#gid=617244293**
>
> Navigate to the **Weekly Quality Summary** tab, click **Edit Week Report** for W[N], and fill in the values from the output above."

---

## Step 7 — Optional: Fill Google Sheet via Playwright

If the user says **"fill the sheet"**, **"update the spreadsheet"**, or **"enter it for me"** (Step 7 is optional):

1. Navigate to `https://docs.google.com/spreadsheets/d/1QklrawwtQ6BBp3dIxEnY7dqLaTzVC1DZCOihNVGnj6M/edit?gid=617244293#gid=617244293` via Playwright MCP.
2. Click the **Weekly Quality Summary** tab.
3. Click **Edit Week Report** for the target week.
4. Fill in each spinner/dropdown field from the computed values.
5. For text fields (QA Remarks, Action/Mitigation, Next Week Focus), paste the generated text.
6. Click **Save Week Update**.
7. Take a screenshot to confirm the values are saved.
8. Report which fields were filled and flag any that could not be set via automation.

**Do not fill:** Action/Mitigation — this requires human judgment. Leave it blank for the user to fill manually.

---

## Error Handling

- `search_jira_issues` JQL fails → fall back to reading `issuelinks` on each feature ticket; note the fallback in the output
- `read_jira_issue` fails for a ticket → skip that ticket, note it, and continue
- No tickets found for the week → output all zeroes with a note: "No activity found for this period"
- Bug has no priority → treat as Medium, flag in output as ⚠️ Unset priority
- Bug created date unavailable → assign to the earliest known week and flag it
- Re-Work JQL status change query fails → set Re-Work = 0 and note it cannot be confirmed via API
- Open Bugs count for a past week → note in output: "Open Bug count reflects current Jira state, not a historical snapshot of that week end"
