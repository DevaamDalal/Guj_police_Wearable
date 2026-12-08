import asyncio
from bless import BlessServer

async def test():
    print("Testing BlessServer initialization...")
    server = BlessServer(name="SimpleTest")
    print("Attempting to start...")
    try:
        await asyncio.wait_for(server.start(), timeout=10)
        print("STARTED successfully!")
        await asyncio.sleep(2)
        await server.stop()
        print("STOPPED successfully!")
    except asyncio.TimeoutError:
        print("FAILED: Timed out while starting. Your Bluetooth adapter might not support Peripheral mode.")
    except Exception as e:
        print(f"FAILED with error: {e}")

if __name__ == "__main__":
    asyncio.run(test())
