
import socket
import time
import random
import threading

# Configuration
BROADCAST_IP = "255.255.255.255"
SERVER_DISCOVERY_PORT = 8081
VIRTUAL_BLE_DISCOVERY_PORT = 8082
DATA_STREAM_PORT = 8083
DEVICE_NAME = "ESP32_PC_SIMULATOR"

def broadcast_server():
    """Broadcasts the SNP_SERVER message so the app finds the PC IP."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    print(f"[*] Discovery Broadcaster started on port {SERVER_DISCOVERY_PORT} & {VIRTUAL_BLE_DISCOVERY_PORT}")
    while True:
        try:
            # 1. Broadast for Server IP discovery
            sock.sendto(b"SNP_SERVER", (BROADCAST_IP, SERVER_DISCOVERY_PORT))
            # 2. Broadcast for Virtual BLE discovery
            sock.sendto(f"VIRTUAL_BLE:{DEVICE_NAME}".encode(), (BROADCAST_IP, VIRTUAL_BLE_DISCOVERY_PORT))
            time.sleep(2)
        except Exception as e:
            print(f"[!] Broadcast Error: {e}")
            time.sleep(5)

def handle_client(client_socket, addr):
    """Sends simulated sensor data to the connected Flutter app."""
    print(f"[+] App Connected from {addr}")
    try:
        value = 25.0
        while True:
            # Generate random drift
            value += (random.random() - 0.5) * 2.0
            if value < 0: value = 0
            if value > 100: value = 100
            
            payload = f"{value:.2f}\n"
            client_socket.send(payload.encode())
            print(f"[DATA] Sent: {value:.2f}")
            time.sleep(0.5) # Send every 500ms
    except Exception as e:
        print(f"[-] App Disconnected: {e}")
    finally:
        client_socket.close()

def data_server():
    """Listens for connections from the Flutter app to stream data."""
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.bind(("0.0.0.0", DATA_STREAM_PORT))
    server.listen(5)
    print(f"[*] Virtual BLE Data Stream listening on port {DATA_STREAM_PORT}")
    while True:
        client, addr = server.accept()
        client_thread = threading.Thread(target=handle_client, args=(client, addr))
        client_thread.start()

if __name__ == "__main__":
    print("-" * 50)
    print("      SNP HYBRID BLE SIMULATOR (WiFi BRIDGE)")
    print("-" * 50)
    print("This solve the Bluetooth hardware issue by bridging")
    print("data over your local network. Your app will see this")
    print("as a blue 'WiFi Tethering' icon in the scanner.")
    print("-" * 50)
    
    # Start threads
    t1 = threading.Thread(target=broadcast_server, daemon=True)
    t2 = threading.Thread(target=data_server, daemon=True)
    
    t1.start()
    t2.start()
    
    try:
        while True: time.sleep(1)
    except KeyboardInterrupt:
        print("\n[!] Shutting down simulator.")
