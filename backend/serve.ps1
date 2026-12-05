$ErrorActionPreference = 'Stop'
$phpCommand = Get-Command php -ErrorAction Stop
$router = Join-Path $PSScriptRoot 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'

Push-Location $PSScriptRoot
try {
    & $phpCommand.Source -d upload_max_filesize=25M -d post_max_size=26M -S 127.0.0.1:8000 -t public $router
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
