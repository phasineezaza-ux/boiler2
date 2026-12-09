$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$spreadsheetBase = 'https://script.google.com/macros/s/AKfycbxf4vwisKOykVLF0RYT3_moUjG7h92v__1QVyqGaMRJ7if7ALQf7YTub22hd2gjAUAp/exec'
$csvSources = @{
    '/api/boiler.csv' = $spreadsheetBase + '?gid=2130338413'
    '/api/data.csv'   = $spreadsheetBase + '?gid=2130338413'
    '/api/line1.csv'  = $spreadsheetBase + '?gid=1530127262'
    '/api/line2.csv'  = $spreadsheetBase + '?gid=1854679441'
    '/api/line3.csv'  = $spreadsheetBase + '?gid=2086253814'
    '/api/line4.csv'  = $spreadsheetBase + '?gid=492090855'
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://127.0.0.1:8001/')
$listener.Start()

Write-Host 'Boiler monitor: http://127.0.0.1:8001'
Write-Host 'Press Ctrl+C to stop the server.'

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $requestPath = $context.Request.Url.AbsolutePath
    $response = $context.Response

    if ($csvSources.ContainsKey($requestPath)) {
        try {
            $csv = Invoke-WebRequest -UseBasicParsing -Uri $csvSources[$requestPath] -TimeoutSec 20
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($csv.Content)
            if ($bytes.Length -gt 50MB) {
                $response.StatusCode = 502
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('Google Sheets CSV exceeds the 50 MB limit')
                $response.ContentType = 'text/plain; charset=utf-8'
            } else {
                $response.ContentType = 'text/csv; charset=utf-8'
            }
        } catch [System.Net.WebException] {
            $response.StatusCode = 502
            $message = 'Could not retrieve CSV from Google Sheets: ' + $_.Exception.Message
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($message)
            $response.ContentType = 'text/plain; charset=utf-8'
        }
    } else {
        $relativePath = [System.Uri]::UnescapeDataString($requestPath.TrimStart('/')).Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        if ([string]::IsNullOrWhiteSpace($relativePath)) {
            $relativePath = 'index.html'
        }
        $filePath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $relativePath))
        $rootPrefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

        if (-not $filePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or -not [System.IO.File]::Exists($filePath)) {
            $response.StatusCode = 404
            $bytes = [System.Text.Encoding]::UTF8.GetBytes('Not Found')
            $response.ContentType = 'text/plain; charset=utf-8'
        } else {
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            switch ([System.IO.Path]::GetExtension($filePath).ToLowerInvariant()) {
                '.html' { $response.ContentType = 'text/html; charset=utf-8' }
                '.css' { $response.ContentType = 'text/css; charset=utf-8' }
                '.js' { $response.ContentType = 'application/javascript; charset=utf-8' }
                default { $response.ContentType = 'application/octet-stream' }
            }
        }
    }

    $response.ContentLength64 = $bytes.Length
    try {
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch [System.Net.HttpListenerException] {
        Write-Warning ('Client disconnected while receiving ' + $requestPath)
    } catch {
        Write-Warning ('Could not send ' + $requestPath + ': ' + $_.Exception.Message)
    } finally {
        try {
            $response.Close()
        } catch [System.Net.HttpListenerException] {
        }
    }
}
