param([string]$Target)
$ErrorActionPreference = 'Stop'
$voice = New-Object -ComObject SAPI.SpVoice
$voices = $voice.GetVoices()
if ($voices.Count -eq 0) { throw "Install a Windows speech voice or use espeak-ng." }
$lines = Get-Content -Raw -Encoding UTF8 "$PSScriptRoot/../src/drill.json" | ConvertFrom-Json
foreach ($line in $lines) {
    $speaker = if ($line.from -in @('Command','Rescue 1')) { 1 } else { 0 }
    $voice.Voice = $voices.Item($speaker % $voices.Count)
    $voice.Rate = 2
    $stream = New-Object -ComObject SAPI.SpFileStream
    $stream.Format.Type = 22
    $stream.Open((Join-Path $Target ($line.id + '.wav')), 3, $false)
    try {
        $voice.AudioOutputStream = $stream
        [void]$voice.Speak($line.text, 0)
    } finally { $stream.Close() }
}
