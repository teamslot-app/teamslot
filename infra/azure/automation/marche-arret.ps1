param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('stop-vm', 'stop-aks', 'start-aks', 'verify')]
    [string] $Action,

    [Parameter(Mandatory = $true)]
    [guid] $SubscriptionId
)

$ErrorActionPreference = 'Stop'

function Test-ScheduleWindow {
    param([string] $Operation, [datetimeoffset] $Now)
    $hour = $Now.ToUniversalTime().Hour
    switch ($Operation) {
        'stop-vm' { return ($hour -ge 22) }
        'stop-aks' { return ($hour -ge 23 -or $hour -lt 7) }
        'start-aks' { return ($hour -ge 8 -and $hour -lt 11) }
        'verify' { return $true }
        default { return $false }
    }
}

function Test-HoldTonight {
    param([string] $HoldUntil, [datetimeoffset] $Now)
    $hold = [datetime]::MinValue
    if (-not [datetime]::TryParseExact($HoldUntil, 'yyyy-MM-dd',
            [cultureinfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$hold)) {
        throw 'Date de report invalide : arrêt annulé.'
    }
    $evening = $Now.ToUniversalTime().AddHours(-7).Date
    return ($evening -le $hold.Date)
}

function Get-VmOperation {
    param([string] $Tag, [string] $PowerState)
    if ($Tag -cne 'oui') { return $null }
    if ($PowerState -in @('PowerState/running', 'PowerState/stopped')) { return 'deallocate' }
    return $null
}

function Get-AksOperation {
    param([string] $Operation, [string] $PowerState, [string] $ProvisioningState)
    if ($ProvisioningState -ne 'Succeeded') { return $null }
    if ($Operation -eq 'stop-aks' -and $PowerState -eq 'Running') { return 'stop' }
    if ($Operation -eq 'start-aks' -and $PowerState -eq 'Stopped') { return 'start' }
    return $null
}

function Invoke-Arm {
    param([ValidateSet('GET','POST')] [string] $Method, [string] $Path, [string] $ResourceLabel)
    $response = Invoke-AzRestMethod -Method $Method -Path $Path
    $code = [int]$response.StatusCode
    if ($code -eq 404 -and $Method -eq 'GET') {
        Write-Warning "$ResourceLabel absent : rien à faire."
        return $null
    }
    if ($code -lt 200 -or $code -ge 300) {
        throw "$ResourceLabel : opération ARM refusée (HTTP $code)."
    }
    if ($Method -eq 'POST') {
        Write-Output "$ResourceLabel : demande ARM acceptée (HTTP $code). Vérifier l'état final dans Azure."
        return
    }
    return ($response.Content | ConvertFrom-Json)
}

function Stop-Siem {
    param([string] $Subscription, [bool] $VerifyOnly)
    $vm = "/subscriptions/$Subscription/resourceGroups/rg-teamslot-siem/providers/Microsoft.Compute/virtualMachines/vm-teamslot-siem"
    $api = '2024-07-01'
    $resource = Invoke-Arm -Method GET -Path "$($vm)?api-version=$api" -ResourceLabel 'VM SIEM'
    if ($null -eq $resource) {
        if ($VerifyOnly) { throw 'VM SIEM absente : verification impossible.' }
        return
    }
    $view = Invoke-Arm -Method GET -Path "$vm/instanceView?api-version=$api" -ResourceLabel 'VM SIEM'
    if ($null -eq $view) {
        if ($VerifyOnly) { throw 'Etat VM SIEM indisponible.' }
        return
    }
    $state = ($view.statuses | Where-Object { $_.code -like 'PowerState/*' } | Select-Object -First 1).code
    if (-not $state) { throw "Etat de puissance VM SIEM indisponible." }
    Write-Output "VM SIEM : $state, tag arret-nuit = $($resource.tags.'arret-nuit')"
    if ($VerifyOnly) { return }
    $operation = Get-VmOperation -Tag $resource.tags.'arret-nuit' -PowerState $state
    if ($operation) {
        Invoke-Arm -Method POST -Path "$vm/deallocate?api-version=$api" -ResourceLabel 'VM SIEM'
    } else {
        Write-Output 'VM SIEM : aucune désallocation nécessaire.'
    }
}

function Set-AksState {
    param([string] $Subscription, [string] $Operation)
    $aks = "/subscriptions/$Subscription/resourceGroups/rg-teamslot-staging/providers/Microsoft.ContainerService/managedClusters/aks-teamslot-staging"
    $api = '2025-05-01'
    $cluster = Invoke-Arm -Method GET -Path "$($aks)?api-version=$api" -ResourceLabel 'AKS staging'
    if ($null -eq $cluster) {
        if ($Operation -eq 'verify') { throw 'AKS absent : verification impossible.' }
        return
    }
    $state = $cluster.properties.powerState.code
    $provisioning = $cluster.properties.provisioningState
    if (-not $state) { throw "Etat AKS indisponible." }
    Write-Output "AKS : $state ($provisioning)"
    $verb = Get-AksOperation -Operation $Operation -PowerState $state -ProvisioningState $provisioning
    if ($verb) {
        Invoke-Arm -Method POST -Path "$aks/$($verb)?api-version=$api" -ResourceLabel 'AKS staging'
    } else {
        Write-Output 'AKS : aucune modification.'
    }
}

$now = [datetimeoffset]::UtcNow
if (-not (Test-ScheduleWindow -Operation $Action -Now $now)) {
    Write-Warning "Job hors créneau UTC : $Action ignorée."
    return
}
if ($Action -in @('stop-vm','stop-aks')) {
    $hold = Get-AutomationVariable -Name 'AKS_GARDER_ALLUME_JUSQUA'
    if (Test-HoldTonight -HoldUntil $hold -Now $now) {
        Write-Output 'Arret reporte selon le calendrier.'
        return
    }
}

$null = Disable-AzContextAutosave -Scope Process
$null = Connect-AzAccount -Identity
$null = Set-AzContext -SubscriptionId $SubscriptionId.ToString()

switch ($Action) {
    'verify' {
        Stop-Siem -Subscription $SubscriptionId.ToString() -VerifyOnly $true
        Set-AksState -Subscription $SubscriptionId.ToString() -Operation 'verify'
    }
    'stop-vm' { Stop-Siem -Subscription $SubscriptionId.ToString() -VerifyOnly $false }
    'stop-aks' {
        try {
            Set-AksState -Subscription $SubscriptionId.ToString() -Operation 'stop-aks'
        } finally {
            Stop-Siem -Subscription $SubscriptionId.ToString() -VerifyOnly $false
        }
    }
    'start-aks' { Set-AksState -Subscription $SubscriptionId.ToString() -Operation 'start-aks' }
}
