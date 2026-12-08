#include <Arduino_GFX_Library.h>

// ==========================================
// Color Definitions (16-bit RGB565)
// ==========================================
#define BLACK   0x0000
#define WHITE   0xFFFF
#define RED     0xF800
#define GREEN   0x07E0
#define BLUE    0x001F

// ==========================================
// Pin Definitions (from Waveshare Wiki + pins_arduino.h)
// ==========================================
#define QSPI_CS   9
#define QSPI_SCK  10
#define QSPI_D0   11
#define QSPI_D1   12
#define QSPI_D2   13
#define QSPI_D3   14
#define AMOLED_RST 21
#define AMOLED_EN  42   // Display power enable (from wiki GPIO table)

// ==========================================
// Display Bus + Driver
// ==========================================
// Bus: Arduino_ESP32QSPI(cs, sck, mosi/d0, miso/d1, wp/d2, hd/d3)
Arduino_ESP32QSPI *bus = new Arduino_ESP32QSPI(
    QSPI_CS, QSPI_SCK, QSPI_D0, QSPI_D1, QSPI_D2, QSPI_D3);

// Display: Arduino_SH8601(bus, rst, rotation, w, h, col_offset1, row_offset1)
// 466x466 panel inside a 480x480 driver => column offset = (480-466)/2 = 7
Arduino_SH8601 *display = new Arduino_SH8601(
    bus, AMOLED_RST, 0 /* rotation */,
    466 /* width */, 466 /* height */,
    7 /* col_offset1 */, 7 /* row_offset1 */,
    7 /* col_offset2 */, 7 /* row_offset2 */);

void setup() {
  Serial.begin(115200);
  delay(2000); // Wait for USB CDC serial to connect
  Serial.println("=== Waveshare ESP32-S3-Touch-AMOLED-1.43 Display Test ===");

  // Step 1: Drive AMOLED_EN HIGH to power on the display
  Serial.println("Step 1: Powering on AMOLED (GPIO42 HIGH)...");
  pinMode(AMOLED_EN, OUTPUT);
  digitalWrite(AMOLED_EN, HIGH);
  delay(200);
  Serial.println("  AMOLED_EN = HIGH");

  // Step 2: Initialize the display driver
  Serial.println("Step 2: Calling display->begin()...");
  if (!display->begin(40000000)) { // 40MHz QSPI clock
    Serial.println("  ERROR: display->begin() FAILED!");
    while (1) { delay(1000); }
  }
  Serial.println("  display->begin() OK");

  // Step 3: Set maximum brightness via the SH8601 driver
  Serial.println("Step 3: Setting brightness to max...");
  display->setBrightness(0xFF);
  Serial.println("  Brightness set to 255");

  // Step 4: Fill screen with solid white to make it obvious
  Serial.println("Step 4: Filling screen WHITE...");
  display->fillScreen(WHITE);
  delay(2000);
  Serial.println("  fillScreen(WHITE) done");

  // Step 5: Draw test pattern
  Serial.println("Step 5: Drawing test pattern...");
  display->fillScreen(BLACK);
  
  // Red, Green, Blue vertical bars
  display->fillRect(0, 0, 155, 466, RED);
  display->fillRect(155, 0, 156, 466, GREEN);
  display->fillRect(311, 0, 155, 466, BLUE);

  // White text on top
  display->setTextSize(4);
  display->setTextColor(BLACK);
  display->setCursor(80, 200);
  display->println("Hello World!");

  // Circle to test round display bounds
  display->drawCircle(233, 233, 230, WHITE);

  Serial.println("  Test pattern drawn.");
  Serial.println("=== DONE. If screen is blank, check hardware. ===");
}

void loop() {
  // Blink indicator
  display->fillCircle(233, 350, 10, WHITE);
  delay(500);
  display->fillCircle(233, 350, 10, BLACK);
  delay(500);
}
