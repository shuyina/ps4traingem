$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$cheatsRoot = Join-Path $root 'cheats'

$folders = @{
  'json' = @{ ext = '*.json'; fmt = 'JSON'; out = 'list_json.json' }
  'mc4'  = @{ ext = '*.mc4';  fmt = 'MC4';  out = 'list_mc4.json'  }
  'shn'  = @{ ext = '*.shn';  fmt = 'SHN';  out = 'list_shn.json'  }
}

foreach ($folder in @('json', 'mc4', 'shn')) {
  $spec = $folders[$folder]
  $dir = Join-Path $cheatsRoot $folder
  $items = New-Object System.Collections.ArrayList

  if (Test-Path -LiteralPath $dir) {
    Get-ChildItem -LiteralPath $dir -Filter $spec.ext -File -Recurse | ForEach-Object {
      $rel = ($_.FullName.Substring($root.Length)).TrimStart('\', '/') -replace '\\', '/'
      $baseName = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
      $title = 'UNKNOWN'
      if ($baseName -match '((?:CUSA|PPSA)\d{5})') { $title = $matches[1].ToUpper() }

      $ver = '01.00'
      if ($baseName -match '_v?(\d+\.\d+(?:\.\d+)?)') { $ver = $matches[1] }

      $displayName = $baseName
      if ($folder -eq 'json') {
        try {
          $obj = (Get-Content -LiteralPath $_.FullName -Raw -Encoding UTF8) | ConvertFrom-Json
          if ($obj.name)    { $displayName = [string]$obj.name }
          if ($obj.id)      { $title = ([string]$obj.id).Trim().ToUpper() }
          if ($obj.version) { $ver = ([string]$obj.version).Trim() }
        } catch { }
      }

      [void]$items.Add([ordered]@{
        name    = $displayName
        title   = $title
        version = $ver
        format  = $spec.fmt
        url     = './' + $rel
      })
    }
  }

  $sorted = @($items | Sort-Object -Property title, version, name)
  $payload = [ordered]@{
    updated = (Get-Date -Format 'dd.MM.yyyy HH:mm')
    format  = $spec.fmt
    total   = $sorted.Count
    games   = $sorted
  }
  $json = $payload | ConvertTo-Json -Depth 5
  [System.IO.File]::WriteAllText((Join-Path $root $spec.out), $json, [System.Text.UTF8Encoding]::new($false))
  Write-Host ("{0}: {1} fail" -f $spec.out, $sorted.Count)
}