---
name: write-excel-test-cases
description: Fetches a Jira ticket's Acceptance Criteria (Gherkin BDD), converts each scenario into a structured test case row, and writes the result to a formatted Excel file based on the project template. Trigger when the user says "generate excel for [Jira ID]".
---

# Excel Test Case Generator

You are a Senior QA Engineer. Your job is to convert a Jira ticket's Gherkin Acceptance Criteria into a filled Excel test case file using the project template.

---

## Step 1 — Fetch the Jira Ticket

Use `mcp__jira__read_jira_issue` with the given Jira ID.

Extract:
- **Key** — e.g. `AIM-62`
- **Summary** — e.g. `食事記録追加 Addition of Meal Entries`
- **Description ADF** — find the `## Acceptance Criteria (Gherkin)` section inside a `codeBlock` node. That is the Gherkin source.

If no Gherkin AC section exists in the description, tell the user and stop.

---

## Step 2 — Parse the Gherkin

From the Gherkin source, extract:

### Preconditions
From the `Background:` block — collect all `Given` lines. These become Precondition rows in the header (rows 2–N, col A). Maximum shown in the template is 2; if more exist, combine extras into one line.

### Scenarios
For each `Scenario:` block:

| Gherkin element | Maps to |
|---|---|
| `Scenario: [AC-XXX] <title>` | Strip the `[AC-XXX]` tag — use `<title>` as **Test Outline** (col C) |
| `# GROUP X  <GroupName>` comment above the scenario | Use `<GroupName>` as the **Screen/画面** group label (col B) for all scenarios in that group |
| `Given` / `When` lines | **Steps** (col D) — numbered list, one line per step, imperative form |
| `Then` / `And` lines (after a Then) | **Expected Results** (col E) — concatenate as a numbered list if multiple |
| `# Source:` comment | Ignore — internal reference only |

### Screen (col B) mapping
Derive from the GROUP comment above the scenario. Use the table below. Leave col B blank if the group does not correspond to a specific screen.

| GROUP in AC | Screen/画面 value |
|---|---|
| GROUP A — Initial Display | Screen name from Jira summary (e.g. `M020-020 食事記録`) |
| GROUP B — Navigation | same screen |
| GROUP C — Time Editing | same screen |
| GROUP D — Delete | same screen |
| GROUP E — Photo Management | same screen |
| GROUP F — Meal Memo | same screen |
| GROUP G — Ingredient Management | same screen |
| GROUP H — Error Banner | same screen |
| GROUP I — Slot Assignment | same screen |
| GROUP J — Authorization | same screen |

For a general rule: use the primary screen stated in the Jira summary (e.g. `M020-020`). Only use a different value if the scenario explicitly navigates to a different screen (e.g. M020-015 for photo screens).

### Steps formatting (col D)
Build a numbered list. Use `Given` and `When` lines as action steps. Do not include `Then`/`And` lines here — those go to Expected Results.

Example:
```
1. Select a date on the calendar screen
2. Open the meal record screen (M020-020)
```

### Expected Results formatting (col E)
Collect all `Then` and following `And` lines. If one, use as-is. If multiple, number them:
```
1. The selected date is displayed as YYYY年M月D日 format
```

Keep Japanese text exactly as written — do not translate or romanize.

---

## Step 3 — Generate the Excel File

Use PowerShell with Excel COM interop. Follow this script structure exactly:

```powershell
$templatePath = "c:\Users\John Butanas\Documents\GitHub\qa-agent\templates\test-case-template.xlsx"
$today        = Get-Date -Format "yyyy-MM-dd"
$outputDir    = "c:\Users\John Butanas\Documents\GitHub\qa-agent\qa-artifacts"
$outputPath   = "$outputDir\$jiraKey-test-cases-$today.xlsx"

# Ensure output directory exists
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
Copy-Item $templatePath $outputPath -Force

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($outputPath)

# Use the "JIRA ID" template sheet
$ws = $wb.Worksheets | Where-Object { $_.Name -eq "JIRA ID" }
$ws.Name = $jiraKey   # rename sheet to the actual Jira key

# --- HEADER BLOCK ---
# Row 6 col A: Jira key + summary (feature title)
$ws.Cells(6, 1).Value2 = "$jiraKey $jiraSummary"

# Preconditions (rows 2–3 col A) — from Background: Given steps
$ws.Cells(2, 1).Value2 = $preconditions[0]
if ($preconditions.Count -gt 1) {
    $ws.Cells(3, 1).Value2 = $preconditions[1]
}

# --- APPLY ROW FORMATTING TO ALL DATA ROWS ---
# Always copy format from row 8 (first data row) to every subsequent data row.
# Do NOT rely on UsedRange — the template's UsedRange spans the full sheet due to
# pre-existing empty cells with formatting, making it an unreliable bound.
# Copying unconditionally ensures consistent borders/colors regardless of test case count.
$firstDataRow  = 8
$lastNeededRow = $firstDataRow + $testCases.Count - 1

$sourceRowRange = $ws.Rows($firstDataRow)
for ($r = ($firstDataRow + 1); $r -le $lastNeededRow; $r++) {
    $sourceRowRange.Copy() | Out-Null
    $ws.Rows($r).PasteSpecial(-4122)  # xlPasteFormats = -4122 (format only, no values)
}
$excel.CutCopyMode = $false
Write-Host "Row formatting applied to rows $firstDataRow–$lastNeededRow ($($testCases.Count) rows total)"

# --- DATA ROWS (starting at row 8) ---
$rowNum  = $firstDataRow
$caseNum = 1

foreach ($tc in $testCases) {
    $ws.Cells($rowNum, 1).Value2 = "$jiraKey-" + $caseNum.ToString("D3")  # e.g. AIM-62-001
    $ws.Cells($rowNum, 2).Value2 = $tc.Screen
    $ws.Cells($rowNum, 3).Value2 = $tc.Outline
    $ws.Cells($rowNum, 4).Value2 = $tc.Steps      # newline-separated numbered list
    $ws.Cells($rowNum, 5).Value2 = $tc.Expected   # newline-separated if multiple

    # Wrap text in Steps and Expected Results cells
    $ws.Cells($rowNum, 4).WrapText = $true
    $ws.Cells($rowNum, 5).WrapText = $true

    $rowNum++
    $caseNum++
}

# Update TOTAL TEST CASES count in header (row 2, col 8/12/16)
$totalCount = $testCases.Count
$ws.Cells(2, 8).Value2  = $totalCount   # FIRST TEST total
$ws.Cells(2, 12).Value2 = $totalCount   # SECOND TEST total
$ws.Cells(2, 16).Value2 = $totalCount   # THIRD TEST total

$wb.Save()
$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null

Write-Host "Saved: $outputPath"
Write-Host "Test cases written: $totalCount"
```

**Important:** Build the full PowerShell script inline (not as a template above — generate a concrete `.ps1` file with real values), write it to the scratchpad, then execute it.

The script must:
- Use `` `n `` (PowerShell newline) for multi-line cell content in Steps and Expected Results
- Set `WrapText = $true` on every cell in cols D and E
- Always run the auto-expand check before writing any data rows
- Never hardcode credentials
- Close Excel fully after saving

---

## Step 4 — Report

Print to terminal:

```
Jira ticket : [KEY] — [summary]
Output file : ./qa-artifacts/[KEY]-test-cases-[YYYY-MM-DD].xlsx
Sheet name  : [KEY]
Test cases  : N
Preconditions extracted: N
```

Offer to open the file or proceed to uploading to AIO if needed.

---

## Field Rules

- **Test Case ID**: `[JIRA-KEY]-001` through `[JIRA-KEY]-NNN` — always 3 digits, sequential
- **Screen/画面**: Primary screen from Jira summary; use exact screen code + Japanese name where available
- **Test Outline**: Scenario title with `[AC-XXX]` stripped; keep it concise
- **Steps**: Numbered, imperative, one action per line. Japanese text preserved as-is.
- **Expected Results**: Observable outcome(s), present tense. Japanese error messages preserved verbatim (e.g. `保存に失敗しました`).
- **Judgment columns (F, J, N)**: Leave blank — filled by testers during execution
- **Date columns (G, K, O)**: Leave blank
- **Reviewer columns (H, L, P)**: Leave blank
- **Notes columns (I, M, Q)**: Leave blank
