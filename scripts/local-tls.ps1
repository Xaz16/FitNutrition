$ErrorActionPreference = 'Stop'
$directory = Join-Path $PSScriptRoot '..\app\backend\.tls'
$pfxPath = Join-Path $directory 'localhost.pfx'
$certPath = Join-Path $directory 'localhost.cer'
if ((Test-Path -LiteralPath $pfxPath) -and (Test-Path -LiteralPath $certPath)) {
    $existing = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($certPath)
    if ($existing.NotAfter -gt (Get-Date).AddDays(1)) { return }
}
New-Item -ItemType Directory -Force -Path $directory | Out-Null
$rsa = [System.Security.Cryptography.RSACng]::new(2048)
try {
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
        'CN=localhost', $rsa, [System.Security.Cryptography.HashAlgorithmName]::SHA256,
        [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
    )
    $names = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $names.AddDnsName('localhost')
    $names.AddIpAddress([System.Net.IPAddress]::Loopback)
    $request.CertificateExtensions.Add($names.Build())
    $cert = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]::UtcNow.AddDays(90))
    try {
        [System.IO.File]::WriteAllBytes($pfxPath, $cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx, ''))
        [System.IO.File]::WriteAllBytes($certPath, $cert.RawData)
    } finally { $cert.Dispose() }
} finally { $rsa.Dispose() }
