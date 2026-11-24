# Crew status site. Reads the crew state.json and writes crew-board-data.js beside this file
# (git-ignored) for crew-board.html.
#   tools\crew-board.ps1          write the data file once
#   tools\crew-board.ps1 -Watch   rewrite it every 5 s
#   tools\crew-board.ps1 -Html    write it, then open crew-board.html in the browser (add -Watch to keep it live)
# State folder: taken from "crew.ps1 -Repo <main repo> info" (BOARD line), or pass -StateDir.
param(
	[switch]$Watch,
	[switch]$Html,
	[string]$StateDir = "",
	[string]$Repo = "C:\Users\brian\Dev\one-hand-golf"
)
$ErrorActionPreference = "Stop"
if (-not $StateDir) {
	$crew = Join-Path $HOME ".claude\skills\crew\scripts\crew.ps1"
	$line = & $crew -Repo $Repo info | Where-Object { $_ -match '^BOARD\s+(\S.*?board\.txt)' } | Select-Object -First 1
	if (-not $line -or $line -notmatch '^BOARD\s+(\S.*?)\\board\.txt') { throw "cannot find the crew state folder; pass -StateDir" }
	$StateDir = $Matches[1]
}
$stateFile = Join-Path $StateDir "state.json"
$boardFile = Join-Path $StateDir "board.txt"
$dataFile = Join-Path $PSScriptRoot "crew-board-data.js"

function Write-Data {
	$state = if (Test-Path $stateFile) { Get-Content $stateFile -Raw | ConvertFrom-Json } else { $null }
	$board = if (Test-Path $boardFile) { [string](Get-Content $boardFile -Raw) } else { "" }
	$rounds = @{}
	Get-ChildItem $StateDir -Filter "round-*.txt" -ErrorAction SilentlyContinue | ForEach-Object {
		$rounds[$_.BaseName] = (Get-Content $_.FullName -Raw).Trim()
	}
	$obj = [ordered]@{ generated = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss"); state = $state; board = $board; rounds = $rounds }
	$json = $obj | ConvertTo-Json -Depth 8 -Compress
	[System.IO.File]::WriteAllText($dataFile, "window.CREW_DATA = $json;", (New-Object System.Text.UTF8Encoding($false)))
}

Write-Data
if ($Html) { Start-Process (Join-Path $PSScriptRoot "crew-board.html") }
while ($Watch) { Start-Sleep -Seconds 5; Write-Data }

