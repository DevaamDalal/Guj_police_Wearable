import asyncio
import logging
import random
from bless import (
    BlessServer,
    BlessGATTCharacteristic,
    GATTCharacteristicProperties,
    GATTAttributePermissions
)

# Configuration
SERVICE_UUID = "A0000001-0000-1000-8000-00805F9B34FB"
CHARACTERISTIC_UUID = "B0000001-0000-1000-8000-00805F9B34FB"
SENSOR_COUNT = 60

async def run():
    # 1. Setup Logging
    logging.basicConfig(level=logging.INFO)
    logger = logging.getLogger(name="SensorSim")

    # 2. Define the read request behavior
    def read_request(characteristic: BlessGATTCharacteristic, **kwargs) -> bytearray:
        # Generate 60 random values (0-255) to simulate sensors
        data = bytearray([random.randint(0, 255) for _ in range(SENSOR_COUNT)])
        logger.info(f"Providing 60 sensor bytes: {data.hex().upper()}")
        return data

    # 3. Initialize the Server
    server = BlessServer(name="Python-Sensor-Sim")
    server.read_request_func = read_request

    # 4. Add Service and Characteristic
    # We use NOTIFY so the client gets updates automatically
    await server.add_new_service(SERVICE_UUID)
    await server.add_new_characteristic(
        SERVICE_UUID,
        CHARACTERISTIC_UUID,
        GATTCharacteristicProperties.READ | GATTCharacteristicProperties.NOTIFY,
        None,
        GATTAttributePermissions.READABLE
    )

    # 5. Start and Loop
    logger.info("Starting BLE Server...")
    await server.start()
    
    logger.info("Server active. Connect via a BLE Scanner app (like nRF Connect).")
    
    while True:
        # Update the value every 2 seconds to simulate changing environment
        new_data = bytearray([random.randint(0, 255) for _ in range(SENSOR_COUNT)])
        server.get_characteristic(CHARACTERISTIC_UUID).value = new_data
        server.update_value(SERVICE_UUID, CHARACTERISTIC_UUID)
        
        await asyncio.sleep(2)

if __name__ == "__main__":
    asyncio.run(run())
#Python-Sensor-Sim.py