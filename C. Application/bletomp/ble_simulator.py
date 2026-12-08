import asyncio
import random
from bless import (
    BlessServer,
    BlessGATTCharacteristic,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

# USING STANDARD IDs that are proven to work on this PC's Intel hardware
SERVICE_UUID = "0000180f-0000-1000-8000-00805f9b34fb" # Battery Service
CHAR_UUID = "00002a19-0000-1000-8000-00805f9b34fb"    # Battery Level
DEVICE_NAME = "ESP32SIM"

async def run():
    print(f"Initializing BLE Simulator with Standard IDs: {DEVICE_NAME}")
    server = BlessServer(name=DEVICE_NAME)
    
    char_props = (
        GATTCharacteristicProperties.read |
        GATTCharacteristicProperties.notify
    )
    char_perms = GATTAttributePermissions.readable

    await server.add_new_service(SERVICE_UUID)
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHAR_UUID,
        char_props,
        bytearray([50]), # Initial value
        char_perms
    )

    print("Starting BLE Advertising...")
    try:
        await server.start()
        print("-" * 30)
        print(f"SUCCESS: Now broadcasting as '{DEVICE_NAME}'")
        print(f"Using Standard Service UUID: {SERVICE_UUID}")
        print("I am now updating your Flutter App to recognized these IDs...")
        print("-" * 30)
    except Exception as e:
        print(f"FAILED to start BLE server: {e}")
        return

    value = 20.0 
    try:
        while True:
            value += (random.random() - 0.5) * 2.0
            if value < 0: value = 0
            if value > 100: value = 100
            
            data_str = f"{value:.2f}"
            
            # Note: We send the data as bytes of the string, so the app can parse it normally
            server.get_characteristic(CHAR_UUID).value = data_str.encode()
            server.update_value(SERVICE_UUID, CHAR_UUID)
            
            print(f"NOTIFY Sent: {data_str}")
            await asyncio.sleep(0.5) 
            
    except asyncio.CancelledError:
        print("Stopping BLE Server...")
    finally:
        await server.stop()

if __name__ == "__main__":
    asyncio.run(run())
