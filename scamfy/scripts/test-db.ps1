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

if (!(Test-Path $initdb) -or !(Test-Path $pgCtl)) {
  throw "PostgreSQL 17 binaries not found in $PgBinDir"
}

function Assert-SafeDataDirPath([string]$TargetPath) {
  $canonicalTarget = [System.IO.Path]::GetFullPath($TargetPath)
  $canonicalTemp = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd('\', '/')
  $leaf = Split-Path -Leaf $canonicalTarget

  if (-not $canonicalTarget.StartsWith($canonicalTemp + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing destructive cleanup: DataDir '$canonicalTarget' is outside TEMP directory '$canonicalTemp'."
  }

  if (-not $leaf.StartsWith("scamfy-pg17-integration-test", [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing destructive cleanup: DataDir leaf '$leaf' does not match expected 'scamfy-pg17-integration-test*' prefix."
  }

  if (Test-Path $canonicalTarget) {
    $item = Get-Item -LiteralPath $canonicalTarget -Force
    if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
      throw "Refusing destructive cleanup: DataDir '$canonicalTarget' is a symlink, junction, or reparse point."
    }
  }

  return $canonicalTarget
}

function Invoke-Bootstrap {
  $env:PGPASSWORD = $TestPassword
  $sql = @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$TestRole') THEN
    CREATE ROLE $TestRole WITH LOGIN PASSWORD '$TestPassword' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
`$`$;
SELECT 'CREATE DATABASE $TestDbName OWNER $TestRole'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$TestDbName')\gexec
"@
  $sql | & $psql -h 127.0.0.1 -p $Port -U postgres -d postgres -v ON_ERROR_STOP=1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed to bootstrap test role/database." }

  $sentinelSql = @"
CREATE SCHEMA IF NOT EXISTS scamfy_test_meta AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA scamfy_test_meta FROM PUBLIC;
CREATE TABLE IF NOT EXISTS scamfy_test_meta._scamfy_test_instance_sentinel (
  id INTEGER PRIMARY KEY,
  sentinel_token TEXT NOT NULL,
  provisioned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE scamfy_test_meta._scamfy_test_instance_sentinel OWNER TO postgres;
REVOKE ALL ON TABLE scamfy_test_meta._scamfy_test_instance_sentinel FROM PUBLIC;
INSERT INTO scamfy_test_meta._scamfy_test_instance_sentinel (id, sentinel_token)
VALUES (1, '$SentinelToken')
ON CONFLICT (id) DO UPDATE SET sentinel_token = EXCLUDED.sentinel_token, provisioned_at = NOW();
GRANT USAGE ON SCHEMA scamfy_test_meta TO $TestRole;
GRANT SELECT ON scamfy_test_meta._scamfy_test_instance_sentinel TO $TestRole;
"@
  $sentinelSql | & $psql -h 127.0.0.1 -p $Port -U postgres -d $TestDbName -v ON_ERROR_STOP=1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed to provision test sentinel table." }
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

switch ($Action) {
  "start" {
    $safeDir = Assert-SafeDataDirPath $DataDir
    if (!(Test-Path (Join-Path $safeDir "PG_VERSION"))) {
      $pwFile = "$safeDir.bootstrap.pw"
      [System.IO.File]::WriteAllText($pwFile, $TestPassword)
      try {
        & $initdb -D $safeDir -U postgres --auth=scram-sha-256 --pwfile="$pwFile" --encoding=UTF8 --no-locale | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "initdb failed." }
      } finally {
        Remove-Item -Force $pwFile -ErrorAction SilentlyContinue
      }
      Add-Content -Path (Join-Path $safeDir "postgresql.conf") -Value "`nlisten_addresses = '127.0.0.1'`nport = $Port`nfsync = off`nsynchronous_commit = off`n"
      [System.IO.File]::WriteAllText((Join-Path $safeDir $ownershipMarkerName), "scamfy-isolated-test-cluster:$Port")
    }

    & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
    if ($LASTEXITCODE -ne 0) {
      Start-Process -FilePath $pgCtl -ArgumentList "-D", "`"$safeDir`"", "-l", "`"$logFile`"", "-o", "`"-h 127.0.0.1 -p $Port`"", "start" -WindowStyle Hidden
    }

    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
      & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
      Start-Sleep -Seconds 1
    }
    if (!$ready) { throw "Isolated PostgreSQL test instance failed readiness check on 127.0.0.1:$Port" }

    Invoke-Bootstrap
    Write-Output "Isolated PostgreSQL 17 test instance ready on 127.0.0.1:$Port (DB: $TestDbName, Role: $TestRole)"
  }
  "bootstrap" {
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
    Push-Location $scamfyRoot
    try {
      npx tsx -e "import { verifyTestDatabaseClient, createVerifiedTestPrismaClient } from './lib/testing/db-guard'; (async () => { const c = await createVerifiedTestPrismaClient(); await c.`$disconnect(); })().catch((e) => { console.error(e.message); process.exit(1); });"
      if ($LASTEXITCODE -ne 0) {
        # Fallback if tsx is not installed: use node + compiled/inline check via vitest or regex URL check
        node -e "const u = new URL(process.env.TEST_DATABASE_URL); const app = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null; if (!['127.0.0.1','localhost','::1'].includes(u.hostname)) throw new Error('Non-local host'); if (app && u.href === app.href) throw new Error('Matches DATABASE_URL'); console.log('Guard pre-check passed for', u.hostname + ':' + (u.port || '5432') + u.pathname);"
        if ($LASTEXITCODE -ne 0) { throw "Migration guard pre-check failed." }
      }
      $prevDbUrl = $env:DATABASE_URL
      try {
        $env:DATABASE_URL = $env:TEST_DATABASE_URL
        npx prisma migrate deploy
        if ($LASTEXITCODE -ne 0) { throw "prisma migrate deploy failed." }
      } finally {
        if ($null -eq $prevDbUrl) {
          Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue
        } else {
          $env:DATABASE_URL = $prevDbUrl
        }
      }
    } finally {
      Pop-Location
    }
  }
  "stop" {
    $safeDir = Assert-SafeDataDirPath $DataDir
    if (Test-Path (Join-Path $safeDir "postmaster.pid")) {
      Start-Process -FilePath $pgCtl -ArgumentList "-D", "`"$safeDir`"", "-w", "-m", "fast", "stop" -WindowStyle Hidden
      Start-Sleep -Seconds 2
    }
    Write-Output "Isolated PostgreSQL 17 test instance stopped."
  }
  "status" {
    & $pgIsReady -h 127.0.0.1 -p $Port
    exit $LASTEXITCODE
  }
  "reset-dir" {
    $safeDir = Assert-SafeDataDirPath $DataDir
    if (!(Test-Path $safeDir)) {
      Write-Output "Isolated PostgreSQL 17 test data directory does not exist."
      break
    }

    & $pgIsReady -h 127.0.0.1 -p $Port -q 2>$null
    if ($LASTEXITCODE -eq 0 -or (Test-Path (Join-Path $safeDir "postmaster.pid"))) {
      throw "Refusing reset-dir while PostgreSQL instance is active or postmaster.pid exists. Run '-Action stop' first."
    }

    $markerPath = Join-Path $safeDir $ownershipMarkerName
    $pgVersionPath = Join-Path $safeDir "PG_VERSION"
    if (!(Test-Path $markerPath) -or !(Test-Path $pgVersionPath)) {
      throw "Refusing reset-dir: missing Scamfy test cluster ownership marker ($ownershipMarkerName) or PG_VERSION."
    }

    Remove-Item -Recurse -Force -LiteralPath $safeDir
    Write-Output "Isolated PostgreSQL 17 test data directory removed."
  }
}
