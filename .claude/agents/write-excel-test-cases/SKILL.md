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
| `# GROUP X  <GroupName>` comment above the scenario | Use `<GroupName>` as the **sheet name** — all scenarios under this comment go on that sheet |
| `Given` / `When` lines | **Steps** (col D) — numbered list, one line per step, imperative form |
| `Then` / `And` lines (after a Then) | **Expected Results** (col E) — concatenate as a numbered list if multiple |
| `# Source:` comment | Ignore — internal reference only |

### Group detection
Scan for `# GROUP` comment lines in the Gherkin. Each one starts a new group and applies to every scenario until the next `# GROUP` comment. Extract the group name from everything after the GROUP letter and whitespace (e.g. `# GROUP A  Initial Display` → `Initial Display`).

Scenarios that appear before any `# GROUP` comment go into a sheet named `General`.

Preserve the order groups appear in the Gherkin — sheets in the workbook must follow that same order.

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

### Screen (col B)
Use the primary screen code and name from the Jira summary (e.g. `M020-020 食事記録`) for all rows. Only use a different value if the scenario explicitly navigates to a different screen.

---

## Step 3 — Generate the Excel File

Use PowerShell with Excel COM interop.

**Key rule:** Create **one worksheet per group**. Each sheet is named after the group (e.g. `Initial Display`, `Happy Path`, `Navigation`). Only that group's test cases are written to that sheet. Test Case IDs are globally sequential across all sheets (AIM-62-001 continues across sheets — do not restart at 001 per sheet).

Sheet name limit: Excel sheet names are max 31 characters. Truncate group names that exceed this.

Follow this script structure exactly:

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

# $testCasesByGroup is an ordered hashtable: group name → array of test case objects
# $groupOrder is the ordered list of group names as they appear in the Gherkin

# --- STEP A: Create one sheet per group BEFORE writing any data ---
# This ensures all copies are from the clean template sheet.

$templateSheet = $wb.Worksheets | Where-Object { $_.Name -eq "JIRA ID" }

$sheets = [ordered]@{}

# First group: rename the template sheet
$firstName = $groupOrder[0].Substring(0, [Math]::Min(31, $groupOrder[0].Length))
$templateSheet.Name = $firstName
$sheets[$groupOrder[0]] = $templateSheet

# Subsequent groups: copy the still-clean template sheet, rename
foreach ($gName in $groupOrder[1..($groupOrder.Count - 1)]) {
    $templateSheet.Copy([System.Type]::Missing, $wb.Worksheets($wb.Worksheets.Count))
    $newWs = $wb.Worksheets($wb.Worksheets.Count)
    $safeName = $gName.Substring(0, [Math]::Min(31, $gName.Length))
    $newWs.Name = $safeName
    $sheets[$gName] = $newWs
}

# --- STEP B: Fill each sheet ---
$globalCaseNum = 1

foreach ($gName in $groupOrder) {
    $ws   = $sheets[$gName]
    $cases = $testCasesByGroup[$gName]

    # Header block
    $ws.Cells(6, 1).Value2 = "$jiraKey $jiraSummary"
    $ws.Cells(2, 1).Value2 = $preconditions[0]
    if ($preconditions.Count -gt 1) { $ws.Cells(3, 1).Value2 = $preconditions[1] }

    # Apply row formatting from first data row to all needed rows
    $firstDataRow  = 8
    $lastNeededRow = $firstDataRow + $cases.Count - 1
    $sourceRowRange = $ws.Rows($firstDataRow)
    for ($r = ($firstDataRow + 1); $r -le $lastNeededRow; $r++) {
        $sourceRowRange.Copy() | Out-Null
        $ws.Rows($r).PasteSpecial(-4122)   # xlPasteFormats
    }
    $excel.CutCopyMode = $false

    # Write data rows
    $rowNum = $firstDataRow
    foreach ($tc in $cases) {
        $ws.Cells($rowNum, 1).Value2 = "$jiraKey-" + $globalCaseNum.ToString("D3")
        $ws.Cells($rowNum, 2).Value2 = $tc.Screen
        $ws.Cells($rowNum, 3).Value2 = $tc.Outline
        $ws.Cells($rowNum, 4).Value2 = $tc.Steps
        $ws.Cells($rowNum, 5).Value2 = $tc.Expected
        $ws.Cells($rowNum, 4).WrapText = $true
        $ws.Cells($rowNum, 5).WrapText = $true
        $rowNum++
        $globalCaseNum++
    }

    # Total count per sheet
    $sheetTotal = $cases.Count
    $ws.Cells(2, 8).Value2  = $sheetTotal
    $ws.Cells(2, 12).Value2 = $sheetTotal
    $ws.Cells(2, 16).Value2 = $sheetTotal
}

# --- STEP C: Remove extra empty rows from every sheet ---
foreach ($gName in $groupOrder) {
    $ws = $sheets[$gName]
    $maxRow = 1000
    $lastDataRow = 1
    for ($r = $maxRow; $r -ge 1; $r--) {
        $valA = $ws.Cells($r, 1).Value2
        $valD = $ws.Cells($r, 4).Value2
        $valE = $ws.Cells($r, 5).Value2
        if ($valA -ne $null -or $valD -ne $null -or $valE -ne $null) {
            $lastDataRow = $r
            break
        }
    }
    if ($lastDataRow -lt $maxRow) {
        $ws.Rows("$($lastDataRow + 1):$maxRow").Delete() | Out-Null
    }
}

$wb.Save()
$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null

Write-Host "Saved: $outputPath"
Write-Host "Total test cases written: $($globalCaseNum - 1)"
```

**Important:**
- Build the full PowerShell script as a concrete `.ps1` file with real values, write it to the scratchpad, then execute it.
- Use `` `n `` (PowerShell newline) for multi-line cell content in Steps and Expected Results.
- Set `WrapText = $true` on every cell in cols D and E.
- Always copy format from row 8 before writing subsequent rows.
- Never hardcode credentials.
- Close Excel fully after saving.

---

## Step 4 — Report

Print to terminal:

```
Jira ticket : [KEY] — [summary]
Output file : ./qa-artifacts/[KEY]-test-cases-[YYYY-MM-DD].xlsx
Sheets created:
  1. [Group Name] — N test cases (IDs: KEY-001 to KEY-00N)
  2. [Group Name] — N test cases (IDs: KEY-00X to KEY-00Y)
  ...
Total test cases: N
Preconditions extracted: N
```

Offer to open the file or proceed to uploading to AIO if needed.

---

## Field Rules

- **Test Case ID**: `[JIRA-KEY]-001` through `[JIRA-KEY]-NNN` — always 3 digits, globally sequential across all sheets
- **Screen/画面**: Primary screen from Jira summary; use exact screen code + Japanese name where available
- **Test Outline**: Scenario title with `[AC-XXX]` stripped; keep it concise
- **Steps**: Numbered, imperative, one action per line. Japanese text preserved as-is.
- **Expected Results**: Observable outcome(s), present tense. Japanese error messages preserved verbatim.
- **Sheet names**: Match the GROUP name from the Gherkin comment exactly; truncate to 31 chars if needed
- **Judgment columns (F, J, N)**: Leave blank — filled by testers during execution
- **Date columns (G, K, O)**: Leave blank
- **Reviewer columns (H, L, P)**: Leave blank
- **Notes columns (I, M, Q)**: Leave blank
