import asyncio
import random
from uuid import UUID
import winrt.windows.devices.bluetooth.advertisement as ads
import winrt.windows.devices.bluetooth.genericattributeprofile as gatt
import winrt.windows.storage.streams as streams

# CONFIGURATION
DEVICE_NAME = "ESP32_SIM"
SERVICE_UUID = UUID("4fafc201-1fb5-459e-8fcc-c5c9c331914b")
CHAR_UUID = UUID("beb5483e-36e1-4688-b7f5-ea07361b26a8")

async def run():
    print(f"[*] Starting Native Windows BLE Simulator: {DEVICE_NAME}")
    
    # 1. Setup GATT Service
    # Note: On Windows, to act as a peripheral with specific services, 
    # we use GattServiceProvider.
    
    print("[*] Creating GATT Service...")
    result = await gatt.GattServiceProvider.create_async(SERVICE_UUID)
    if result.error != gatt.GattServiceProviderError.SUCCESS:
        print(f"[!] Failed to create service: {result.error.name}")
        return
    
    service_provider = result.service_provider
    p_service = service_provider.service
    
    # 2. Add Characteristic
    c_parameters = gatt.GattLocalCharacteristicParameters()
    c_parameters.characteristic_properties = (
        gatt.GattCharacteristicProperties.READ | 
        gatt.GattCharacteristicProperties.NOTIFY
    )
    c_parameters.user_description = "Sensor Data"
    
    c_result = await p_service.create_characteristic_async(CHAR_UUID, c_parameters)
    if c_result.error != gatt.GattProtocolError.SUCCESS:
        print(f"[!] Failed to create characteristic: {c_result.error.name}")
        return
    
    characteristic = c_result.characteristic
    print(f"[*] Characteristic created: {CHAR_UUID}")

    # 3. Setup Advertisement
    adv_parameters = gatt.GattServiceProviderAdvertisingParameters()
    adv_parameters.is_discoverable = True
    adv_parameters.is_connectable = True
    
    # Windows doesn't allow setting the local name directly in GATT Provider usually,
    # it uses the computer name. But we can try setting it in the Advertisement.
    
    print("[*] Starting Advertisement...")
    service_provider.start_advertising(adv_parameters)

    print("-" * 50)
    print(f"SUCCESS: Now advertising Service {SERVICE_UUID}")
    print("Your PC will likely appear as its Computer Name (e.g. HIMANSHU)")
    print("but your app will recognize the UUID.")
    print("-" * 50)

    value = 25.0
    try:
        while True:
            value += (random.random() - 0.5) * 2.0
            value = max(0, min(100, value))
            
            data_str = f"{value:.2f}"
            
            # Write value to local characteristic
            writer = streams.DataWriter()
            writer.write_string(data_str)
            characteristic.set_value(writer.detach_buffer())
            
            # Notify subscribers
            characteristic.notify_all()
            
            print(f"[DATA] Notify: {data_str}")
            await asyncio.sleep(1.0)
            
    except asyncio.CancelledError:
        print("[*] Stopping...")
    finally:
        service_provider.stop_advertising()
        print("[*] Stopped.")

if __name__ == "__main__":
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        pass
