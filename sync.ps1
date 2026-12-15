# questions/*.json と mock.json から chat.json と offline.js を作り直す（Node.js がない環境用）。
# 使い方: このフォルダで  powershell -ExecutionPolicy Bypass -File sync.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding $false
function Read-Json($path) {
  $text = [IO.File]::ReadAllText((Resolve-Path $path), [Text.Encoding]::UTF8).TrimStart([char]0xFEFF).Trim()
  $null = $text | ConvertFrom-Json   # 構文チェック
  return $text
}
$parts = @()
foreach ($f in Get-ChildItem questions -Filter *.json | Sort-Object Name) {
  $parts += '"' + $f.BaseName + '":' + (Read-Json $f.FullName)
}
$chat = '{' + ($parts -join ',') + '}'
$mock = Read-Json 'mock.json'
[IO.File]::WriteAllText("$PSScriptRoot\chat.json", $chat + "`n", $utf8)
[IO.File]::WriteAllText("$PSScriptRoot\offline.js", 'window.offlineChat=' + $chat + ";`nwindow.offlineMock=" + $mock + ";`n", $utf8)
Write-Host ('ジャンル ' + $parts.Count + ' 件を書き出しました。形式エラーはブラウザのコンソールに「会話データを除外」と出ます。')
