
import asyncio
from bless import (
    BlessServer,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

# NO CUSTOM NAME - LET WINDOWS CHOOSE
SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"

async def run():
    print("[*] Starting Anonymous BLE Server (Using System Name)...")
    # Passing name=None or empty often fixes the 'parameter incorrect' issue
    server = BlessServer(name="PC") 
    
    await server.add_new_service(SERVICE_UUID)
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHAR_UUID,
        GATTCharacteristicProperties.read | GATTCharacteristicProperties.notify,
        bytearray("0.00".encode()),
        GATTAttributePermissions.readable
    )

    try:
        await server.start()
        print("-" * 50)
        print("SUCCESS! PC IS ADVERTISING.")
        print(f"Scan for Service: {SERVICE_UUID}")
        print("The name will likely be your Computer's Name.")
        print("-" * 50)
        
        val = 0
        while True:
            val = (val + 1) % 100
            data = f"{val}.00".encode()
            server.get_characteristic(CHAR_UUID).value = data
            server.update_value(SERVICE_UUID, CHAR_UUID)
            print(f"Update: {val}")
            await asyncio.sleep(1)
    except Exception as e:
        print(f"FAILED: {e}")

if __name__ == "__main__":
    asyncio.run(run())
