
import asyncio
from winrt.windows.devices.bluetooth.advertisement import BluetoothLEAdvertisementPublisher, BluetoothLEAdvertisement

async def test_adv():
    print("[*] Testing raw BLE Advertisement (No GATT)...")
    publisher = BluetoothLEAdvertisementPublisher()
    adv = BluetoothLEAdvertisement()
    adv.local_name = "SIM_TEST"
    publisher.advertisement = adv
    
    try:
        publisher.start()
        print("[*] Publisher started. Waiting 5 seconds...")
        await asyncio.sleep(5)
        print(f"[*] Status: {publisher.status.name}")
        publisher.stop()
        print("[*] Done.")
    except Exception as e:
        print(f"[!] FAILED: {e}")

if __name__ == "__main__":
    asyncio.run(test_adv())
