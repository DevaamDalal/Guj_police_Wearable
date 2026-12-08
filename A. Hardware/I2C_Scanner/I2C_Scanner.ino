#include <Wire.h>

void setup() {
  Serial.begin(115200);
  while (!Serial); // Wait for serial monitor
  
  Serial.println("\nI2C Scanner");
  Serial.println("Initializing I2C...");
  
  // Wire.begin(SDA_PIN, SCL_PIN); // Uncomment and set pins if using custom I2C pins
  Wire.begin(); 
  
  Serial.println("I2C Scanner ready!");
  Serial.println("Expected Addresses:");
  Serial.println(" - MAX30102: 0x57");
  Serial.println(" - MLX90614: 0x5A");
  Serial.println(" - Built-in IMU: 0x6B");
  Serial.println(" - Built-in RTC: 0x51");
}

void loop() {
  byte error, address;
  int nDevices;

  Serial.println("\nScanning...");

  nDevices = 0;
  for(address = 1; address < 127; address++) {
    // The i2c_scanner uses the return value of
    // the Write.endTransmission to see if
    // a device did acknowledge to the address.
    Wire.beginTransmission(address);
    error = Wire.endTransmission();

    if (error == 0) {
      Serial.print("I2C device found at address 0x");
      if (address < 16)
        Serial.print("0");
      Serial.print(address, HEX);
      
      // Attempt to identify known devices
      if (address == 0x57) Serial.print("  (MAX30102)");
      else if (address == 0x5A) Serial.print("  (MLX90614)");
      else if (address == 0x6B) Serial.print("  (IMU)");
      else if (address == 0x51) Serial.print("  (RTC)");
      
      Serial.println(" !");
      nDevices++;
    }
    else if (error == 4) {
      Serial.print("Unknown error at address 0x");
      if (address < 16)
        Serial.print("0");
      Serial.println(address, HEX);
    }
  }
  
  if (nDevices == 0)
    Serial.println("No I2C devices found\n");
  else
    Serial.println("done\n");

  delay(5000); // Wait 5 seconds for next scan
}
