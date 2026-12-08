#include <Wire.h>

#define I2C_SDA 47
#define I2C_SCL 48

#define TOUCH_I2C_ADD 0x38

int16_t touchX = -1;
int16_t touchY = -1;
bool isTouched = false;

// Variables for swipe detection
int16_t startX = -1;
int16_t startY = -1;
unsigned long touchStartTime = 0;
const int SWIPE_THRESHOLD = 50; // pixels
const int TAP_TIMEOUT = 300;    // ms

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("Initializing Touch Sensor...");

  Wire.begin(I2C_SDA, I2C_SCL);
  
  // Check if touch sensor is available
  Wire.beginTransmission(TOUCH_I2C_ADD);
  if (Wire.endTransmission() == 0) {
    Serial.println("Touch sensor found at 0x38");
  } else {
    Serial.println("Touch sensor NOT found at 0x38. Please run an I2C scanner if this fails.");
  }
}

void loop() {
  readTouch();
  delay(20); // Poll every 20ms
}

void readTouch() {
  Wire.beginTransmission(TOUCH_I2C_ADD);
  Wire.write(0x02); // TD_STATUS register
  Wire.endTransmission();
  Wire.requestFrom(TOUCH_I2C_ADD, 1);
  if (Wire.available()) {
    uint8_t touchPoints = Wire.read();
    
    // Mask out valid number of touch points (0, 1, or 2)
    touchPoints = touchPoints & 0x0F;
    
    if (touchPoints > 0 && touchPoints <= 2) {
      Wire.beginTransmission(TOUCH_I2C_ADD);
      Wire.write(0x03); // Touch 1 registers start at 0x03
      Wire.endTransmission();
      Wire.requestFrom(TOUCH_I2C_ADD, 4);
      
      if (Wire.available() == 4) {
        uint8_t xh = Wire.read();
        uint8_t xl = Wire.read();
        uint8_t yh = Wire.read();
        uint8_t yl = Wire.read();
        
        // Mask out the event flags/IDs to get raw coordinates
        int currentX = ((xh & 0x0F) << 8) | xl;
        int currentY = ((yh & 0x0F) << 8) | yl;
        
        if (!isTouched) {
          // Touch just started
          isTouched = true;
          startX = currentX;
          startY = currentY;
          touchStartTime = millis();
          Serial.printf("Touch started: X=%d, Y=%d\n", currentX, currentY);
        }
        touchX = currentX;
        touchY = currentY;
      }
    } else {
      if (isTouched) {
        // Touch just ended
        isTouched = false;
        unsigned long touchDuration = millis() - touchStartTime;
        
        int dx = touchX - startX;
        int dy = touchY - startY;
        
        if (abs(dx) > SWIPE_THRESHOLD || abs(dy) > SWIPE_THRESHOLD) {
          // Swipe detected
          if (abs(dx) > abs(dy)) {
            if (dx > 0) Serial.println("SWIPE RIGHT");
            else Serial.println("SWIPE LEFT");
          } else {
            if (dy > 0) Serial.println("SWIPE DOWN");
            else Serial.println("SWIPE UP");
          }
        } else if (touchDuration < TAP_TIMEOUT) {
          // Tap detected
          Serial.printf("TAP detected at X=%d, Y=%d\n", touchX, touchY);
        } else {
          Serial.println("Long press / hold ended.");
        }
      }
    }
  }
}
