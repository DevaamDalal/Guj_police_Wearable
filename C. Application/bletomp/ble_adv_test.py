
import asyncio
import winrt.windows.devices.bluetooth.advertisement as ads
import winrt.windows.storage.streams as streams

async def run_advertisement():
    print("Initializing Bluetooth Advertisement...")
    publisher = ads.BluetoothLEAdvertisementPublisher()
    
    # Set the local name
    publisher.advertisement.local_name = "ESP32_PC"
    
    # Add a service UUID (standard for most BLE devices)
    service_uuid = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
    from uuid import UUID
    publisher.advertisement.service_uuids.append(UUID(service_uuid))
    
    print("Starting publisher...")
    publisher.start()
    
    status = publisher.status
    print(f"Publisher Status: {status.name}")
    
    if status == ads.BluetoothLEAdvertisementPublisherStatus.STARTED:
        print("SUCCESS! Your PC is now broadcasting as 'ESP32_PC'.")
        print("Check your mobile app.")
        try:
            while True:
                await asyncio.sleep(1)
        except KeyboardInterrupt:
            pass
    elif status == ads.BluetoothLEAdvertisementPublisherStatus.ABORTED:
        print("FAILED: Advertisement was aborted. This usually means your hardware/driver does not support Peripheral mode.")
    else:
        print(f"FAILED: Status is {status.name}. Check your Windows Bluetooth settings.")
    
    publisher.stop()
    print("Publisher stopped.")

if __name__ == "__main__":
    asyncio.run(run_advertisement())
