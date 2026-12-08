import asyncio
from bumble.device import Device
from bumble.gatt import Service, Characteristic
from bumble.core import UUID

async def main():
    # 1. Define Service & Characteristic UUIDs
    # (Using a random 128-bit UUID is best for custom apps)
    SERVICE_UUID = UUID('F0000001-0000-1000-8000-00805F9B34FB')
    CHAR_UUID    = UUID('F0000002-0000-1000-8000-00805F9B34FB')

    # 2. Setup the Characteristic (Read + Notify enabled)
    characteristic = Characteristic(
        CHAR_UUID,
        Characteristic.READ | Characteristic.NOTIFY,
        Characteristic.READABLE,
        bytes("Hello from Sim", "utf-8")
    )
    
    # 3. Build the GATT Server
    service = Service(SERVICE_UUID, [characteristic])
    
    # 4. Initialize Device (Using 'tcp' transport for easy local testing)
    # You can also use 'usb:0' if you have a Bluetooth USB dongle
    device = Device.with_hci('tcp-server:127.0.0.1:22333', None)
    device.add_service(service)
    
    # 5. Start Advertising
    await device.advertise()
    print(f"Simulator Started! Advertising Service: {SERVICE_UUID}")
    
    # Keep running
    await asyncio.Event().wait()

if __name__ == '__main__':
    asyncio.run(main())