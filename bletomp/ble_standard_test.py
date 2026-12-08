
import asyncio
import logging
from bless import (
    BlessServer,
    BlessGATTCharacteristic,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def run():
    # Use a short name, no special characters
    server = BlessServer(name="ESP32SIM")
    
    # Define a standard Battery Service (often less restricted by drivers)
    # Service: 180F (Battery Service)
    # Characteristic: 2A19 (Battery Level)
    SERVICE_UUID = "0000180f-0000-1000-8000-00805f9b34fb"
    CHAR_UUID = "00002a19-0000-1000-8000-00805f9b34fb"
    
    char_props = (
        GATTCharacteristicProperties.read |
        GATTCharacteristicProperties.notify
    )
    char_perms = GATTAttributePermissions.readable

    print(f"Adding Service: {SERVICE_UUID}")
    await server.add_new_service(SERVICE_UUID)
    
    print(f"Adding Characteristic: {CHAR_UUID}")
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHAR_UUID,
        char_props,
        bytearray([50]), # Initial value 50%
        char_perms
    )

    print("Attempting to start server (This may take 5-10 seconds)...")
    try:
        # We start it in a try-except to catch the [WinError -2147024809]
        success = await server.start()
        print(f"Server start call returned: {success}")
    except Exception as e:
        print(f"\nCRITICAL ERROR: {e}")
        print("-" * 50)
        print("DIAGNOSIS: Your Windows Bluetooth hardware (Intel) does not support 'Peripheral Role'.")
        print("This means your PC can connect to things, but cannot pretend to be a device.")
        print("-" * 50)
        return

    print("SUCCESS: Your PC is now acting as a BLE Device!")
    print("Look for 'ESP32SIM' or a device with Battery Service in your app.")
    
    try:
        while True:
            await asyncio.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        await server.stop()

if __name__ == "__main__":
    asyncio.run(run())
