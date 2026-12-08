import asyncio
from bless import BlessServer

async def run():
    print("Initializing minimal BLE server...")
    server = BlessServer(name="ESP32")
    try:
        print("Starting server...")
        # Using a timeout to prevent infinite hang
        await asyncio.wait_for(server.start(), timeout=5)
        print("SUCCESS: Advertising as 'ESP32'")
        while True:
            await asyncio.sleep(1)
    except Exception as e:
        print(f"ERROR: {e}")
    finally:
        await server.stop()

if __name__ == "__main__":
    asyncio.run(run())
