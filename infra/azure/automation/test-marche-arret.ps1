# Tests hors Azure : seules les fonctions pures sont chargées.
$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot 'marche-arret.ps1'
$tokens = $null
$errors = $null
$tree = [System.Management.Automation.Language.Parser]::ParseFile($path, [ref] $tokens, [ref] $errors)
if ($errors.Count) { throw ($errors | Out-String) }
foreach ($name in @('Test-ScheduleWindow', 'Test-HoldTonight', 'Get-VmOperation', 'Get-AksOperation')) {
    $definition = $tree.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name }, $false)
    . ([scriptblock]::Create($definition.Extent.Text))
}

$count = 0
function Assert-Equal {
    param($Actual, $Expected, [string] $Label)
    if ($Actual -ne $Expected) { throw "$Label : attendu [$Expected], reçu [$Actual]" }
    $script:count++
}
Assert-Equal (Test-ScheduleWindow 'stop-vm' ([datetimeoffset]'2026-12-17T22:13:00Z')) $true 'VM le soir'
Assert-Equal (Test-ScheduleWindow 'stop-vm' ([datetimeoffset]'2026-12-17T16:13:00Z')) $false 'VM hors horaire'
Assert-Equal (Test-ScheduleWindow 'stop-aks' ([datetimeoffset]'2026-12-17T23:17:00Z')) $true 'AKS le soir'
Assert-Equal (Test-ScheduleWindow 'stop-aks' ([datetimeoffset]'2026-12-18T04:37:00Z')) $true 'AKS la nuit'
Assert-Equal (Test-ScheduleWindow 'stop-aks' ([datetimeoffset]'2026-12-18T12:00:00Z')) $false 'AKS jamais en journée'
Assert-Equal (Test-ScheduleWindow 'start-aks' ([datetimeoffset]'2026-12-18T08:13:00Z')) $true 'AKS le matin'
Assert-Equal (Test-ScheduleWindow 'start-aks' ([datetimeoffset]'2026-12-18T15:00:00Z')) $false 'Pas de démarrage tardif'
Assert-Equal (Test-HoldTonight '2026-12-17' ([datetimeoffset]'2026-12-18T02:00:00Z')) $true 'Report après minuit'
Assert-Equal (Test-HoldTonight '2026-12-17' ([datetimeoffset]'2026-12-18T23:17:00Z')) $false 'Report expiré'
Assert-Equal (Get-VmOperation 'oui' 'PowerState/running') 'deallocate' 'VM arrêtée'
Assert-Equal (Get-VmOperation 'non' 'PowerState/running') $null 'Tag obligatoire'
Assert-Equal (Get-VmOperation 'oui' 'PowerState/deallocated') $null 'Idempotence VM'
Assert-Equal (Get-AksOperation 'stop-aks' 'Running' 'Succeeded') 'stop' 'AKS arrêt'
Assert-Equal (Get-AksOperation 'start-aks' 'Stopped' 'Succeeded') 'start' 'AKS démarrage'
Assert-Equal (Get-AksOperation 'stop-aks' 'Running' 'Updating') $null 'Pas de conflit avec une opération AKS'
Assert-Equal (Get-AksOperation 'verify' 'Running' 'Succeeded') $null 'Vérification sans écriture'
Write-Output "$count assertions réussies (sans connexion Azure)."
