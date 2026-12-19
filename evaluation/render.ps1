param([string]$Target)
$ErrorActionPreference = "Stop"
$voice = New-Object -ComObject SAPI.SpVoice
$voices = $voice.GetVoices()
$cases = Get-Content -Raw "$PSScriptRoot/exercises.json" | ConvertFrom-Json
foreach ($case in $cases) {
  $i=0
  foreach ($event in $case[2]) {
    $voice.Voice=$voices.Item(($i + [int]($event[1] -eq "B")) % $voices.Count)
    $voice.Rate=1+($i%3)
    $s=New-Object -ComObject SAPI.SpFileStream
    $s.Format.Type=22
    $s.Open((Join-Path $Target ($case[0]+"-"+$i+".wav")),3,$false)
    try {$voice.AudioOutputStream=$s; [void]$voice.Speak($event[2],0)} finally {$s.Close()}
    $i++
  }
}