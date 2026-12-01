# ESP32 Firmware for Smart Pillow

This directory contains the Arduino sketch for the ESP32 hardware unit:
[`smart_pillow_esp32.ino`](./smart_pillow_esp32/smart_pillow_esp32.ino)

---

## 1. Required Arduino Libraries
Open the **Arduino IDE** $\rightarrow$ **Tools** $\rightarrow$ **Manage Libraries...** and install:
1. **WebSockets** by *Markus Sattler (Links2004)*
2. **ArduinoJson** by *Benoit Blanchon* (v6 or v7)
3. **DHT sensor library** by *Adafruit*
4. **Adafruit MPU6050** by *Adafruit*
5. **Adafruit Unified Sensor** by *Adafruit*

---

## 2. Hardware Wiring Diagram

### A. 9× FSR Pressure Grid (3×3 layout)
Connect each FSR in a voltage divider circuit (e.g. 10kΩ pull-down resistor to GND) to the following ADC1 pins:
- **S0 (Top-Left):** `GPIO 36` (VP)
- **S1 (Top-Center):** `GPIO 39` (VN)
- **S2 (Top-Right):** `GPIO 34`
- **S3 (Mid-Left):** `GPIO 35`
- **S4 (Mid-Center):** `GPIO 32`
- **S5 (Mid-Right):** `GPIO 33`
- **S6 (Bot-Left):** `GPIO 25`
- **S7 (Bot-Center):** `GPIO 26`
- **S8 (Bot-Right):** `GPIO 27`

*(Note: If using an analog multiplexer like CD74HC4067, connect the common SIG pin to one ADC pin and control S0-S3 channel pins).*

### B. 2× DHT11 Temperature & Humidity Sensors
- **DHT11 #1 (Contact - pillow surface):** Signal to `GPIO 4` (VCC: 3.3V or 5V, GND: GND)
- **DHT11 #2 (Ambient - pillow edge):** Signal to `GPIO 16` (VCC: 3.3V or 5V, GND: GND)

### C. MPU6050 6-DoF IMU (I2C)
- **VCC:** 3.3V
- **GND:** GND
- **SDA:** `GPIO 21`
- **SCL:** `GPIO 22`

### D. EEG Analog Lead (Instrumentation Amplifier / Front-end)
- **Signal:** `GPIO 14` (sampled at 250 Hz via hardware timer)
- **Reference / Ground:** Common GND

---

## 3. How to Flash
1. Open [`smart_pillow_esp32.ino`](./smart_pillow_esp32/smart_pillow_esp32.ino) in Arduino IDE.
2. Select your board: **Tools** $\rightarrow$ **Board** $\rightarrow$ **ESP32 Arduino** $\rightarrow$ **ESP32 Dev Module**.
3. In lines 33–34, set your Wi-Fi credentials:
   ```cpp
   const char* WIFI_SSID     = "YOUR_WIFI_SSID";
   const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
   ```
4. Connect the ESP32 via USB and select the COM port under **Tools** $\rightarrow$ **Port**.
5. Click **Upload** (Arrow icon).
6. Open **Tools** $\rightarrow$ **Serial Monitor** at **115200 baud**.
7. Note down the printed IP address (e.g. `192.168.1.105`).
8. In the Smart Pillow web dashboard **Settings**, enter this IP address with port `81` and turn **Mock mode OFF**.
