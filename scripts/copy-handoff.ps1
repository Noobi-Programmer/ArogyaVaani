$ErrorActionPreference = "Continue"

$branch = (git rev-parse --abbrev-ref HEAD 2>$null)
if (-not $branch) { $branch = "unknown" }

$statusLines = @(git status -s 2>$null | Select-Object -First 8)
$statusText = if ($statusLines.Count -gt 0) { $statusLines -join "`n" } else { "(clean)" }

$diffStat = @(git diff --stat HEAD~1 2>$null | Select-Object -Last 8)
if (-not $diffStat -or $diffStat.Count -eq 0) {
    $diffStat = @(git diff --cached --stat 2>$null | Select-Object -Last 8)
}
$diffText = if ($diffStat.Count -gt 0) { $diffStat -join "`n" } else { "(no diff)" }

$tscOut = @(bunx tsc --noEmit 2>&1)
$tscExit = $LASTEXITCODE
$tscSnippet = if ($tscOut.Count -gt 0) { ($tscOut | Select-Object -First 8) -join "`n" } else { "PASS (0 errors)" }

$report = @(
    "### Antigravity Handoff Report"
    "- **Branch:** ``$branch``"
    "- **tsc --noEmit:** Exit ``$tscExit``"
    '```text'
    $tscSnippet
    '```'
    "- **Git Status:**"
    '```text'
    $statusText
    '```'
    "- **Diff Stat:**"
    '```text'
    $diffText
    '```'
)

$finalLines = $report -join "`n" -split "`r?`n" | Select-Object -First 35
$finalBlock = $finalLines -join "`n"

$finalBlock | Set-Clipboard
Write-Output "Copied handoff report ($($finalLines.Count) lines) to clipboard."
