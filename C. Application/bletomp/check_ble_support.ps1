
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asb = [Windows.Devices.Bluetooth.BluetoothAdapter, Windows.Devices.Bluetooth, ContentType=WindowsRuntime]
$task = $asb::GetDefaultAsync().AsTask()
$task.Wait()
$adapter = $task.Result

if ($adapter -eq $null) {
    Write-Host "No Bluetooth Adapter found."
} else {
    Write-Host "Adapter Name: $($adapter.DeviceId)"
    Write-Host "Is Central Role Supported: $($adapter.IsCentralRoleSupported)"
    Write-Host "Is Peripheral Role Supported: $($adapter.IsPeripheralRoleSupported)"
    Write-Host "Is Low Energy Supported: $($adapter.IsLowEnergySupported)"
}
