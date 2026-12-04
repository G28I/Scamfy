<#
.SYNOPSIS
  Manages an isolated, disposable local PostgreSQL 17 instance for Scamfy integration tests
  when Docker Engine is unavailable. Leaves any system PostgreSQL service (port 5432) untouched.
#>
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("start", "stop", "status", "bootstrap", "migrate", "reset-dir")]
  [string]$Action,

  [int]$Port = 55432,
  [string]$DataDir = $(Join-Path $env:TEMP "scamfy-pg17-integration-test"),
  [string]$PgBinDir = "C:\Program Files\PostgreSQL\17\bin",
  [string]$TestDbName = "scamfy_integration_test",
  [string]$BootstrapUser = "scamfy_bootstrap_admin",
  [string]$BootstrapPassword = "scamfy_bootstrap_local_only_pw",
  [string]$TestRole = "scamfy_test_role",
  [string]$TestPassword = "scamfy_test_local_only_pw",
  [string]$SentinelToken = "scamfy-isolated-pg17-test-v1"
)

$ErrorActionPreference = "Stop"
$initdb = Join-Path $PgBinDir "initdb.exe"
$pgCtl = Join-Path $PgBinDir "pg_ctl.exe"
$pgIsReady = Join-Path $PgBinDir "pg_isready.exe"
$psql = Join-Path $PgBinDir "psql.exe"
$logFile = Join-Path $DataDir "postgres-test.log"
$ownershipMarkerName = ".scamfy-test-cluster-owner"

function Assert-SafePort([int]$TargetPort) {
  if ($TargetPort -eq 5432) {
    throw "Refusing PostgreSQL operation on standard system port 5432. Use an isolated test port (e.g., 55432)."
  }
  if ($TargetPort -lt 1024 -or $TargetPort -gt 65535) {
    throw "Refusing PostgreSQL operation on invalid or privileged port $TargetPort. Must be 1024-65535 and not 5432."
  }
}

function Assert-NoReparsePointInPath([string]$TargetPath) {
  $current = [System.IO.Path]::GetFullPath($TargetPath).TrimEnd('\', '/')
  while (-not [string]::IsNullOrWhiteSpace($current)) {
    if (Test-Path -LiteralPath $current) {
      $item = Get-Item -LiteralPath $current -Force
      if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "Refusing operation: path '$current' (in '$TargetPath') is a symlink, junction, or reparse point."
      }
    }
    $parent = Split-Path -Parent $current
    if ([string]::IsNullOrWhiteSpace($parent) -or $parent -eq $current) {
      break
    }
    $current = $parent
  }
}

function Assert-SafeDataDirPath([string]$TargetPath) {
  $canonicalTarget = [System.IO.Path]::GetFullPath($TargetPath).TrimEnd('\', '/')
  $canonicalTemp = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd('\', '/')
  $leaf = Split-Path -Leaf $canonicalTarget

  if (-not $canonicalTarget.StartsWith($canonicalTemp + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing operation: DataDir '$canonicalTarget' is outside TEMP directory '$canonicalTemp'."
  }

  if (-not $leaf.StartsWith("scamfy-pg17-integration-test", [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing operation: DataDir leaf '$leaf' does not match expected 'scamfy-pg17-integration-test*' prefix."
  }

  Assert-NoReparsePointInPath $canonicalTemp
  Assert-NoReparsePointInPath $canonicalTarget

  return $canonicalTarget
}

function Assert-ClusterOwnershipMarker([string]$SafeDir, [int]$ExpectedPort) {
  $markerPath = Join-Path $SafeDir $ownershipMarkerName
  $pgVersionPath = Join-Path $SafeDir "PG_VERSION"
  $pgConfPath = Join-Path $SafeDir "postgresql.conf"

  if (!(Test-Path -LiteralPath $pgVersionPath) -or !(Test-Path -LiteralPath $pgConfPath)) {
    throw "Refusing operation: DataDir '$SafeDir' is missing PG_VERSION or postgresql.conf."
  }
  if (!(Test-Path -LiteralPath $markerPath)) {
    throw "Refusing operation: missing Scamfy test cluster ownership marker ($ownershipMarkerName) in '$SafeDir'."
  }

  $markerContent = ([System.IO.File]::ReadAllText($markerPath)).Trim()
  $expectedContent = "scamfy-isolated-test-cluster:$ExpectedPort"
  if ($markerContent -ne $expectedContent) {
    throw "Refusing operation: ownership marker mismatch in '$SafeDir' (expected '$expectedContent', found '$markerContent')."
  }
}

function Assert-LiveInstanceIdentity([string]$SafeDir, [int]$ExpectedPort) {
  $prevPgPassword = $env:PGPASSWORD
  $env:PGPASSWORD = $BootstrapPassword
  try {
    $liveDataDir = (& $psql -h 127.0.0.1 -p $ExpectedPort -U $BootstrapUser -d postgres -t -A -c "SHOW data_directory;" 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($liveDataDir)) {
      throw "Refusing operation: unable to verify live PostgreSQL data_directory on 127.0.0.1:$ExpectedPort as '$BootstrapUser'."
    }
    $canonicalLiveDir = [System.IO.Path]::GetFullPath($liveDataDir).TrimEnd('\', '/')
    if (-not $canonicalLiveDir.Equals($SafeDir, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw "Refusing operation: live PostgreSQL on 127.0.0.1:$ExpectedPort has data_directory '$canonicalLiveDir', expected '$SafeDir'."
    }

    $livePort = (& $psql -h 127.0.0.1 -p $ExpectedPort -U $BootstrapUser -d postgres -t -A -c "SHOW port;" 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $livePort -ne "$ExpectedPort") {
      throw "Refusing operation: live PostgreSQL port '$livePort' does not match expected port '$ExpectedPort'."
    }
  }
  finally {
    if ($null -eq $prevPgPassword) {
      Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
    }
    else {
      $env:PGPASSWORD = $prevPgPassword
    }
  }
}

function Assert-ValidPgIdentifier([string]$Value, [string]$Label) {
  if ($Value -notmatch '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$') {
    throw "Refusing PostgreSQL operation: invalid identifier for $Label."
  }
}

function Invoke-Bootstrap {
  Assert-ValidPgIdentifier $BootstrapUser "BootstrapUser"
  Assert-ValidPgIdentifier $TestRole "TestRole"
  Assert-ValidPgIdentifier $TestDbName "TestDbName"

  $prevPgPassword = $env:PGPASSWORD
  $env:PGPASSWORD = $BootstrapPassword
  try {
    $sql = @'
SELECT format('CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT', :'test_role', :'test_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'test_role')\gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT', :'test_role', :'test_password')
WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'test_role')\gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'test_db', :'test_role')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'test_db')\gexec
'@
    $sql | & $psql -h 127.0.0.1 -p $Port -U $BootstrapUser -d postgres -v ON_ERROR_STOP=1 -v "test_role=$TestRole" -v "test_password=$TestPassword" -v "test_db=$TestDbName" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to bootstrap test role/database." }

    $sentinelSql = @'
SELECT format('CREATE SCHEMA IF NOT EXISTS scamfy_test_meta AUTHORIZATION %I', :'bootstrap_user')\gexec
REVOKE ALL ON SCHEMA scamfy_test_meta FROM PUBLIC;
CREATE TABLE IF NOT EXISTS scamfy_test_meta._scamfy_test_instance_sentinel (
  id INTEGER PRIMARY KEY,
  sentinel_token TEXT NOT NULL,
  provisioned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
SELECT format('ALTER TABLE scamfy_test_meta._scamfy_test_instance_sentinel OWNER TO %I', :'bootstrap_user')\gexec
REVOKE ALL ON TABLE scamfy_test_meta._scamfy_test_instance_sentinel FROM PUBLIC;
INSERT INTO scamfy_test_meta._scamfy_test_instance_sentinel (id, sentinel_token)
VALUES (1, :'sentinel_token')
ON CONFLICT (id) DO UPDATE SET sentinel_token = EXCLUDED.sentinel_token, provisioned_at = NOW();
SELECT format('GRANT USAGE ON SCHEMA scamfy_test_meta TO %I', :'test_role')\gexec
SELECT format('GRANT SELECT ON scamfy_test_meta._scamfy_test_instance_sentinel TO %I', :'test_role')\gexec
'@
    $sentinelSql | & $psql -h 127.0.0.1 -p $Port -U $BootstrapUser -d $TestDbName -v ON_ERROR_STOP=1 -v "bootstrap_user=$BootstrapUser" -v "test_role=$TestRole" -v "sentinel_token=$SentinelToken" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to provision test sentinel table." }
  }
  finally {
    if ($null -eq $prevPgPassword) {
      Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
    }
    else {
      $env:PGPASSWORD = $prevPgPassword
    }
  }
}

Assert-SafePort $Port
if ($Action -in @("start", "bootstrap")) {
  Assert-ValidPgIdentifier $BootstrapUser "BootstrapUser"
  Assert-ValidPgIdentifier $TestRole "TestRole"
  Assert-ValidPgIdentifier $TestDbName "TestDbName"
}

switch ($Action) {
  "start" {
    if (!(Test-Path $initdb) -or !(Test-Path $pgCtl)) {
      throw "PostgreSQL 17 binaries not found in $PgBinDir"
    }
    $safeDir = Assert-SafeDataDirPath $DataDir
    $pidFile = Join-Path $safeDir "postmaster.pid"

    if (Test-Path -LiteralPath (Join-Path $safeDir "PG_VERSION")) {
      Assert-ClusterOwnershipMarker $safeDir $Port
    }
    else {
      $pwFile = "$safeDir.bootstrap.pw"
      [System.IO.File]::WriteAllText($pwFile, $BootstrapPassword)
      try {
        & $initdb -D $safeDir -U $BootstrapUser --auth=scram-sha-256 --pwfile="$pwFile" --encoding=UTF8 --no-locale | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "initdb failed." }
      }
      finally {
        Remove-Item -Force $pwFile -ErrorAction SilentlyContinue
      }
      Add-Content -Path (Join-Path $safeDir "postgresql.conf") -Value "`nlisten_addresses = '127.0.0.1'`nport = $Port`nfsync = off`nsynchronous_commit = off`n"
      [System.IO.File]::WriteAllText((Join-Path $safeDir $ownershipMarkerName), "scamfy-isolated-test-cluster:$Port")
    }

    & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
    if ($LASTEXITCODE -eq 0) {
      if (!(Test-Path -LiteralPath $pidFile)) {
        throw "Refusing start: an unrelated service or PostgreSQL instance is already listening on 127.0.0.1:$Port without postmaster.pid in '$safeDir'."
      }
    }
    else {
      Start-Process -FilePath $pgCtl -ArgumentList "-D", "`"$safeDir`"", "-l", "`"$logFile`"", "-o", "`"-h 127.0.0.1 -p $Port`"", "start" -WindowStyle Hidden
    }

    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
      & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
      Start-Sleep -Seconds 1
    }
    if (!$ready) { throw "Isolated PostgreSQL test instance failed readiness check on 127.0.0.1:$Port" }

    Assert-LiveInstanceIdentity $safeDir $Port
    Invoke-Bootstrap
    Write-Output "Isolated PostgreSQL 17 test instance ready on 127.0.0.1:$Port (DB: $TestDbName, Role: $TestRole)"
  }
  "bootstrap" {
    if (!(Test-Path $psql)) {
      throw "PostgreSQL 17 binaries not found in $PgBinDir"
    }
    $safeDir = Assert-SafeDataDirPath $DataDir
    Assert-ClusterOwnershipMarker $safeDir $Port
    Assert-LiveInstanceIdentity $safeDir $Port
    Invoke-Bootstrap
    Write-Output "Test role, database, and sentinel provisioned on 127.0.0.1:$Port"
  }
  "migrate" {
    if ($env:SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS -ne "true") {
      throw "Migration blocked: SCAMFY_ALLOW_DESTRUCTIVE_DB_TESTS must be 'true'."
    }
    if ([string]::IsNullOrWhiteSpace($env:TEST_DATABASE_URL)) {
      throw "Migration blocked: TEST_DATABASE_URL must be explicitly set."
    }
    $scamfyRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
    $verifyScript = Join-Path $PSScriptRoot "verify-test-db.cjs"
    if (!(Test-Path -LiteralPath $verifyScript)) {
      throw "Migration blocked: verify-test-db.cjs not found."
    }

    Push-Location $scamfyRoot
    try {
      node $verifyScript
      if ($LASTEXITCODE -ne 0) {
        throw "Migration blocked: verify-test-db.cjs failed live database identity/role/sentinel verification."
      }

      $prevDbUrl = $env:DATABASE_URL
      try {
        $env:DATABASE_URL = $env:TEST_DATABASE_URL
        npx prisma migrate deploy
        if ($LASTEXITCODE -ne 0) { throw "prisma migrate deploy failed." }
      }
      finally {
        if ($null -eq $prevDbUrl) {
          Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
        }
        else {
          $env:DATABASE_URL = $prevDbUrl
        }
      }
    }
    finally {
      Pop-Location
    }
  }
  "stop" {
    if (!(Test-Path $pgCtl)) {
      throw "PostgreSQL 17 binaries not found in $PgBinDir"
    }
    $safeDir = Assert-SafeDataDirPath $DataDir
    if (Test-Path -LiteralPath (Join-Path $safeDir "postmaster.pid")) {
      Start-Process -FilePath $pgCtl -ArgumentList "-D", "`"$safeDir`"", "-w", "-m", "fast", "stop" -WindowStyle Hidden
      Start-Sleep -Seconds 2
    }
    Write-Output "Isolated PostgreSQL 17 test instance stopped."
  }
  "status" {
    if (!(Test-Path $pgIsReady)) {
      throw "PostgreSQL 17 binaries not found in $PgBinDir"
    }
    & $pgIsReady -h 127.0.0.1 -p $Port
    exit $LASTEXITCODE
  }
  "reset-dir" {
    if (!(Test-Path $pgIsReady)) {
      throw "PostgreSQL 17 binaries not found in $PgBinDir"
    }
    $safeDir = Assert-SafeDataDirPath $DataDir
    if (!(Test-Path -LiteralPath $safeDir)) {
      Write-Output "Isolated PostgreSQL 17 test data directory does not exist."
      break
    }

    & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
    if ($LASTEXITCODE -eq 0 -or (Test-Path -LiteralPath (Join-Path $safeDir "postmaster.pid"))) {
      throw "Refusing reset-dir while PostgreSQL instance is active or postmaster.pid exists. Run '-Action stop' first."
    }

    Assert-ClusterOwnershipMarker $safeDir $Port
    Assert-NoReparsePointInPath $safeDir

    Remove-Item -Recurse -Force -LiteralPath $safeDir
    Write-Output "Isolated PostgreSQL 17 test data directory removed."
  }
}
