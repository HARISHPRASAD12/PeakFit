param()
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path 'android/app/src/main/AndroidManifest.xml')) {
        flutter --no-version-check create --empty --no-pub --platforms=android --org in.peakfit --project-name peakfit .
        if ($LASTEXITCODE -ne 0) { throw 'Flutter Android scaffolding failed.' }
    }
    $mainManifest = 'android/app/src/main/AndroidManifest.xml'
    [xml]$manifest = Get-Content -LiteralPath $mainManifest -Raw
    $androidNamespace = 'http://schemas.android.com/apk/res/android'
    $internet = $manifest.manifest.ChildNodes | Where-Object {
        $_ -is [System.Xml.XmlElement] -and $_.LocalName -eq 'uses-permission' -and
        $_.GetAttribute('name', $androidNamespace) -eq 'android.permission.INTERNET'
    }
    if (-not $internet) {
        $permission = $manifest.CreateElement('uses-permission')
        $name = $manifest.CreateAttribute('android', 'name', $androidNamespace)
        $name.Value = 'android.permission.INTERNET'
        [void]$permission.Attributes.Append($name)
        [void]$manifest.manifest.PrependChild($permission)
        $manifest.Save((Resolve-Path -LiteralPath $mainManifest).Path)
    }
    New-Item -ItemType Directory -Force 'android/app/src/debug/res/xml' | Out-Null
    Copy-Item -LiteralPath 'config/debug-manifest.xml' -Destination 'android/app/src/debug/AndroidManifest.xml'
    Copy-Item -LiteralPath 'config/debug-network-security.xml' -Destination 'android/app/src/debug/res/xml/peakfit_network_security.xml'
    flutter --no-version-check pub get
    if ($LASTEXITCODE -ne 0) { throw 'Flutter dependency installation failed.' }
} finally {
    Pop-Location
}

