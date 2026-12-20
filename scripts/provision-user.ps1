# Shared by create-admin.ps1 and create-shelter-manager.ps1, which dot-source it. Not a script to run.

function Invoke-Aws {
    $output = & aws @args
    if ($LASTEXITCODE -ne 0) { throw "aws $($args[0]) $($args[1]) failed." }
    $output
}

function Get-StackOutputs([string] $StackName) {
    $outputs = @{}
    (Invoke-Aws cloudformation describe-stacks --stack-name $StackName --output json | Out-String | ConvertFrom-Json).Stacks[0].Outputs |
        ForEach-Object { $outputs[$_.OutputKey] = $_.OutputValue }
    $outputs
}

# Passes JSON as a file, because Windows PowerShell drops the quotes from JSON arguments.
function Invoke-AwsWithJson([hashtable] $Json, [string] $Option, [string[]] $Arguments) {
    $file = New-TemporaryFile
    try {
        [IO.File]::WriteAllText($file.FullName, ($Json | ConvertTo-Json -Depth 5))
        Invoke-Aws @Arguments $Option "file://$($file.FullName)"
    } finally {
        Remove-Item -LiteralPath $file.FullName
    }
}

# Creates the Cognito user, adds it to the group of its role, and writes the Users record. The API
# requires the group and the record to agree. Returns the user ID.
function New-WarmMeshUser([hashtable] $Outputs, [string] $Email, [string] $Name, [string] $Role, [string] $OrganizationId, [string] $ShelterId) {
    $poolId = $Outputs['UserPoolId']
    $user = (Invoke-Aws cognito-idp admin-create-user --user-pool-id $poolId --username $Email `
            --user-attributes "Name=email,Value=$Email" "Name=email_verified,Value=true" "Name=name,Value=$Name" `
            --desired-delivery-mediums EMAIL --output json | Out-String | ConvertFrom-Json).User
    $userId = ($user.Attributes | Where-Object Name -eq 'sub').Value
    Invoke-Aws cognito-idp admin-add-user-to-group --user-pool-id $poolId --username $Email --group-name $Role | Out-Null

    $item = @{
        userId         = @{ S = $userId }
        name           = @{ S = $Name }
        email          = @{ S = $Email }
        role           = @{ S = $Role }
        organizationId = @{ S = $OrganizationId }
        createdAt      = @{ S = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'") }
    }
    if ($ShelterId) { $item['shelterId'] = @{ S = $ShelterId } }
    Invoke-AwsWithJson $item '--item' @('dynamodb', 'put-item', '--table-name', $Outputs['UsersTableName']) | Out-Null
    $userId
}
