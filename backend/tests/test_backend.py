import numpy as np
import pytest
from backend.app.mock_generator import MockDataGenerator
from backend.app.dsp import EEGDSPPipeline
from backend.app.ai_classifier import PositionClassifier
from backend.app.movement import MovementDetector
from backend.app.sleep_score import SleepScoreEngine


def test_mock_generator():
    mock = MockDataGenerator()
    pkt = mock.get_next_packet()

    assert "fsr" in pkt
    assert len(pkt["fsr"]) == 9
    assert "temp1" in pkt and "temp2" in pkt
    assert "accel" in pkt and len(pkt["accel"]) == 3
    assert "gyro" in pkt and len(pkt["gyro"]) == 3
    assert "eeg" in pkt and len(pkt["eeg"]) == 250
    assert "ts" in pkt
    print("Mock generator test PASSED")


def test_dsp_pipeline():
    dsp = EEGDSPPipeline()
    # 250 samples around 2048 with 10 Hz sine
    t = np.linspace(0, 1.0, 250, endpoint=False)
    synthetic_eeg = [int(2048 + 80 * np.sin(2 * np.pi * 10 * ti)) for ti in t]

    res = dsp.process_packet(synthetic_eeg, current_ts=1000)
    assert res["fs"] > 0
    assert "diagnostics" in res
    assert res["diagnostics"]["quality"] in ["Good", "Fair", "Poor", "Disconnected / Rail"]
    assert "bands" in res
    assert "alpha" in res["bands"]
    assert len(res["spectrum"]) > 0
    print("DSP pipeline test PASSED")


def test_ai_classifier():
    clf = PositionClassifier()

    # Rule-based empty (sum 180 < 400 threshold)
    empty_res = clf.classify([20] * 9)
    assert empty_res["position"] == "Empty"

    # Rule-based Left (heavy pressure on left col: 0, 3, 6)
    left_fsr = [3000, 400, 100, 3200, 500, 150, 2800, 300, 100]
    left_res = clf.classify(left_fsr)
    assert left_res["position"] == "Left"

    # Rule-based Right (heavy pressure on right col: 2, 5, 8)
    right_fsr = [100, 400, 3000, 150, 500, 3200, 100, 300, 2800]
    right_res = clf.classify(right_fsr)
    assert right_res["position"] == "Right"

    # Rule-based Back (center heavy)
    back_fsr = [800, 3000, 800, 1200, 3800, 1200, 900, 2800, 900]
    back_res = clf.classify(back_fsr)
    assert back_res["position"] == "Back"

    # Test training from synthetic dataset
    train_data = []
    for _ in range(10):
        train_data.append(("Left", [int(v + np.random.normal(0, 50)) for v in left_fsr]))
        train_data.append(("Right", [int(v + np.random.normal(0, 50)) for v in right_fsr]))
        train_data.append(("Back", [int(v + np.random.normal(0, 50)) for v in back_fsr]))
        train_data.append(("Empty", [int(np.random.normal(50, 15)) for _ in range(9)]))

    train_res = clf.train_from_dataset(train_data)
    assert train_res["success"] is True
    assert train_res["accuracy"] >= 80.0
    print("AI classifier test PASSED")


def test_movement_detector():
    det = MovementDetector(threshold=1.2)
    # Stillness
    res_still = det.process([0.02, -0.01, 9.81], [0.001, 0.001, 0.001], [1000] * 9)
    assert res_still["movement_detected"] is False

    # Vigorous movement
    res_mov = det.process([3.5, -4.2, 14.1], [2.1, 1.8, -1.5], [1000, 2500, 1000, 3000, 500, 100, 200, 300, 400])
    assert res_mov["movement_detected"] is True
    print("Movement detector test PASSED")


def test_sleep_score_engine():
    engine = SleepScoreEngine()
    score = engine.update_running(
        movement=False,
        position="Back",
        total_pressure=18000,
        temp1=28.5,
        delta_pwr=25.0,
        beta_pwr=3.0
    )
    assert 0 <= score <= 100

    calc = engine.calculate_session_score(
        duration_seconds=3600,
        movement_count=12,
        movement_seconds=90,
        position_changes=4,
        pressures=[18000] * 60,
        temps=[28.5] * 60,
        delta_powers=[25.0] * 60,
        beta_powers=[3.0] * 60
    )
    assert 0 <= calc["final_score"] <= 100
    assert "components" in calc
    print("Sleep score engine test PASSED")


if __name__ == "__main__":
    test_mock_generator()
    test_dsp_pipeline()
    test_ai_classifier()
    test_movement_detector()
    test_sleep_score_engine()
    print("ALL BACKEND TESTS PASSED SUCCESSFULLY!")
