<#
.SYNOPSIS
  Resets the public demonstration of a deployed WarmMesh stack and fills it again.

.DESCRIPTION
  Deletes every record of the organization org-warmmesh-demo, and nothing else, then recreates its
  fictional collection centres, shelters, requests, volunteers and deliveries at every stage, through the
  API's own code running on this computer with your AWS credentials. The demonstration's sign-in accounts
  are replaced; their addresses are on example.com, so Cognito sends no email.

  The three published passwords are kept in demo-accounts.local.json, which git ignores. The first run
  creates it. The homepage shows them from the Amplify variables this script prints.

.EXAMPLE
  ./scripts/demo-data.ps1 -StackName warmmesh-dev -Region ap-south-1
#>
param(
    [Parameter(Mandatory)] [string] $StackName,
    [Parameter(Mandatory)] [string] $Region
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/provision-user.ps1"

$file = Join-Path $PSScriptRoot '../demo-accounts.local.json'
if (-not (Test-Path $file)) {
    # Long enough for the pool's policy; demonstration passwords are public, so they need not be secret.
    function New-DemoPassword([string] $Word) { "Demo-$Word-" + (Get-Random -Minimum 100000 -Maximum 999999) + 'Wm' }
    [ordered]@{ admin = New-DemoPassword 'Admin'; shelter = New-DemoPassword 'Shelter'; volunteer = New-DemoPassword 'Volunteer' } |
        ConvertTo-Json | Set-Content -Encoding utf8 $file
}
$passwords = Get-Content $file -Raw | ConvertFrom-Json

$env:AWS_REGION = $Region
$function = (Invoke-Aws cloudformation describe-stack-resource --stack-name $StackName --region $Region `
        --logical-resource-id ApiFunction --query StackResourceDetail.PhysicalResourceId --output text).Trim()
$variables = (Invoke-Aws lambda get-function-configuration --function-name $function --region $Region `
        --query Environment.Variables --output json | Out-String | ConvertFrom-Json)
$saved = @{}
foreach ($name in $variables.PSObject.Properties.Name) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name)
    [Environment]::SetEnvironmentVariable($name, $variables.$name)
}
# The AWS SDK for Java does not read every kind of CLI sign-in, so it gets the CLI's credentials for this run.
$credentials = Invoke-Aws configure export-credentials --output json | Out-String | ConvertFrom-Json
$env:AWS_ACCESS_KEY_ID = $credentials.AccessKeyId
$env:AWS_SECRET_ACCESS_KEY = $credentials.SecretAccessKey
if ($credentials.SessionToken) { $env:AWS_SESSION_TOKEN = $credentials.SessionToken }
$env:DEMO_ADMIN_PASSWORD = $passwords.admin
$env:DEMO_SHELTER_PASSWORD = $passwords.shelter
$env:DEMO_VOLUNTEER_PASSWORD = $passwords.volunteer

Push-Location (Join-Path $PSScriptRoot '../backend')
try {
    & mvn -q test-compile exec:java '-Dwarmmesh.main=com.warmmesh.local.DemoData'
    if ($LASTEXITCODE -ne 0) { throw 'The demonstration could not be filled. See the output above.' }
} finally {
    Pop-Location
    foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name]) }
    Remove-Item Env:DEMO_ADMIN_PASSWORD, Env:DEMO_SHELTER_PASSWORD, Env:DEMO_VOLUNTEER_PASSWORD, Env:AWS_REGION, `
        Env:AWS_ACCESS_KEY_ID, Env:AWS_SECRET_ACCESS_KEY, Env:AWS_SESSION_TOKEN -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host 'The demonstration is ready. The homepage shows it once these Amplify variables are set:'
Write-Host '  VITE_DEMO_ORGANIZATION_ID = org-warmmesh-demo'
Write-Host '  VITE_DEMO_ADMIN_EMAIL     = demo.admin@example.com'
Write-Host '  VITE_DEMO_SHELTER_EMAIL   = demo.shelter@example.com'
Write-Host '  VITE_DEMO_VOLUNTEER_EMAIL = demo.volunteer@example.com'
Write-Host "  VITE_DEMO_ADMIN_PASSWORD, VITE_DEMO_SHELTER_PASSWORD, VITE_DEMO_VOLUNTEER_PASSWORD: from $((Resolve-Path $file).Path)"
