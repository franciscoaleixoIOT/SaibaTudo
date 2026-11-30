[CmdletBinding()]
param(
    [ValidateSet('Verificar', 'Dev', 'GPU', 'Llama', 'Android', 'Todos', 'Shell')]
    [string]$Modo = 'Dev',
    [string]$JavaHome,
    [string]$SdkManager,
    [string]$TreinoDir
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$TreinoDir) { $TreinoDir = Join-Path (Split-Path -Parent $root) 'SaibaTudo-treino' }
$TreinoDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TreinoDir)
$localDir = Join-Path $root '.saibatudo-local'
$toolsDir = Join-Path $localDir 'bin'
$uv = Join-Path $toolsDir 'uv/uv.exe'
$nodeDir = Join-Path $toolsDir 'node'
$node = Join-Path $nodeDir 'node.exe'
$npmCli = Join-Path $nodeDir 'node_modules/npm/bin/npm-cli.js'
$vercelDir = Join-Path $localDir 'vercel-cli'
$modalEnv = Join-Path $localDir 'venvs/modal-cli'
$sdk = Join-Path $localDir 'android-sdk'
$envFile = Join-Path $localDir 'android-java.txt'

function Invoke-Checked {
    param([string]$File, [string[]]$Arguments)
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$File falhou com codigo $LASTEXITCODE."
    }
}

function Set-ProjectEnvironment {
    $env:SAIBATUDO_TREINO_DIR = $TreinoDir
    $env:UV_CACHE_DIR = Join-Path $localDir 'cache/uv'
    $env:UV_PYTHON_INSTALL_DIR = Join-Path $localDir 'python'
    $env:UV_PYTHON_PREFERENCE = 'only-managed'
    $env:PIP_CACHE_DIR = Join-Path $localDir 'cache/pip'
    $env:npm_config_cache = Join-Path $localDir 'cache/npm'
    $env:HF_HOME = Join-Path $localDir 'cache/huggingface'
    $env:HF_HUB_CACHE = Join-Path $env:HF_HOME 'hub'
    $env:HF_TOKEN_PATH = Join-Path $env:HF_HOME 'token'
    $env:TORCH_HOME = Join-Path $localDir 'cache/torch'
    $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $localDir 'cache/playwright'
    $env:GRADLE_USER_HOME = Join-Path $localDir 'gradle'
    $env:ANDROID_USER_HOME = Join-Path $localDir 'android-user'
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
    $env:LLAMA_BIN = Join-Path $toolsDir 'llama-b11575'
    $env:SAIBATUDO_LLAMA_SRC = Join-Path $toolsDir 'llama-src-b11575'
    if (Test-Path -LiteralPath $envFile) {
        $env:JAVA_HOME = Get-Content -LiteralPath $envFile -TotalCount 1
        $env:Path = "$(Join-Path $env:JAVA_HOME 'bin');$env:Path"
    }
    $env:Path = "$(Join-Path $vercelDir 'node_modules/.bin');$(Join-Path $modalEnv 'Scripts');$nodeDir;$(Split-Path -Parent $uv);$env:Path"
    $gh = 'C:/Program Files/GitHub CLI'
    if (Test-Path -LiteralPath (Join-Path $gh 'gh.exe')) { $env:Path = "$gh;$env:Path" }
}

function Save-Download {
    param([string]$Url, [string]$Destination, [string]$Sha256)
    $partial = "$Destination.partial"
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $partial
    if ($Sha256 -and (Get-FileHash -Algorithm SHA256 -LiteralPath $partial).Hash -ne $Sha256) {
        throw "SHA256 invalido para $Url"
    }
    Move-Item -LiteralPath $partial -Destination $Destination -Force
}

function Install-Uv {
    if (Test-Path -LiteralPath $uv) { return }
    $asset = 'uv-x86_64-pc-windows-msvc.zip'
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/astral-sh/uv/releases/latest'
    $entry = $release.assets | Where-Object name -EQ $asset | Select-Object -First 1
    if (!$entry -or $entry.digest -notmatch '^sha256:([0-9a-f]{64})$') {
        throw 'O GitHub nao retornou o SHA256 do pacote Windows x64 do uv.'
    }
    $archive = Join-Path $localDir $asset
    Save-Download $entry.browser_download_url $archive $Matches[1]
    $uvDir = Split-Path -Parent $uv
    Expand-Archive -LiteralPath $archive -DestinationPath $uvDir -Force
    $nested = Join-Path $uvDir 'uv-x86_64-pc-windows-msvc'
    if (Test-Path -LiteralPath $nested) {
        Get-ChildItem -LiteralPath $nested -Filter '*.exe' | Copy-Item -Destination $uvDir -Force
    }
    if (!(Test-Path -LiteralPath $uv)) { throw "uv.exe ausente em $uv" }
}

function Install-Node {
    if (Test-Path -LiteralPath $node) {
        if ((& $node --version) -match '^v22\.') { return }
        throw "Versao inesperada do Node em $node"
    }
    $base = 'https://nodejs.org/dist/latest-v22.x'
    $sums = (Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt").Content
    if ($sums -notmatch '(?m)^([a-f0-9]{64})\s+(node-v22\.\d+\.\d+-win-x64\.zip)\s*$') {
        throw 'O Node.js nao publicou um ZIP Windows x64 no manifesto esperado.'
    }
    $asset = $Matches[2]
    $archive = Join-Path $localDir $asset
    Save-Download "$base/$asset" $archive $Matches[1]
    Expand-Archive -LiteralPath $archive -DestinationPath $toolsDir -Force
    Move-Item -LiteralPath (Join-Path $toolsDir ([IO.Path]::GetFileNameWithoutExtension($asset))) -Destination $nodeDir
}

function Get-ProjectPython {
    param([string]$Name)
    $venv = Join-Path $localDir "venvs/$Name"
    $python = Join-Path $venv 'Scripts/python.exe'
    if (!(Test-Path -LiteralPath $python)) {
        Invoke-Checked $uv @('venv', '--python', '3.12', $venv) | Out-Host
    }
    $python
}

function Install-Dev {
    Install-Node
    Invoke-Checked $node @('--version')
    foreach ($app in @('eleicoes2026', 'quimica', 'llms')) {
        $python = Get-ProjectPython $app
        $requirements = Join-Path $root "apps/$app/pipeline/requirements.txt"
        $arguments = @('pip', 'install', '--python', $python, '-r', $requirements, 'pyyaml==6.0.2')
        if ($app -eq 'llms') { $arguments += 'scipy<1.17' }
        Invoke-Checked $uv $arguments
    }
    $playDir = Join-Path $root 'apps/eleicoes2026/tools/play'
    Push-Location $playDir
    try {
        Invoke-Checked $node @((Join-Path $nodeDir 'node_modules/npm/bin/npm-cli.js'), 'ci')
    } finally { Pop-Location }
    $modalPython = Join-Path $modalEnv 'Scripts/python.exe'
    if (!(Test-Path -LiteralPath $modalPython)) {
        Invoke-Checked $uv @('venv', '--python', '3.12', $modalEnv)
    }
    Invoke-Checked $uv @('pip', 'install', '--python', $modalPython, 'modal')
    Invoke-Checked $node @($npmCli, 'install', '--prefix', $vercelDir, 'vercel')
    Invoke-Checked $node @('--test', 'tests/*.test.mjs')
}

function Install-Gpu {
    Invoke-Checked 'nvidia-smi' @('--query-gpu=name,memory.total,driver_version', '--format=csv')
    $python = Get-ProjectPython 'treino-gpu'
    Invoke-Checked $uv @('pip', 'install', '--python', $python, '--index-url',
        'https://download.pytorch.org/whl/cu128', 'torch==2.11.0+cu128')
    Invoke-Checked $uv @('pip', 'install', '--python', $python,
        'transformers>=5.17,<5.18', 'peft==0.21.1', 'bitsandbytes==0.50.2',
        'accelerate', 'huggingface_hub', 'numpy', 'gguf')
    Invoke-Checked $uv @('pip', 'install', '--python', $python, 'llama-cpp-python==0.3.19', '--extra-index-url',
        'https://abetlen.github.io/llama-cpp-python/whl/cpu', '--only-binary', 'llama-cpp-python')
    Install-Llama
    Invoke-Checked $python @('-I', '-c', "import torch, transformers, peft, bitsandbytes, llama_cpp; assert torch.cuda.is_available(), 'CUDA indisponivel'; print(torch.cuda.get_device_name(0)); print(torch.ones(1, device='cuda').item())")
}

function Install-Llama {
    $binaryDir = $env:LLAMA_BIN
    $ready = Join-Path $binaryDir '.installed'
    if (!(Test-Path -LiteralPath $ready)) {
        $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/b11575'
        foreach ($asset in @('llama-b11575-bin-win-cuda-13.4-x64.zip', 'cudart-llama-bin-win-cuda-13.4-x64.zip')) {
            $entry = $release.assets | Where-Object name -EQ $asset | Select-Object -First 1
            if (!$entry -or $entry.digest -notmatch '^sha256:([0-9a-f]{64})$') {
                throw "O GitHub nao retornou o SHA256 para $asset."
            }
            $archive = Join-Path $localDir $asset
            Save-Download $entry.browser_download_url $archive $Matches[1]
            Expand-Archive -LiteralPath $archive -DestinationPath $binaryDir -Force
        }
        Invoke-Checked (Join-Path $binaryDir 'llama-server.exe') @('--list-devices')
        if (!(Test-Path -LiteralPath (Join-Path $binaryDir 'llama-quantize.exe') -PathType Leaf)) {
            throw 'llama-quantize.exe não está presente no pacote do llama.cpp.'
        }
        Invoke-Checked (Join-Path $binaryDir 'llama-completion.exe') @('--version')
        New-Item -ItemType File -Path $ready -Force | Out-Null
    }
    $source = $env:SAIBATUDO_LLAMA_SRC
    if (!(Test-Path -LiteralPath (Join-Path $source '.git'))) {
        Invoke-Checked 'git' @('clone', '--depth', '1', '--branch', 'b11575', '--filter=blob:none',
            '--no-checkout', 'https://github.com/ggml-org/llama.cpp.git', $source)
    }
    if (!(Test-Path -LiteralPath (Join-Path $source 'convert_hf_to_gguf.py'))) {
        Invoke-Checked 'git' @('-C', $source, 'sparse-checkout', 'set', '--no-cone',
            '/convert_hf_to_gguf.py', '/conversion/', '/gguf-py/', '/LICENSE')
        Invoke-Checked 'git' @('-C', $source, 'checkout', 'b11575')
    }
}

function Install-Android {
    if (!$JavaHome -or !(Test-Path -LiteralPath (Join-Path $JavaHome 'bin/java.exe'))) {
        throw 'Informe -JavaHome com o diretorio do JDK 17.'
    }
    if (!$SdkManager -or !(Test-Path -LiteralPath $SdkManager -PathType Leaf)) {
        throw 'Informe -SdkManager com o caminho completo do sdkmanager.bat.'
    }
    $env:JAVA_HOME = (Resolve-Path -LiteralPath $JavaHome).Path
    Set-Content -LiteralPath $envFile -Value $env:JAVA_HOME -Encoding UTF8
    New-Item -ItemType Directory -Path $sdk -Force | Out-Null
    Invoke-Checked (Resolve-Path -LiteralPath $SdkManager).Path @("--sdk_root=$sdk", 'cmdline-tools;latest', 'platform-tools', 'platforms;android-37.0', 'build-tools;36.0.0', 'build-tools;37.0.0')
    foreach ($app in @('eleicoes2026', 'quimica')) {
        $appDir = Join-Path $root "apps/$app"
        $properties = Join-Path $appDir 'local.properties'
        $sdkLine = 'sdk.dir=' + $sdk.Replace('\', '/').Replace(' ', '\ ').Replace(':', '\:')
        $previous = @(if (Test-Path -LiteralPath $properties) { Get-Content -LiteralPath $properties })
        $lines = @($previous | Where-Object { $_ -notmatch '^\s*sdk\.dir\s*[=:]' }) + $sdkLine
        if (($previous -join "`n") -ne ($lines -join "`n")) {
            $backup = Join-Path $localDir "$app-local.properties.bak"
            if ((Test-Path -LiteralPath $properties) -and !(Test-Path -LiteralPath $backup)) {
                Copy-Item -LiteralPath $properties -Destination $backup
            }
            [IO.File]::WriteAllLines($properties, [string[]]$lines, [Text.UTF8Encoding]::new($false))
        }
    }
}

if ($Modo -eq 'Verificar') {
    foreach ($drive in [IO.DriveInfo]::GetDrives()) {
        if ($drive.DriveType -eq 'Fixed' -and $drive.IsReady) {
            Write-Host ("{0} livre: {1:N1} GiB" -f $drive.Name, ($drive.AvailableFreeSpace / 1GB))
        }
    }
    try {
        $ram = (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
        Write-Host ("RAM: {0:N1} GiB" -f ($ram / 1GB))
    } catch { Write-Warning 'RAM indisponivel para consulta neste processo.' }
    if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
        Invoke-Checked 'nvidia-smi' @('--query-gpu=name,memory.total,driver_version', '--format=csv')
    } else { Write-Warning 'nvidia-smi ausente.' }
    foreach ($path in @($uv, $node, $sdk, (Join-Path $localDir 'venvs/treino-gpu/Scripts/python.exe'))) {
        Write-Host ("{0}  {1}" -f (Test-Path -LiteralPath $path), $path)
    }
    Write-Host "Pasta de treino: $TreinoDir"
    foreach ($part in @('ia/treino/out', 'apps/quimica/ai_model/output',
            'apps/eleicoes2026/ai_model/output', 'apps/eleicoes2026/ai_model/data/tse_official')) {
        Write-Host ("{0}  {1}" -f (Test-Path -LiteralPath (Join-Path $TreinoDir $part) -PathType Container), $part)
    }
    foreach ($part in @('adapter_config.json', 'adapter_model.safetensors')) {
        $path = Join-Path $TreinoDir "ia/treino/out/nlu-v39-cont/final/$part"
        if (Test-Path -LiteralPath $path -PathType Leaf) {
            $file = Get-Item -LiteralPath $path
            Write-Host ("{0} bytes  {1}" -f $file.Length, $file.Name)
        } else {
            Write-Host "Ausente  $path"
        }
    }
    return
}

Set-ProjectEnvironment
Push-Location $root
try {
    if ($Modo -eq 'Shell') {
        Write-Host "Ambiente local ativo. Digite exit para voltar."
        & (Get-Process -Id $PID).Path -NoLogo -NoProfile
        return
    }
    New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
    if ($Modo -in @('Dev', 'GPU', 'Todos')) { Install-Uv }
    if ($Modo -in @('Dev', 'Todos')) { Install-Dev }
    if ($Modo -in @('GPU', 'Todos')) { Install-Gpu }
    if ($Modo -eq 'Llama') { Install-Llama }
    if ($Modo -in @('Android', 'Todos')) { Install-Android }
} finally { Pop-Location }
