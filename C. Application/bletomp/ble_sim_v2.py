
import asyncio
import logging
from bless import (
    BlessServer,
    BlessGATTCharacteristic,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

logging.basicConfig(level=logging.INFO)

SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"

async def run():
    # Use a generic name, no special characters or underscores
    # Some Windows drivers hate underscores in BLE names
    server = BlessServer(name="ESP32SIM")
    
    # Minimal properties and permissions
    char_props = GATTCharacteristicProperties.read | GATTCharacteristicProperties.notify
    char_perms = GATTAttributePermissions.readable

    print(f"[*] Initializing Service: {SERVICE_UUID}")
    await server.add_new_service(SERVICE_UUID)
    
    print(f"[*] Initializing Characteristic: {CHAR_UUID}")
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHAR_UUID,
        char_props,
        bytearray("25.00".encode()),
        char_perms
    )

    print("[*] Starting Server...")
    try:
        # Crucial check: server.start() return True/False or None on Windows
        await server.start()
        print("-" * 50)
        print("SUCCESS: BLE Peripheral is ACTIVE")
        print("Device Name: ESP32SIM")
        print("-" * 50)
    except Exception as e:
        print(f"\n[!] ERROR: {e}")
        if "-2147024809" in str(e):
            print("\nDIAGNOSIS: Your Bluetooth hardware does not support Peripheral (Advertising) Role.")
            print("Many Intel WiFi/Bluetooth combo cards have this limitation on Windows.")
            print("To fix this, you may need a USB BLE Adapter that supports 'Broadcasting'.")
        return

    val = 20.0
    while True:
        val += 0.1
        if val > 50: val = 20.0
        
        data = f"{val:.2f}".encode()
        server.get_characteristic(CHAR_UUID).value = data
        server.update_value(SERVICE_UUID, CHAR_UUID)
        
        print(f"[BLE] Notified: {val:.2f}")
        await asyncio.sleep(1)

if __name__ == "__main__":
    asyncio.run(run())
