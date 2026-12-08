#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <math.h>

// UUIDs must match the Mobile App
#define SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"

BLEServer* pServer = NULL;
BLECharacteristic* pCharacteristic = NULL;
bool deviceConnected = false;
bool oldDeviceConnected = false;
unsigned long lastTime = 0;
int sampleCount = 0;

// Authentication state
bool authenticated = false;
String lastToken = "";

class MyServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
      deviceConnected = true;
      Serial.println(">>> Device Connected");
    };

    void onDisconnect(BLEServer* pServer) {
      deviceConnected = false;
      authenticated = false;
      Serial.println(">>> Device Disconnected");
    }
};

class MyCharacteristicCallbacks: public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *pCharacteristic) {
      std::string value = pCharacteristic->getValue();
      if (value.length() > 0) {
        String rxData = "";
        for (int i = 0; i < value.length(); i++) {
          rxData += value[i];
        }
        
        Serial.print(">>> Received Write: ");
        Serial.println(rxData);

        if (rxData.startsWith("AUTH:")) {
          lastToken = rxData.substring(5);
          authenticated = true;
          Serial.print(">>> Authenticated with token: ");
          Serial.println(lastToken);
        }
      }
    }
};

void setup() {
  Serial.begin(115200);
  Serial.println("Starting BLE Server (ESP32-C6 Mini)");

  // Create the BLE Device
  BLEDevice::init("ESP32_C6_POLICE_BIO");

  // Create the BLE Server
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());

  // Create the BLE Service
  BLEService *pService = pServer->createService(SERVICE_UUID);

  // Create the BLE Characteristic
  pCharacteristic = pService->createCharacteristic(
                      CHARACTERISTIC_UUID,
                      BLECharacteristic::PROPERTY_READ   |
                      BLECharacteristic::PROPERTY_WRITE  |
                      BLECharacteristic::PROPERTY_NOTIFY |
                      BLECharacteristic::PROPERTY_INDICATE
                    );

  pCharacteristic->setCallbacks(new MyCharacteristicCallbacks());
  pCharacteristic->addDescriptor(new BLE2902());

  // Start the service
  pService->start();

  // Start advertising
  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);  // functions that help with iPhone connections issue
  pAdvertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();
  Serial.println("Waiting for a client connection...");
}

void loop() {
    // Notify changed value
    if (deviceConnected && authenticated) {
        unsigned long currentMillis = millis();
        
        // Generate simulated data every 1 second
        if (currentMillis - lastTime >= 1000) {
            lastTime = currentMillis;

            // Format: ms,hr,spo2,ax,ay,az,gx,gy,gz,temp
            float hr = 70.0 + (rand() % 20);      // 70-90
            float spo2 = 96.0 + (rand() % 4);    // 96-100
            float ax = (rand() % 200 - 100) / 100.0;
            float ay = (rand() % 200 - 100) / 100.0;
            float az = 9.8 + (rand() % 100 - 50) / 100.0;
            float gx = (rand() % 100 - 50) / 1000.0;
            float gy = (rand() % 100 - 50) / 1000.0;
            float gz = (rand() % 100 - 50) / 1000.0;
            float temp = 36.5 + (rand() % 20) / 10.0; // 36.5 - 38.5

            // High-Fidelity Labeled Data Format
            // This allows the mobile app to robustly parse values even in fragmented packets.
            char dataStr[256];
            snprintf(dataStr, sizeof(dataStr),
                     "HR=%.1f,SpO2=%.1f,Temp=%.1f,BatPct=100,BatADC=4095,BatV=4.200,accX=%.3f,accY=%.3f,accZ=%.3f,gyroX=%.2f,gyroY=%.2f,gyroZ=%.2f,magX=0.0,magY=0.0,magZ=0.0",
                     hr, spo2, temp, ax, ay, az, gx, gy, gz);

            pCharacteristic->setValue(dataStr);
            pCharacteristic->notify();
            
            Serial.print("Sent Heartbeat Data: ");
            Serial.println(dataStr);
        }
    } else if (deviceConnected && !authenticated) {
        // Wait for handshake if connected but not auth'd
        static unsigned long lastAuthNag = 0;
        if (millis() - lastAuthNag > 5000) {
            Serial.println("Connected but waiting for AUTH handshake...");
            lastAuthNag = millis();
        }
    }

    // Disconnecting logic
    if (!deviceConnected && oldDeviceConnected) {
        delay(500); // give the bluetooth stack the chance to get things ready
        pServer->startAdvertising(); // restart advertising
        Serial.println("Restarting advertising...");
        oldDeviceConnected = deviceConnected;
    }
    
    // Connecting logic
    if (deviceConnected && !oldDeviceConnected) {
        // do stuff here on connecting
        oldDeviceConnected = deviceConnected;
    }
}
