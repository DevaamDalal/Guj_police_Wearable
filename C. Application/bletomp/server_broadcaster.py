
import socket
import time

BROADCAST_IP = "255.255.255.255"
SERVER_DISCOVERY_PORT = 8081

def broadcast_server():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    print(f"[*] Server Discovery Broadcaster started on port {SERVER_DISCOVERY_PORT}")
    while True:
        try:
            sock.sendto(b"SNP_SERVER", (BROADCAST_IP, SERVER_DISCOVERY_PORT))
            time.sleep(2)
        except Exception as e:
            time.sleep(5)

if __name__ == "__main__":
    broadcast_server()
