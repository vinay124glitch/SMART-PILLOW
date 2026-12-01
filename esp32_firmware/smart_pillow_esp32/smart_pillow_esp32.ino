/*
 * Smart Pillow: Sleep and Brainwave Monitor - ESP32 Firmware
 * 
 * Hardware Telemetry Broadcast:
 * - 9x FSRs (3x3 grid, row-major: index 0 = top-left, 8 = bottom-right)
 * - 2x DHT11 (Temp/Hum 1: contact, Temp/Hum 2: ambient)
 * - 1x MPU6050 (6-DoF I2C Accelerometer and Gyroscope)
 * - 1x EEG Analog Lead (ADC sampled at 250 Hz)
 * - WebSocket Server on ws://<ESP32_IP>:81 broadcasting JSON once per second:
 *   {
 *     "fsr": [9 ints, 0-4095],
 *     "temp1": float, "temp2": float, "hum1": float, "hum2": float,
 *     "accel": [x, y, z], "gyro": [x, y, z],
 *     "eeg": [250 ints, 0-4095],
 *     "ts": uint32_t ms
 *   }
 * 
 * Required Libraries (Install via Arduino Library Manager):
 * 1. "WebSockets" by Markus Sattler (Links2004)
 * 2. "ArduinoJson" by Benoit Blanchon (v6 or v7)
 * 3. "DHT sensor library" by Adafruit
 * 4. "Adafruit MPU6050" + "Adafruit Unified Sensor"
 */

#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <esp_arduino_version.h>

// ==========================================
// 1. WI-FI CONFIGURATION
// ==========================================
#if __has_include("wifi_local.h")
#include "wifi_local.h"
#else
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
#endif

// Optional: Set to true if you prefer ESP32 to create its own Hotspot (SoftAP)
const bool USE_SOFT_AP    = false;
const char* AP_SSID       = "SmartPillow-AP";
const char* AP_PASS       = "pillow1234"; // At least 8 characters

// WebSocket Server on Port 81
WebSocketsServer webSocket = WebSocketsServer(81);

// ==========================================
// 2. PIN ASSIGNMENTS
// ==========================================
// 9 FSRs (Row-major 3x3 layout)
// Note: Use ADC1 pins (GPIO 32-39) so ADC works simultaneously with Wi-Fi!
const int FSR_PINS[9] = {
  36, // S0: Top-Left (VP)
  39, // S1: Top-Center (VN)
  34, // S2: Top-Right
  35, // S3: Mid-Left
  32, // S4: Mid-Center
  33, // S5: Mid-Right
  25, // S6: Bot-Left
  26, // S7: Bot-Center
  27  // S8: Bot-Right
};

// 2x DHT11 Sensors
#define DHTPIN1 4    // DHT11 #1 (Contact)
#define DHTPIN2 16   // DHT11 #2 (Ambient)
#define DHTTYPE DHT11

DHT dht1(DHTPIN1, DHTTYPE);
DHT dht2(DHTPIN2, DHTTYPE);

// MPU6050 IMU (I2C: SDA=GPIO 21, SCL=GPIO 22)
Adafruit_MPU6050 mpu;
bool mpu_available = false;

// EEG Analog Input (ADC1 pin GPIO 14 or 12 or ADC1 channel)
#define EEG_PIN 14   // ADC input from EEG front-end / instrumentation amp

// ==========================================
// 3. EEG SAMPLING BUFFER (250 Hz)
// ==========================================
#define EEG_SAMPLE_RATE 250
#define EEG_BUFFER_SIZE 250

volatile int eeg_buffer[EEG_BUFFER_SIZE];
volatile int eeg_index = 0;
hw_timer_t* eegTimer = NULL;
portMUX_TYPE timerMux = portMUX_INITIALIZER_UNLOCKED;

// Timer ISR triggered 250 times per second (every 4000 microseconds)
void IRAM_ATTR onEEGTimer() {
  portENTER_CRITICAL_ISR(&timerMux);
  if (eeg_index < EEG_BUFFER_SIZE) {
    eeg_buffer[eeg_index++] = analogRead(EEG_PIN);
  }
  portEXIT_CRITICAL_ISR(&timerMux);
}

// Timing
unsigned long lastBroadcast = 0;
const unsigned long BROADCAST_INTERVAL_MS = 1000; // 1 packet per second

// ==========================================
// 4. WEBSOCKET EVENT HANDLER
// ==========================================
void webSocketEvent(uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.printf("[WS] Client #%u Disconnected.\n", num);
      break;
    case WStype_CONNECTED: {
      IPAddress ip = webSocket.remoteIP(num);
      Serial.printf("[WS] Client #%u Connected from %s\n", num, ip.toString().c_str());
      break;
    }
    case WStype_TEXT:
      Serial.printf("[WS] Received text from #%u: %s\n", num, payload);
      break;
    default:
      break;
  }
}

// ==========================================
// 5. SETUP
// ==========================================
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n--- Smart Pillow ESP32 Firmware Starting ---");

  // 1. Configure ADC resolution (12-bit: 0-4095)
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db); // Full 0 - 3.3V range

  // 2. Initialize DHT sensors
  dht1.begin();
  dht2.begin();

  // 3. Initialize MPU6050
  Wire.begin(21, 22);
  if (mpu.begin()) {
    Serial.println("[MPU6050] Initialized successfully.");
    mpu.setAccelerometerRange(MPU6050_RANGE_4_G);
    mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
    mpu_available = true;
  } else {
    Serial.println("[MPU6050] Warning: Sensor not found, using default stillness data.");
    mpu_available = false;
  }

  // 4. Configure Wi-Fi
  if (USE_SOFT_AP) {
    WiFi.softAP(AP_SSID, AP_PASS);
    Serial.print("[WiFi] Created Access Point: ");
    Serial.println(AP_SSID);
    Serial.print("[WiFi] ESP32 IP Address: ");
    Serial.println(WiFi.softAPIP());
  } else {
    Serial.print("[WiFi] Connecting to: ");
    Serial.println(WIFI_SSID);
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 25) {
      delay(500);
      Serial.print(".");
      attempts++;
    }

    if (WiFi.status() == WL_CONNECTED) {
      Serial.println("\n[WiFi] Connected!");
      Serial.print("[WiFi] ESP32 IP Address: ");
      Serial.println(WiFi.localIP());
    } else {
      Serial.println("\n[WiFi] Failed to connect! Starting fallback SoftAP mode...");
      WiFi.softAP(AP_SSID, AP_PASS);
      Serial.print("[WiFi] Fallback SoftAP IP: ");
      Serial.println(WiFi.softAPIP());
    }
  }

  // 5. Start WebSocket Server
  webSocket.begin();
  webSocket.onEvent(webSocketEvent);
  Serial.println("[WebSocket] Server started on port 81 (ws://<IP>:81)");

  // 6. Configure Hardware Timer for 250 Hz EEG Sampling
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  // ESP32 Arduino Core 3.x API
  eegTimer = timerBegin(1000000); // 1 MHz resolution (1 tick = 1 microsecond)
  timerAttachInterrupt(eegTimer, &onEEGTimer);
  timerAlarm(eegTimer, 4000, true, 0); // 4000 us = 250 Hz, auto-reload, infinite count
#else
  // ESP32 Arduino Core 2.x API (legacy)
  // Prescaler = 80 -> 1 tick = 1 microsecond (ESP32 clock 80MHz)
  // Alarm = 4000 ticks -> 4000 us = 250 Hz
  eegTimer = timerBegin(0, 80, true);
  timerAttachInterrupt(eegTimer, &onEEGTimer, true);
  timerAlarmWrite(eegTimer, 4000, true);
  timerAlarmEnable(eegTimer);
#endif

  Serial.println("[EEG] 250 Hz sampling timer started.");
  Serial.println("--- Ready for telemetry streaming ---\n");
}

// ==========================================
// 6. MAIN LOOP
// ==========================================
void loop() {
  webSocket.loop();

  unsigned long currentMillis = millis();

  // Transmit 1 telemetry packet per second
  if (currentMillis - lastBroadcast >= BROADCAST_INTERVAL_MS) {
    lastBroadcast = currentMillis;

    // 1. Read 9 FSRs
    int fsr_values[9];
    for (int i = 0; i < 9; i++) {
      fsr_values[i] = analogRead(FSR_PINS[i]);
    }

    // 2. Read DHT11 Temperature & Humidity
    float t1 = dht1.readTemperature();
    float h1 = dht1.readHumidity();
    float t2 = dht2.readTemperature();
    float h2 = dht2.readHumidity();

    if (isnan(t1)) t1 = 25.0;
    if (isnan(h1)) h1 = 50.0;
    if (isnan(t2)) t2 = 23.0;
    if (isnan(h2)) h2 = 48.0;

    // 3. Read MPU6050 Accel & Gyro
    float accel[3] = {0.0, 0.0, 9.81};
    float gyro[3]  = {0.0, 0.0, 0.0};

    if (mpu_available) {
      sensors_event_t a, g, temp;
      mpu.getEvent(&a, &g, &temp);
      accel[0] = a.acceleration.x;
      accel[1] = a.acceleration.y;
      accel[2] = a.acceleration.z;
      gyro[0]  = g.gyro.x;
      gyro[1]  = g.gyro.y;
      gyro[2]  = g.gyro.z;
    }

    // 4. Copy 250 EEG samples snapshot from timer buffer
    int eeg_snapshot[EEG_BUFFER_SIZE];
    portENTER_CRITICAL(&timerMux);
    int count = eeg_index;
    for (int i = 0; i < EEG_BUFFER_SIZE; i++) {
      eeg_snapshot[i] = (i < count) ? eeg_buffer[i] : 2048;
    }
    eeg_index = 0; // Reset buffer pointer for next second
    portEXIT_CRITICAL(&timerMux);

    // 5. Build JSON Payload
#if defined(ARDUINOJSON_VERSION_MAJOR) && ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
    JsonArray fsrArr = doc["fsr"].to<JsonArray>();
    for (int i = 0; i < 9; i++) fsrArr.add(fsr_values[i]);

    doc["temp1"] = round(t1 * 10.0) / 10.0;
    doc["temp2"] = round(t2 * 10.0) / 10.0;
    doc["hum1"]  = round(h1 * 10.0) / 10.0;
    doc["hum2"]  = round(h2 * 10.0) / 10.0;

    JsonArray accelArr = doc["accel"].to<JsonArray>();
    accelArr.add(round(accel[0] * 100.0) / 100.0);
    accelArr.add(round(accel[1] * 100.0) / 100.0);
    accelArr.add(round(accel[2] * 100.0) / 100.0);

    JsonArray gyroArr = doc["gyro"].to<JsonArray>();
    gyroArr.add(round(gyro[0] * 1000.0) / 1000.0);
    gyroArr.add(round(gyro[1] * 1000.0) / 1000.0);
    gyroArr.add(round(gyro[2] * 1000.0) / 1000.0);

    JsonArray eegArr = doc["eeg"].to<JsonArray>();
    for (int i = 0; i < EEG_BUFFER_SIZE; i++) {
      eegArr.add(eeg_snapshot[i]);
    }
#else
    DynamicJsonDocument doc(4096);
    JsonArray fsrArr = doc.createNestedArray("fsr");
    for (int i = 0; i < 9; i++) fsrArr.add(fsr_values[i]);

    doc["temp1"] = round(t1 * 10.0) / 10.0;
    doc["temp2"] = round(t2 * 10.0) / 10.0;
    doc["hum1"]  = round(h1 * 10.0) / 10.0;
    doc["hum2"]  = round(h2 * 10.0) / 10.0;

    JsonArray accelArr = doc.createNestedArray("accel");
    accelArr.add(round(accel[0] * 100.0) / 100.0);
    accelArr.add(round(accel[1] * 100.0) / 100.0);
    accelArr.add(round(accel[2] * 100.0) / 100.0);

    JsonArray gyroArr = doc.createNestedArray("gyro");
    gyroArr.add(round(gyro[0] * 1000.0) / 1000.0);
    gyroArr.add(round(gyro[1] * 1000.0) / 1000.0);
    gyroArr.add(round(gyro[2] * 1000.0) / 1000.0);

    JsonArray eegArr = doc.createNestedArray("eeg");
    for (int i = 0; i < EEG_BUFFER_SIZE; i++) {
      eegArr.add(eeg_snapshot[i]);
    }
#endif

    doc["ts"] = currentMillis;

    // 6. Serialize & Broadcast over WebSocket
    String output;
    serializeJson(doc, output);
    webSocket.broadcastTXT(output);
  }
}
