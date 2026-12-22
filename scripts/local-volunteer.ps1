<#
.SYNOPSIS
  Acts as a volunteer against the local API, for trying deliveries without a phone.

.DESCRIPTION
  DEVELOPMENT ONLY. Signs in with a test account and calls the same endpoints as the app in mobile/. It only ever
  talks to this computer.

.PARAMETER DataDirectory
  Local API data folder if you used --data. Defaults to backend/.local-db.

.PARAMETER Action
  available  Orders this volunteer could claim
  mine       Their deliveries, with any new plan that waits for them
  claim      Claim an order
  arrive     Report arrival at the shelter
  code       Make the code that the shelter scans, as text to paste. It replaces the one before it
  problem    Report a problem (needs -Reason)
  cancel     Give a claimed delivery back before pickup (needs -Reason)
  accept     Accept the plan that waits for this delivery
  decline    Decline it (needs -Reason)

.EXAMPLE
  ./scripts/local-volunteer.ps1 available
.EXAMPLE
  ./scripts/local-volunteer.ps1 claim DEL-0123456789ABCDEF -Email volunteer.b@warmmesh.test
#>
param(
    [Parameter(Position = 0)] [ValidateSet('available', 'mine', 'claim', 'arrive', 'code', 'problem', 'cancel', 'accept', 'decline')] [string] $Action = 'available',
    [Parameter(Position = 1)] [string] $DeliveryId,
    [string] $Reason,
    [string] $Email = 'volunteer@warmmesh.test',
    [string] $Password,
    [string] $DataDirectory = (Join-Path $PSScriptRoot '../backend/.local-db'),
    [int] $Port = 3001
)
$ErrorActionPreference = 'Stop'
$api = "http://localhost:$Port"

function Invoke-Api([string] $Method, [string] $Path, [hashtable] $Body) {
    $request = @{ Method = $Method; Uri = "$api$Path"; Headers = @{}; ContentType = 'application/json' }
    if ($script:token) { $request.Headers['Authorization'] = "Bearer $script:token" }
    if ($Method -eq 'POST') { $request.Headers['Idempotency-Key'] = [guid]::NewGuid().ToString() }
    if ($Body) { $request.Body = $Body | ConvertTo-Json -Depth 5 }
    try {
        Invoke-RestMethod @request
    } catch {
        $message = $_.Exception.Message
        if ($_.ErrorDetails.Message) {
            $refusal = $_.ErrorDetails.Message | ConvertFrom-Json
            if ($refusal.error) { $message = "$($refusal.error.code): $($refusal.error.message)" }
        }
        Write-Host $message -ForegroundColor Red
        exit 1
    }
}

function Show-Deliveries($Deliveries, [string] $Empty) {
    if (-not $Deliveries) { Write-Host $Empty; return }
    $Deliveries | ForEach-Object {
        [pscustomobject]@{
            Delivery = $_.deliveryId; Status = $_.status; Supplies = "$($_.quantity) $($_.itemType)"
            From = $_.centre.name; To = $_.shelter.name; Plan = $_.openPlanId
        }
    } | Format-Table -AutoSize | Out-String -Width 220 | Write-Host
}

if (-not $Password) {
    $file = Join-Path $DataDirectory 'seed-passwords.local.json'
    if (Test-Path -LiteralPath $file) {
        $Password = (Get-Content -LiteralPath $file -Raw | ConvertFrom-Json).$Email
    }
    if (-not $Password) {
        throw 'No local seed password found. Start the updated local API and check -DataDirectory and -Email.'
    }
}
$script:token = (Invoke-Api POST '/local-auth/login' @{ email = $Email; password = $Password }).accessToken

if ($Action -eq 'available') {
    Show-Deliveries (Invoke-Api GET '/deliveries/available').items 'No orders that this volunteer could claim.'
    return
}
if ($Action -eq 'mine') {
    Show-Deliveries (Invoke-Api GET '/deliveries/mine').items 'No deliveries.'
    return
}
if (-not $DeliveryId) { throw "Give the ID of the delivery: ./scripts/local-volunteer.ps1 $Action DEL-..." }
if ($Action -in 'problem', 'cancel', 'decline' -and -not $Reason) { throw 'Give a reason with -Reason.' }

if ($Action -eq 'code') {
    (Invoke-Api POST "/deliveries/$DeliveryId/qr-token").verificationCode
    return
}
if ($Action -eq 'claim') {
    # From the list, because an order that somebody else has just claimed can no longer be read. The API then says so.
    $delivery = (Invoke-Api GET '/deliveries/available').items | Where-Object deliveryId -eq $DeliveryId
    $version = if ($delivery) { $delivery.version } else { 1 }
    $result = Invoke-Api POST "/deliveries/$DeliveryId/claim" @{ version = $version }
} else {
    $delivery = Invoke-Api GET "/deliveries/$DeliveryId"
    $result = switch ($Action) {
        'arrive' { Invoke-Api POST "/deliveries/$DeliveryId/arrived" @{ version = $delivery.version } }
        'problem' { Invoke-Api POST "/deliveries/$DeliveryId/report-disruption" @{ version = $delivery.version; reason = $Reason } }
        'cancel' { Invoke-Api POST "/deliveries/$DeliveryId/cancel" @{ version = $delivery.version; reason = $Reason } }
        'accept' {
            if (-not $delivery.openPlanId) { throw 'No plan waits for this delivery.' }
            $plan = Invoke-Api GET "/reallocation-plans/$($delivery.openPlanId)"
            Invoke-Api POST "/reallocation-plans/$($plan.planId)/accept" @{ version = $plan.version } | Out-Null
            Write-Host 'Plan accepted. The deliveries now are:'
            (Invoke-Api GET '/deliveries/mine').items
        }
        'decline' {
            if (-not $delivery.openPlanId) { throw 'No plan waits for this delivery.' }
            $plan = Invoke-Api GET "/reallocation-plans/$($delivery.openPlanId)"
            Invoke-Api POST "/reallocation-plans/$($plan.planId)/decline" @{ version = $plan.version; reason = $Reason } | Out-Null
            Invoke-Api GET "/deliveries/$DeliveryId"
        }
    }
}
Show-Deliveries $result 'Done.'
