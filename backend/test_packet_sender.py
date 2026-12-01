import asyncio
import json
import math
import random
import time
import websockets

PORT = 81
HOST = "0.0.0.0"

print(f"Starting ESP32 Simulation WebSocket Server on ws://{HOST}:{PORT}...")


async def esp32_server_handler(websocket):
    print(f"Client connected from {websocket.remote_address}")
    start_ts = int(time.time() * 1000)
    packet_id = 0

    try:
        while True:
            packet_id += 1
            ts = start_ts + (packet_id * 1000)

            # Alternate posture every 30 packets: Back -> Left -> Right -> Back
            cycle = (packet_id // 30) % 4
            if cycle == 0:
                # Back
                fsr = [900, 2600, 950, 1800, 3600, 1850, 1100, 2900, 1150]
            elif cycle == 1:
                # Left
                fsr = [2800, 1700, 250, 3700, 2500, 320, 2900, 1800, 280]
            elif cycle == 2:
                # Right
                fsr = [260, 1750, 2850, 310, 2550, 3750, 290, 1850, 2950]
            else:
                # Empty
                fsr = [max(0, int(random.gauss(60, 20))) for _ in range(9)]

            # Add breathing modulation
            breath = 1.0 + 0.03 * math.sin(packet_id * 2 * math.pi / 4.0)
            fsr = [min(4095, max(0, int(v * breath + random.gauss(0, 20)))) for v in fsr]

            # IMU
            is_mov = random.random() < 0.08
            if is_mov:
                accel = [round(random.gauss(0.2, 2.5), 3), round(random.gauss(-0.2, 2.5), 3), round(9.81 + random.gauss(0.0, 3.0), 3)]
                gyro = [round(random.gauss(0.0, 1.2), 3), round(random.gauss(0.0, 1.2), 3), round(random.gauss(0.0, 1.2), 3)]
            else:
                accel = [round(random.gauss(0.04, 0.04), 3), round(random.gauss(-0.05, 0.04), 3), round(9.81 + random.gauss(0.0, 0.05), 3)]
                gyro = [round(random.gauss(0.0, 0.005), 4), round(random.gauss(0.0, 0.005), 4), round(random.gauss(0.0, 0.005), 4)]

            # EEG: 250 samples (Delta, Alpha, Beta, Gamma + 50 Hz mains + noise)
            eeg = []
            beta_amp = 26.0 if not is_mov else 72.0
            gamma_amp = 15.0 if not is_mov else 36.0
            for i in range(250):
                t = packet_id + (i / 250.0)
                alpha_mod = 1.0 + 0.5 * math.sin(2 * math.pi * 0.25 * t)
                alpha = 60 * alpha_mod * math.sin(2 * math.pi * 10.2 * t)
                beta_mod = 1.0 + 0.35 * math.sin(2 * math.pi * 0.18 * t + 0.7)
                beta = beta_amp * beta_mod * math.sin(2 * math.pi * 18.5 * t)
                gamma_mod = 1.0 + 0.45 * math.sin(2 * math.pi * 0.32 * t + 1.4)
                gamma = gamma_amp * gamma_mod * (
                    0.65 * math.sin(2 * math.pi * 38.0 * t) +
                    0.35 * math.sin(2 * math.pi * 66.0 * t + 0.4)
                )
                delta = 80 * math.sin(2 * math.pi * 2.0 * t)
                hum50 = 20 * math.sin(2 * math.pi * 50.0 * t)
                noise = random.gauss(0, 15)
                val = int(max(0, min(4095, round(2048 + alpha + beta + gamma + delta + hum50 + noise))))
                eeg.append(val)

            pkt = {
                "fsr": fsr,
                "temp1": round(25.5 + 0.02 * (packet_id % 100), 2),
                "temp2": round(23.2 + 0.005 * (packet_id % 100), 2),
                "hum1": round(53.0 + 0.03 * (packet_id % 100), 1),
                "hum2": round(49.0 + 0.01 * (packet_id % 100), 1),
                "accel": accel,
                "gyro": gyro,
                "eeg": eeg,
                "ts": ts
            }

            await websocket.send(json.dumps(pkt))
            await asyncio.sleep(1.0)
    except websockets.exceptions.ConnectionClosed:
        print(f"Client disconnected: {websocket.remote_address}")


async def main():
    async with websockets.serve(esp32_server_handler, HOST, PORT):
        print(f"Hardware emulator running on ws://localhost:{PORT}")
        await asyncio.Future()  # run forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("Server stopped.")
