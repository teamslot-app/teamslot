# SCRUM-160 : arrêt de nuit du staging, planifié dans Azure Automation (arret-nuit.tf). Remplace les horaires du
# workflow marche-arret, que GitHub lançait avec 16 à 21 h de retard.
#   -Cible Aks  : arrête (Stop) ou démarre (Start) le cluster aks-teamslot-staging.
#   -Cible Siem : désalloue (Stop) la VM vm-teamslot-siem. Pas de Start : le SIEM se démarre à la main.
#
# Identité : identité managée du compte Automation, rôle personnalisé « TeamSlot marche-arret staging » sur
# rg-teamslot-staging et rg-teamslot-siem (lire, démarrer, arrêter, désallouer ; ni création, ni modification, ni
# suppression). Aucun secret. Appels ARM directs (Invoke-AzRestMethod) : ne dépend que d'Az.Accounts, présent dans
# le runtime PowerShell 7.2.
#
# Report d'une nuit (cluster seulement) : variable Automation « GarderAllumeJusqua » = date de la soirée
# (AAAA-MM-JJ). Un arrêt du cluster de cette soirée-là est sauté ; le soir suivant, l'arrêt reprend tout seul.

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Stop', 'Start')]
    [string] $Action,

    [ValidateSet('Aks', 'Siem')]
    [string] $Cible = 'Aks'
)

$ErrorActionPreference = 'Stop'

function Connecter {
    Connect-AzAccount -Identity | Out-Null
    return (Get-AzContext).Subscription.Id
}

if ($Cible -eq 'Siem') {
    if ($Action -ne 'Stop') {
        throw 'La VM du SIEM se démarre à la main : seule l''action Stop est planifiée.'
    }
    $abonnement = Connecter
    $vm = "/subscriptions/$abonnement/resourceGroups/rg-teamslot-siem/providers/Microsoft.Compute/virtualMachines/vm-teamslot-siem"
    $apiVm = '2024-07-01'

    $vue = Invoke-AzRestMethod -Method GET -Path "$vm/instanceView?api-version=$apiVm"
    if ($vue.StatusCode -eq 404) {
        Write-Output 'VM vm-teamslot-siem absente : rien à faire.'
        return
    }
    if ($vue.StatusCode -ne 200) {
        throw "Lecture de la VM impossible (HTTP $($vue.StatusCode)) : $($vue.Content)"
    }
    $etat = (($vue.Content | ConvertFrom-Json).statuses | Where-Object { $_.code -like 'PowerState/*' }).code
    Write-Output "État avant : $etat"
    if ($etat -eq 'PowerState/deallocated') {
        Write-Output 'Déjà désallouée.'
        return
    }
    # Désallouer, jamais « arrêter » seulement : une VM arrêtée garde sa machine réservée et reste facturée.
    $reponse = Invoke-AzRestMethod -Method POST -Path "$vm/deallocate?api-version=$apiVm"
    if ($reponse.StatusCode -notin 200, 202) {
        throw "Désallocation refusée (HTTP $($reponse.StatusCode)) : $($reponse.Content)"
    }
    Write-Output "Désallocation demandée (HTTP $($reponse.StatusCode)) ; l'opération continue côté Azure."
    return
}

$groupe = 'rg-teamslot-staging'
$cluster = 'aks-teamslot-staging'
$apiVersion = '2024-05-01'

if ($Action -eq 'Stop') {
    $garder = $null
    try {
        $garder = Get-AutomationVariable -Name 'GarderAllumeJusqua'
    } catch {
        Write-Warning "Variable GarderAllumeJusqua illisible : l'arrêt a lieu."
    }
    if ($garder -match '^\d{4}-\d{2}-\d{2}$') {
        # La soirée concernée est celle d'il y a 12 h (arrêt de 23 h 17 -> le jour même).
        $soiree = (Get-Date).ToUniversalTime().AddHours(-12).ToString('yyyy-MM-dd')
        if ([string]::CompareOrdinal($soiree, $garder) -le 0) {
            Write-Output "Arrêt reporté : GarderAllumeJusqua=$garder (soirée du $soiree)."
            return
        }
    }
}

$abonnement = Connecter
$chemin = "/subscriptions/$abonnement/resourceGroups/$groupe/providers/Microsoft.ContainerService/managedClusters/$cluster"

$lecture = Invoke-AzRestMethod -Method GET -Path "$($chemin)?api-version=$apiVersion"
if ($lecture.StatusCode -eq 404) {
    Write-Output "Cluster $cluster absent : rien à faire."
    return
}
if ($lecture.StatusCode -ne 200) {
    throw "Lecture du cluster impossible (HTTP $($lecture.StatusCode)) : $($lecture.Content)"
}
$etat = ($lecture.Content | ConvertFrom-Json).properties.powerState.code
Write-Output "État avant : $etat"

if (($Action -eq 'Stop' -and $etat -eq 'Stopped') -or ($Action -eq 'Start' -and $etat -eq 'Running')) {
    Write-Output 'Déjà dans l''état voulu.'
    return
}

$operation = $Action.ToLowerInvariant()
$reponse = Invoke-AzRestMethod -Method POST -Path "$chemin/$($operation)?api-version=$apiVersion"
if ($reponse.StatusCode -notin 200, 202) {
    throw "$Action refusé (HTTP $($reponse.StatusCode)) : $($reponse.Content)"
}
Write-Output "$Action demandé (HTTP $($reponse.StatusCode)) ; l'opération continue côté Azure (quelques minutes)."
