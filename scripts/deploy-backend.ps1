<#
.SYNOPSIS
  Checks, builds and deploys the WarmMesh backend.

.DESCRIPTION
  With -PrepareOnly it runs every check and builds the Lambda package without contacting AWS.
  Otherwise it goes on to show the target account and the planned changes, and deploys only after you
  confirm them. Deploying creates billable AWS resources.

.EXAMPLE
  ./scripts/deploy-backend.ps1 -PrepareOnly
.EXAMPLE
  ./scripts/deploy-backend.ps1 -Region ap-south-1
.EXAMPLE
  ./scripts/deploy-backend.ps1 -Region ap-south-1 -WebOrigin https://main.example.amplifyapp.com
#>
param(
    [ValidateSet('dev', 'staging', 'prod')] [string] $Stage = 'dev',
    [string] $Region,
    # Left out, an existing stack keeps its current value and a new one gets the template default.
    [ValidatePattern('^https?://[^/]+$')] [string] $WebOrigin,
    # The organization whose administrators review shelters that sign up. Needed once to open sign-up.
    [ValidatePattern('^[A-Za-z0-9_-]{3,64}$')] [string] $SignupOrganizationId,
    [switch] $PrepareOnly
)
$ErrorActionPreference = 'Stop'

if (-not $PrepareOnly -and -not $Region) { throw 'Give the AWS region to deploy to, such as -Region ap-south-1.' }
$tools = @('java', 'mvn', 'npm', 'sam')
if (-not $PrepareOnly) { $tools += 'aws' }
$missing = $tools | Where-Object { -not (Get-Command $_ -ErrorAction SilentlyContinue) }
if ($missing) { throw "Install these first: $($missing -join ', ')." }

if (-not $PrepareOnly) {
    $account = & aws sts get-caller-identity --query Account --output text
    if ($LASTEXITCODE -ne 0) { throw 'No working AWS credentials. Sign in with the AWS CLI first.' }
}

& (Join-Path $PSScriptRoot 'check.ps1')
if ($LASTEXITCODE -ne 0) { throw 'Checks failed; nothing was deployed.' }

Push-Location (Join-Path $PSScriptRoot '../backend')
try {
    & sam build
    if ($LASTEXITCODE -ne 0) { throw 'sam build failed; nothing was deployed.' }
    if ($PrepareOnly) {
        Write-Host 'Ready to deploy. Nothing was sent to AWS.'
        return
    }

    $stack = "warmmesh-$Stage"
    Write-Host "Deploying $stack to account $account in $Region."
    $overrides = @("Stage=$Stage")
    if ($WebOrigin) { $overrides += "WebOrigin=$WebOrigin" }
    if ($SignupOrganizationId) { $overrides += "SignupOrganizationId=$SignupOrganizationId" }
    & sam deploy --stack-name $stack --region $Region --resolve-s3 --capabilities CAPABILITY_IAM `
        --confirm-changeset --no-fail-on-empty-changeset --parameter-overrides @overrides
    if ($LASTEXITCODE -ne 0) { throw 'Deployment failed or was declined.' }
} finally {
    Pop-Location
}
