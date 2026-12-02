$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
try {
    Add-Type -Path (Join-Path $PSScriptRoot 'WindowsMidiServicesProbe.cs')
    $api = [WindowsMidiServicesReadOnlyProbe]::Run()
    $service = @{ known = $true; installed = $false; status = $null }
    try {
        $entry = Get-Service -Name 'midisrv' -ErrorAction Stop
        $service.installed = $true
        $service.status = $entry.Status.ToString()
    } catch {
        # Fehlende Rechte und andere Abfragefehler werden von 'nicht gefunden' getrennt.
        if ($_.FullyQualifiedErrorId -notlike 'NoServiceFoundForGivenName*') {
            $service.known = $false
        }
    }
    @{ api = $api; service = $service } | ConvertTo-Json -Compress -Depth 4
} catch {
    [Console]::WriteLine('{"error":"probe_failed"}')
    exit 1
}
