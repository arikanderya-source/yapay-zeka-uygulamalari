# Yerel web sunucusu + SQL Server kayit API'si (Python gerektirmez).
# Oyunu sunar, hareketleri SQL Server Express'e (OyunDB) yazar ve geri okur.
# Durdurmak icin: Ctrl+C
param(
  [int]$Port = 5510,
  [string]$SqlServer = "localhost\SQLEXPRESS",
  [string]$Veritabani = "OyunDB"
)

$kok = $PSScriptRoot
$turler = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".png"  = "image/png"
  ".ico"  = "image/x-icon"
}

# ---------------- SQL yardimcilari ----------------
function Invoke-OyunSql {
  param([string]$Sorgu, [hashtable]$Param = @{}, [string]$Db = $Veritabani, [switch]$Tablo)
  $conn = New-Object System.Data.SqlClient.SqlConnection "Server=$SqlServer;Database=$Db;Integrated Security=True;Connect Timeout=5"
  $conn.Open()
  try {
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $Sorgu
    foreach ($k in $Param.Keys) {
      $v = $Param[$k]; if ($null -eq $v) { $v = [DBNull]::Value }
      [void]$cmd.Parameters.AddWithValue("@$k", $v)
    }
    if ($Tablo) {
      $dt = New-Object System.Data.DataTable
      $dt.Load($cmd.ExecuteReader())
      return ,$dt
    }
    return $cmd.ExecuteScalar()
  } finally { $conn.Close() }
}

function ConvertTo-Satirlar($dt) {
  $liste = @()
  foreach ($r in $dt.Rows) {
    $o = [ordered]@{}
    foreach ($c in $dt.Columns) {
      $v = $r[$c.ColumnName]; if ($v -is [DBNull]) { $v = $null }
      $o[$c.ColumnName] = $v
    }
    $liste += [pscustomobject]$o
  }
  return ,$liste
}

function Initialize-OyunDb {
  $var = Invoke-OyunSql "SELECT DB_ID(@ad)" @{ ad = $Veritabani } -Db master
  if ($var -is [DBNull] -or $null -eq $var) {
    Write-Host "Veritabani olusturuluyor: $Veritabani (512 MB)"
    Invoke-OyunSql "CREATE DATABASE [$Veritabani]" -Db master | Out-Null
    Invoke-OyunSql "ALTER DATABASE [$Veritabani] MODIFY FILE (NAME = N'$Veritabani', SIZE = 512MB)" -Db master | Out-Null
  }
  Invoke-OyunSql @"
IF OBJECT_ID('dbo.Oturumlar') IS NULL
  CREATE TABLE dbo.Oturumlar (
    Id          INT IDENTITY PRIMARY KEY,
    Baslangic   DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Bitis       DATETIME2 NULL,
    Skor        INT NULL,
    BitisNedeni NVARCHAR(50) NULL
  );
IF OBJECT_ID('dbo.Hareketler') IS NULL
  CREATE TABLE dbo.Hareketler (
    Id       INT IDENTITY PRIMARY KEY,
    OturumId INT NOT NULL REFERENCES dbo.Oturumlar(Id),
    Sira     INT NOT NULL,
    Yon      NVARCHAR(10) NOT NULL,
    Kaynak   NVARCHAR(20) NOT NULL,
    BasX     INT NULL,
    BasY     INT NULL,
    Skor     INT NULL,
    Zaman    DATETIME2 NOT NULL DEFAULT SYSDATETIME()
  );
"@ | Out-Null
}

function Get-OturumDetay([int]$Id) {
  $o = ConvertTo-Satirlar (Invoke-OyunSql @"
SELECT Id, CONVERT(varchar(19), Baslangic, 120) AS Baslangic, CONVERT(varchar(19), Bitis, 120) AS Bitis,
       Skor, BitisNedeni
FROM dbo.Oturumlar WHERE Id = @id
"@ @{ id = $Id } -Tablo)
  if ($o.Count -eq 0) { return $null }
  $h = ConvertTo-Satirlar (Invoke-OyunSql @"
SELECT Sira, Yon, Kaynak, BasX, BasY, Skor, CONVERT(varchar(23), Zaman, 121) AS Zaman
FROM dbo.Hareketler WHERE OturumId = @id ORDER BY Sira
"@ @{ id = $Id } -Tablo)
  return [pscustomobject]@{ oturum = $o[0]; hareketler = $h }
}

$sqlHazir = $false
try { Initialize-OyunDb; $sqlHazir = $true; Write-Host "SQL baglantisi hazir: $SqlServer / $Veritabani" }
catch { Write-Warning "SQL Server'a baglanilamadi ($SqlServer): $($_.Exception.Message). Oyun calisir ama hareketler kaydedilmez." }

# ---------------- HTTP yardimcilari ----------------
function Send-Yanit($ctx, [int]$Kod, [byte[]]$Veri, [string]$Tur) {
  $ctx.Response.StatusCode = $Kod
  $ctx.Response.ContentType = $Tur
  $ctx.Response.Headers.Add("Cache-Control", "no-store")
  $ctx.Response.ContentLength64 = $Veri.Length
  if ($ctx.Request.HttpMethod -ne "HEAD") {
    $ctx.Response.OutputStream.Write($Veri, 0, $Veri.Length)
  }
  $ctx.Response.Close()
}
function Send-Json($ctx, $Nesne, [int]$Kod = 200) {
  $json = ConvertTo-Json -InputObject $Nesne -Depth 5 -Compress
  Send-Yanit $ctx $Kod ([Text.Encoding]::UTF8.GetBytes($json)) "application/json; charset=utf-8"
}
function Read-Govde($ctx) {
  $okuyucu = New-Object IO.StreamReader($ctx.Request.InputStream, [Text.Encoding]::UTF8)
  $metin = $okuyucu.ReadToEnd()
  if ([string]::IsNullOrWhiteSpace($metin)) { return $null }
  return $metin | ConvertFrom-Json
}

function Invoke-Api($ctx, [string]$yol) {
  if (-not $sqlHazir) { return Send-Json $ctx @{ hata = "SQL Server baglantisi yok" } 503 }
  $yontem = $ctx.Request.HttpMethod

  if ($yontem -eq "POST" -and $yol -eq "api/oturum/baslat") {
    $id = Invoke-OyunSql "INSERT INTO dbo.Oturumlar DEFAULT VALUES; SELECT CAST(SCOPE_IDENTITY() AS INT)"
    return Send-Json $ctx @{ id = $id }
  }
  if ($yontem -eq "POST" -and $yol -eq "api/hareket") {
    $g = Read-Govde $ctx
    Invoke-OyunSql @"
INSERT INTO dbo.Hareketler (OturumId, Sira, Yon, Kaynak, BasX, BasY, Skor)
VALUES (@oturum, @sira, @yon, @kaynak, @x, @y, @skor)
"@ @{ oturum = [int]$g.oturumId; sira = [int]$g.sira; yon = [string]$g.yon; kaynak = [string]$g.kaynak
     x = $g.x; y = $g.y; skor = $g.skor } | Out-Null
    return Send-Json $ctx @{ tamam = $true }
  }
  if ($yontem -eq "POST" -and $yol -eq "api/oturum/bitir") {
    $g = Read-Govde $ctx
    Invoke-OyunSql @"
UPDATE dbo.Oturumlar SET Bitis = SYSDATETIME(), Skor = @skor, BitisNedeni = @neden
WHERE Id = @id AND Bitis IS NULL
"@ @{ id = [int]$g.oturumId; skor = $g.skor; neden = [string]$g.neden } | Out-Null
    return Send-Json $ctx @{ tamam = $true }
  }
  if ($yontem -eq "GET" -and $yol -eq "api/oturum") {
    $id = [int]$ctx.Request.QueryString["id"]
    $d = Get-OturumDetay $id
    if ($null -eq $d) { return Send-Json $ctx @{ hata = "Oturum bulunamadi" } 404 }
    return Send-Json $ctx $d
  }
  if ($yontem -eq "GET" -and $yol -eq "api/oturum/son") {
    $id = Invoke-OyunSql "SELECT TOP 1 Id FROM dbo.Oturumlar WHERE Bitis IS NOT NULL ORDER BY Id DESC"
    if ($null -eq $id -or $id -is [DBNull]) { return Send-Json $ctx @{ oturum = $null; hareketler = @() } }
    return Send-Json $ctx (Get-OturumDetay ([int]$id))
  }
  Send-Json $ctx @{ hata = "Bilinmeyen istek" } 404
}

# ---------------- Sunucu dongusu ----------------
$dinleyici = New-Object System.Net.HttpListener
$dinleyici.Prefixes.Add("http://localhost:$Port/")
$dinleyici.Start()
Write-Host "Sunucu calisiyor: http://localhost:$Port  (durdurmak icin Ctrl+C)"

try {
  while ($dinleyici.IsListening) {
    $istek = $dinleyici.GetContextAsync()
    while (-not $istek.AsyncWaitHandle.WaitOne(200)) { }   # Ctrl+C calissin diye
    $ctx = $istek.Result
    $yol = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    try {
      if ($yol.StartsWith("api/")) {
        Invoke-Api $ctx $yol
      } else {
        if ([string]::IsNullOrEmpty($yol)) { $yol = "index.html" }
        $dosya = [IO.Path]::GetFullPath((Join-Path $kok $yol))
        if ($dosya.StartsWith($kok) -and (Test-Path $dosya -PathType Leaf)) {
          $tur = $turler[[IO.Path]::GetExtension($dosya).ToLower()]
          if (-not $tur) { $tur = "application/octet-stream" }
          Send-Yanit $ctx 200 ([IO.File]::ReadAllBytes($dosya)) $tur
        } else {
          Send-Yanit $ctx 404 ([Text.Encoding]::UTF8.GetBytes("404 - bulunamadi")) "text/plain; charset=utf-8"
        }
      }
      Write-Host "$($ctx.Request.HttpMethod) $($ctx.Response.StatusCode)  /$yol"
    } catch {
      Write-Warning "Hata /$yol : $($_.Exception.Message)"
      try { Send-Json $ctx @{ hata = $_.Exception.Message } 500 } catch { }
    }
  }
} finally {
  $dinleyici.Stop()
}
