[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)]
    [string]$Backup,
    [guid]$Sessao
)

$ErrorActionPreference = 'Stop'
$backupPath = (Resolve-Path -LiteralPath $Backup).Path
$archive = $null
if ([IO.Path]::GetExtension($backupPath) -ieq '.zip') {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($backupPath)
    $files = @($archive.Entries | Where-Object {
        $_.FullName -match '(?i)(^|/)sessions/.+/rollout-.*\.jsonl$'
    } | ForEach-Object {
        [pscustomobject]@{ Name = $_.Name; BaseName = [IO.Path]::GetFileNameWithoutExtension($_.Name); Entry = $_; Path = $null }
    })
} else {
    $backupDir = $backupPath
    $nested = Join-Path $backupDir 'sessions'
    if (Test-Path -LiteralPath $nested -PathType Container) { $backupDir = $nested }
    $files = @(Get-ChildItem -LiteralPath $backupDir -Recurse -File -Filter 'rollout-*.jsonl' | ForEach-Object {
        [pscustomobject]@{ Name = $_.Name; BaseName = $_.BaseName; Entry = $null; Path = $_.FullName }
    })
}
$codexDir = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' }
$destination = Join-Path $codexDir 'sessions'
$project = Split-Path -Leaf (Split-Path -Parent $PSScriptRoot)
$projectPattern = '(?i)(^|[\\/])' + [regex]::Escape($project) + '(?:[\\/](?:\.claude[\\/]worktrees[\\/][^\\/]+))?[\\/]?$'
$found = 0

try {
    foreach ($file in $files) {
        $stream = $null
        $reader = $null
        try {
            if ($file.Entry) {
                $stream = $file.Entry.Open()
                $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8)
                $metadata = $reader.ReadLine() | ConvertFrom-Json
            } else {
                $metadata = Get-Content -LiteralPath $file.Path -Encoding UTF8 -TotalCount 1 | ConvertFrom-Json
            }
            $id = [guid]::Parse($metadata.payload.id)
            $date = [DateTimeOffset]::Parse($metadata.payload.timestamp)
        } catch {
            Write-Warning "Arquivo sem metadados validos: $($file.Name)"
            continue
        } finally {
            if ($reader) { $reader.Dispose() } elseif ($stream) { $stream.Dispose() }
        }
        if ($metadata.type -ne 'session_meta' -or $metadata.payload.cwd -notmatch $projectPattern) { continue }
        if ($PSBoundParameters.ContainsKey('Sessao') -and $id -ne $Sessao) { continue }
        if ($file.BaseName -notlike "*-$id") { continue }

        $found++
        $folder = Join-Path $destination ($date.UtcDateTime.ToString('yyyy/MM/dd'))
        $target = Join-Path $folder $file.Name
        $existing = $null
        if (Test-Path -LiteralPath $destination -PathType Container) {
            $existing = Get-ChildItem -LiteralPath $destination -Recurse -File -Filter "rollout-*-$id.jsonl" | Select-Object -First 1
        }
        if ($existing) {
            Write-Host "Sessao ja presente: $id"
        } elseif ($PSCmdlet.ShouldProcess($target, "Importar sessao $id")) {
            New-Item -ItemType Directory -Path $folder -Force | Out-Null
            if ($file.Entry) {
                $inputStream = $file.Entry.Open()
                try {
                    $outputStream = [IO.File]::Open($target, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
                    try { $inputStream.CopyTo($outputStream) } finally { $outputStream.Dispose() }
                } finally { $inputStream.Dispose() }
            } else {
                [IO.File]::Copy($file.Path, $target, $false)
            }
            Write-Host "Sessao importada: $id"
        }
    }
} finally {
    if ($archive) { $archive.Dispose() }
}

if (!$found) { throw 'Nenhuma sessao do SaibaTudo encontrada nesse backup.' }
