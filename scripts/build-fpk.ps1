param(
    [string] $FnpackPath,
    [string] $KeyPath,
    [string] $CertPath
)

$ErrorActionPreference = 'Stop'
if ($FnpackPath) {
    $fnpack = Get-Item -LiteralPath $FnpackPath
    if ($fnpack.PSIsContainer) { throw 'FnpackPath must point to a file' }
    $fnpackExecutable = $fnpack.FullName
} else {
    $fnpack = Get-Command fnpack -CommandType Application -TotalCount 1 -ErrorAction SilentlyContinue
    if (-not $fnpack) { throw 'fnpack is not on PATH' }
    $fnpackExecutable = $fnpack.Source
}
$buildHelp = & $fnpackExecutable build --help
if ($LASTEXITCODE -ne 0) { throw "fnpack build --help exited with code $LASTEXITCODE" }
if (($buildHelp -join "`n") -notmatch '\bsign') { throw 'fnpack 1.3.4 or newer with signing support is required' }
$python = Get-Command python -CommandType Application -TotalCount 1 -ErrorAction SilentlyContinue
if (-not $python) { throw 'Python 3 is required to set fnOS script permissions' }
$certificateArgs = @()
if ($KeyPath) {
    $key = Get-Item -LiteralPath $KeyPath
    if ($key.PSIsContainer) { throw 'KeyPath must point to a file' }
    $certificateArgs += @('--key', $key.FullName)
}
if ($CertPath) {
    $cert = Get-Item -LiteralPath $CertPath
    if ($cert.PSIsContainer) { throw 'CertPath must point to a file' }
    $certificateArgs += @('--cert', $cert.FullName)
}

$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).ProviderPath
$output = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$output = (Resolve-Path -LiteralPath $output).ProviderPath
$stage = Join-Path $output ('.fpk.' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
$stage = (Resolve-Path -LiteralPath $stage).ProviderPath
$expectedPrefix = [IO.Path]::Combine($output, '.fpk.')
if (-not $stage.StartsWith($expectedPrefix, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Invalid staging directory'
}

try {
    $source = Join-Path $stage 'live-monitor'
    Copy-Item -LiteralPath (Join-Path $root 'packaging/fnos') -Destination $source -Recurse
    $packArgs = @('build') + $certificateArgs
    Push-Location -LiteralPath $source
    try {
        & $fnpackExecutable @packArgs
        if ($LASTEXITCODE -ne 0) { throw "fnpack exited with code $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
    $packages = @(Get-ChildItem -LiteralPath $source, $stage -Filter '*.fpk' -File)
    if (-not $packages) { throw 'fnpack produced no FPK artifact' }
    foreach ($package in $packages) {
        & $python.Source (Join-Path $PSScriptRoot 'fix-fpk-permissions.py') $package.FullName
        if ($LASTEXITCODE -ne 0) { throw "FPK permission fix exited with code $LASTEXITCODE" }
        Move-Item -LiteralPath $package.FullName -Destination $output -Force
        Write-Output (Join-Path $output $package.Name)
    }
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
