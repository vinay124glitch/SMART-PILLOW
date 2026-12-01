import asyncio
import json
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.esp32_client import esp32_manager

def run_all_tests():
    with TestClient(app) as client:
        # 1. Status
        res = client.get("/api/status")
        assert res.status_code == 200
        data = res.json()
        assert "status" in data
        assert "mock_mode" in data
        assert data["mock_mode"] is True
        print("[E2E] /api/status OK:", data["status"])

        # 2. Formula
        res = client.get("/api/sleep-score/formula")
        assert res.status_code == 200
        data = res.json()
        assert "equation" in data
        assert "weights_with_eeg" in data
        print("[E2E] /api/sleep-score/formula OK")

        # 3. Session lifecycle
        start_res = client.post("/api/sessions/start", json={"name": "E2E Test Session"})
        assert start_res.status_code == 200
        sess_info = start_res.json()
        sess_id = sess_info["session_id"]
        print("[E2E] Started session:", sess_id)

        curr_res = client.get("/api/sessions/current")
        assert curr_res.status_code == 200
        assert curr_res.json()["active"] is True

        stop_res = client.post("/api/sessions/stop")
        assert stop_res.status_code == 200
        summary = stop_res.json()
        assert "sleep_score" in summary
        print("[E2E] Stopped session, score:", summary["sleep_score"])

        detail_res = client.get(f"/api/sessions/{sess_id}")
        assert detail_res.status_code == 200

        pdf_res = client.get(f"/api/sessions/{sess_id}/pdf")
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert len(pdf_res.content) > 1000
        print("[E2E] PDF export OK (size:", len(pdf_res.content), "bytes)")

        csv_res = client.get(f"/api/sessions/{sess_id}/csv")
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res.headers["content-type"]
        print("[E2E] CSV export OK")

        del_res = client.delete(f"/api/sessions/{sess_id}")
        assert del_res.status_code == 200
        print("[E2E] Session deletion OK")

        # 4. WebSocket test
        with client.websocket_connect("/ws/live") as websocket:
            # Trigger packet immediately via manager
            pkt = esp32_manager.mock_gen.get_next_packet()
            payload = esp32_manager.process_raw_packet(pkt)
            websocket.send_text('{"action": "test"}')
            # receive the initial or broadcast packet
            received = websocket.receive_json()
            assert "sensors" in received or "type" in received
            print("[E2E] WebSocket telemetry streaming OK!")

        # 5. Frontend SPA serving
        res = client.get("/")
        assert res.status_code == 200
        assert "Smart Pillow" in res.text
        print("[E2E] Frontend SPA serving OK!")

    print("ALL END-TO-END VERIFICATION CHECKS PASSED!")


if __name__ == "__main__":
    run_all_tests()

