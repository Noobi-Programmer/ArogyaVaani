$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Show-SecretPrompt {
    param(
        [string]$Title,
        [string]$LabelText
    )

    $form = New-Object System.Windows.Forms.Form
    $form.Text = $Title
    $form.Size = New-Object System.Drawing.Size(480, 175)
    $form.StartPosition = "CenterScreen"
    $form.TopMost = $true
    $form.FormBorderStyle = "FixedDialog"
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false

    $label = New-Object System.Windows.Forms.Label
    $label.Location = New-Object System.Drawing.Point(16, 16)
    $label.Size = New-Object System.Drawing.Size(435, 36)
    $label.Text = $LabelText
    $form.Controls.Add($label)

    $textBox = New-Object System.Windows.Forms.TextBox
    $textBox.Location = New-Object System.Drawing.Point(16, 56)
    $textBox.Size = New-Object System.Drawing.Size(430, 26)
    $textBox.UseSystemPasswordChar = $true
    $form.Controls.Add($textBox)

    $okBtn = New-Object System.Windows.Forms.Button
    $okBtn.Location = New-Object System.Drawing.Point(280, 96)
    $okBtn.Size = New-Object System.Drawing.Size(80, 30)
    $okBtn.Text = "Save"
    $okBtn.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $form.AcceptButton = $okBtn
    $form.Controls.Add($okBtn)

    $cancelBtn = New-Object System.Windows.Forms.Button
    $cancelBtn.Location = New-Object System.Drawing.Point(366, 96)
    $cancelBtn.Size = New-Object System.Drawing.Size(80, 30)
    $cancelBtn.Text = "Skip"
    $cancelBtn.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
    $form.CancelButton = $cancelBtn
    $form.Controls.Add($cancelBtn)

    $result = $form.ShowDialog()
    $val = $textBox.Text.Trim()
    $form.Dispose()

    if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $val) {
        return $val
    }
    return ""
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $repoRoot ".env.local"

$sarvam = Show-SecretPrompt -Title "ArogyaVaani Local Keys (1/2)" -LabelText "Paste SARVAM_API_KEY (masked; leave empty or Skip to keep fallback mode):"
$gemini = Show-SecretPrompt -Title "ArogyaVaani Local Keys (2/2)" -LabelText "Paste GEMINI_API_KEYS (1-3 comma-separated Google AI Studio keys):"

$lines = @(
    "# Local secrets (gitignored via .env.local)"
    "SARVAM_API_KEY=$sarvam"
    "GEMINI_API_KEYS=$gemini"
)

Set-Content -Path $envPath -Value $lines -Encoding UTF8
Write-Host "Saved .env.local (SARVAM_API_KEY set: $([bool]$sarvam), GEMINI_API_KEYS set: $([bool]$gemini))" -ForegroundColor Green
