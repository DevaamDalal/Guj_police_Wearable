#include <Wire.h>

#define I2C_SDA 47
#define I2C_SCL 48

#define RTC_ADDR 0x51

// Convert Decimal to Binary Coded Decimal (BCD)
uint8_t decToBcd(uint8_t val) {
  return ((val / 10 * 16) + (val % 10));
}

// Convert Binary Coded Decimal (BCD) to Decimal
uint8_t bcdToDec(uint8_t val) {
  return ((val / 16 * 10) + (val % 16));
}

// Set time in PCF85063
void setupRTC(uint8_t second, uint8_t minute, uint8_t hour, uint8_t dayOfWeek, uint8_t dayOfMonth, uint8_t month, uint8_t year) {
  // First ensure the RTC is running and in 24h format
  Wire.beginTransmission(RTC_ADDR);
  Wire.write(0x00); // Control_1 register
  Wire.write(0x00); // Normal mode, RTC run, 24h format
  Wire.endTransmission();
  
  // Set the time
  Wire.beginTransmission(RTC_ADDR);
  Wire.write(0x04); // Start at seconds register (0x04)
  Wire.write(decToBcd(second) & 0x7F); // set seconds, clear OS (Oscillator Stop) flag (bit 7)
  Wire.write(decToBcd(minute));
  Wire.write(decToBcd(hour));
  Wire.write(decToBcd(dayOfMonth));
  Wire.write(decToBcd(dayOfWeek)); // 0-6 (e.g. 0=Sunday, 5=Friday)
  Wire.write(decToBcd(month));
  Wire.write(decToBcd(year)); // 0-99 (e.g. 26 for 2026)
  Wire.endTransmission();
}

// Read time from PCF85063
void readRTC() {
  Wire.beginTransmission(RTC_ADDR);
  Wire.write(0x04); // Start reading at seconds register
  Wire.endTransmission();

  Wire.requestFrom(RTC_ADDR, 7);
  if (Wire.available() == 7) {
    // Mask off unnecessary bits according to datasheet
    uint8_t second = bcdToDec(Wire.read() & 0x7F);
    uint8_t minute = bcdToDec(Wire.read() & 0x7F);
    uint8_t hour = bcdToDec(Wire.read() & 0x3F);
    uint8_t dayOfMonth = bcdToDec(Wire.read() & 0x3F);
    uint8_t dayOfWeek = bcdToDec(Wire.read() & 0x07);
    uint8_t month = bcdToDec(Wire.read() & 0x1F);
    uint8_t year = bcdToDec(Wire.read());

    Serial.printf("20%02d-%02d-%02d %02d:%02d:%02d\n", year, month, dayOfMonth, hour, minute, second);
  } else {
    Serial.println("Failed to read from RTC");
  }
}

void setup() {
  Serial.begin(115200);
  delay(1000); // Wait for Serial Monitor to connect

  Serial.println("Initializing I2C for RTC PCF85063...");
  // Initialize I2C with specified custom pins
  Wire.begin(I2C_SDA, I2C_SCL);

  // --- SET TIME ---
  // Uncomment the block below to set the initial time.
  // After setting the time once, comment it out and upload again 
  // to avoid resetting the time on every boot.
  /*
  Serial.println("Setting RTC time...");
  // Parameters: sec, min, hour, dayOfWeek, dayOfMonth, month, year
  // Current time: 2026-10-09 14:35:00 (Friday=5)
  setupRTC(0, 35, 14, 5, 9, 10, 26);
  Serial.println("RTC time set!");
  */
}

void loop() {
  readRTC();
  delay(1000);
}
