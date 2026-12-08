
import asyncio
import random
import logging
from bless import (
    BlessServer,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

logging.basicConfig(level=logging.INFO)

SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"

async def run():
    print("[*] Starting Batch BLE Simulator (60 samples in 1 shot)...")
    server = BlessServer(name="ESP32SIM")
    
    char_props = GATTCharacteristicProperties.read | GATTCharacteristicProperties.notify
    char_perms = GATTAttributePermissions.readable

    await server.add_new_service(SERVICE_UUID)
    
    # We use a large initial value to hint at the data size
    initial_batch = ",".join(["00.00"] * 60)
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHAR_UUID,
        char_props,
        bytearray(initial_batch.encode()),
        char_perms
    )

    try:
        await server.start()
        print("-" * 50)
        print("SUCCESS: Batch Simulator Active")
        print(f"MTU requirement: At least 360 bytes recommended.")
        print("-" * 50)
    except Exception as e:
        print(f"[!] ERROR: {e}")
        return

    while True:
        # Generate 60 samples
        samples = []
        base_val = 20.0 + (random.random() * 10)
        for i in range(60):
            val = base_val + (random.random() - 0.5)
            samples.append(f"{val:.2f}")
        
        # Join into one string
        batch_str = ",".join(samples)
        
        print(f"[*] Sending batch of 60 samples (Size: {len(batch_str)} bytes)")
        
        server.get_characteristic(CHAR_UUID).value = batch_str.encode()
        server.update_value(SERVICE_UUID, CHAR_UUID)
        
        # In a real batch scenario, you might send this every 3 seconds
        await asyncio.sleep(3)

if __name__ == "__main__":
    asyncio.run(run())
