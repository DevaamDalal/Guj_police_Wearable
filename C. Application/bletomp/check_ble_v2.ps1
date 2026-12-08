
$Code = @"
using System;
using System.Threading.Tasks;
using Windows.Devices.Bluetooth;

public class BTHelper {
    public static async Task<string> CheckSupport() {
        var adapter = await BluetoothAdapter.GetDefaultAsync();
        if (adapter == null) return "No Adapter";
        return $"Central: {adapter.IsCentralRoleSupported}, Peripheral: {adapter.IsPeripheralRoleSupported}, LE: {adapter.IsLowEnergySupported}";
    }
}
"@

Add-Type -TypeDefinition $Code -ReferencedAssemblies @("System.Runtime.WindowsRuntime", "Windows.Devices.Bluetooth", "Windows.Foundation")

$task = [BTHelper]::CheckSupport()
$task.Wait()
Write-Host $task.Result
