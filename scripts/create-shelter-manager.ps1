<#
.SYNOPSIS
  Creates the account of a shelter manager for a deployed WarmMesh stack.

.DESCRIPTION
  An administrator registers the shelter in the portal first; its ID is on the shelter's page. Someone
  with AWS access to the stack then runs this script. It looks the shelter up, creates the Cognito user
  (Cognito emails a temporary password), adds it to the SHELTER group, and writes the Users record that
  links it to the shelter. The organization comes from the shelter, so the two cannot disagree.

.EXAMPLE
  ./scripts/create-shelter-manager.ps1 -StackName warmmesh-dev -Email manager@example.org -Name "S. Manager" -ShelterId SHL-0123456789ABCDEF
#>
param(
    [Parameter(Mandatory)] [string] $StackName,
    [Parameter(Mandatory)] [string] $Email,
    [Parameter(Mandatory)] [string] $Name,
    [Parameter(Mandatory)] [ValidatePattern('^SHL-[A-Z0-9]+$')] [string] $ShelterId
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/provision-user.ps1"

$outputs = Get-StackOutputs $StackName
$found = Invoke-AwsWithJson @{ shelterId = @{ S = $ShelterId } } '--key' `
    @('dynamodb', 'get-item', '--table-name', $outputs['SheltersTableName'], '--output', 'json') | Out-String
if (-not $found.Trim()) { throw "There is no shelter $ShelterId in $StackName." }
$shelter = ($found | ConvertFrom-Json).Item

$userId = New-WarmMeshUser $outputs $Email $Name 'SHELTER' $shelter.organizationId.S $ShelterId
Write-Host "Created shelter manager $userId for $($shelter.name.S). Cognito has emailed a temporary password to them."
