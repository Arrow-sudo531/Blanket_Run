<#
.SYNOPSIS
  Creates the sign-in account of a volunteer for a deployed WarmMesh stack.

.DESCRIPTION
  Creates the Cognito user, to whom Cognito emails a temporary password. The account has no access yet:
  an administrator gives it the volunteer role in the portal, under Dispatch Management, Volunteers.

.EXAMPLE
  ./scripts/create-volunteer.ps1 -StackName warmmesh-dev -Email volunteer@example.org -Name "Their Name"
#>
param(
    [Parameter(Mandatory)] [string] $StackName,
    [Parameter(Mandatory)] [string] $Email,
    [Parameter(Mandatory)] [string] $Name
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/provision-user.ps1"

$outputs = Get-StackOutputs $StackName
Invoke-Aws cognito-idp admin-create-user --user-pool-id $outputs['UserPoolId'] --username $Email `
    --user-attributes "Name=email,Value=$Email" "Name=email_verified,Value=true" "Name=name,Value=$Name" `
    --desired-delivery-mediums EMAIL --output json | Out-Null
Write-Host "Created a sign-in account for $Name. Cognito has emailed a temporary password to them."
Write-Host 'Now register them in the portal, under Dispatch Management, Volunteers.'
