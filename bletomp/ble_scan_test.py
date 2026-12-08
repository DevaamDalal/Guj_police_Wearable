import asyncio
from bleak import BleakScanner

async def check_advertising():
    print("Checking for existing advertisements from this PC...")
    # This won't directly tell us if we CAN advertise, but it shows what we SEE.
    devices = await BleakScanner.discover()
    for d in devices:
        print(f"Found: {d.name} ({d.address})")

if __name__ == "__main__":
    asyncio.run(check_advertising())
