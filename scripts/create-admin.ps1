<#
.SYNOPSIS
  Creates an administrator for a deployed WarmMesh stack.

.DESCRIPTION
  Only shelters can sign up, and nobody can give themselves a role. This script, run by someone with
  AWS access to the stack, is how administrators come to exist. It creates the Cognito user (Cognito
  emails a temporary password), adds it to the ADMIN group, and writes the Users record that links it
  to an organization.

.EXAMPLE
  ./scripts/create-admin.ps1 -StackName warmmesh-dev -Email admin@example.org -Name "A. Admin" -OrganizationId org-city-relief
#>
param(
    [Parameter(Mandatory)] [string] $StackName,
    [Parameter(Mandatory)] [string] $Email,
    [Parameter(Mandatory)] [string] $Name,
    [Parameter(Mandatory)] [ValidatePattern('^[A-Za-z0-9_-]{3,64}$')] [string] $OrganizationId
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/provision-user.ps1"

$userId = New-WarmMeshUser (Get-StackOutputs $StackName) $Email $Name 'ADMIN' $OrganizationId
Write-Host "Created administrator $userId in $OrganizationId. Cognito has emailed a temporary password to them."
