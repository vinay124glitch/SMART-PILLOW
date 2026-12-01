import os
import json
import numpy as np
from pathlib import Path
from typing import Dict, Any, List, Tuple
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, confusion_matrix
import joblib

from .config import MODEL_PATH, DEFAULT_EMPTY_THRESHOLD

CLASSES = ["Left", "Right", "Back", "Empty"]


def extract_features(fsr_values: List[float | int]) -> np.ndarray:
    """
    Extract descriptive features from 9 FSR pressure values (3x3 grid):
    - 9 raw/calibrated FSR values
    - Total pressure sum
    - Left, Center, Right column sums
    - Top, Middle, Bottom row sums
    - Centroid X (-1 to +1) and Centroid Y (-1 to +1)
    - Left-to-Right balance ratio
    """
    vals = np.array(fsr_values, dtype=np.float64)
    if len(vals) != 9:
        vals = np.pad(vals, (0, max(0, 9 - len(vals))))[:9]

    total = np.sum(vals) + 1e-6

    # 3x3 layout
    # [0, 1, 2]
    # [3, 4, 5]
    # [6, 7, 8]
    col_left = vals[0] + vals[3] + vals[6]
    col_mid = vals[1] + vals[4] + vals[7]
    col_right = vals[2] + vals[5] + vals[8]

    row_top = vals[0] + vals[1] + vals[2]
    row_mid = vals[3] + vals[4] + vals[5]
    row_bot = vals[6] + vals[7] + vals[8]

    # Centroid coordinates
    # X: col_left * -1 + col_mid * 0 + col_right * +1
    centroid_x = (col_right - col_left) / total
    # Y: row_top * -1 + row_mid * 0 + row_bot * +1
    centroid_y = (row_bot - row_top) / total

    lr_balance = (col_left - col_right) / (col_left + col_right + 1e-6)

    feats = np.concatenate([
        vals,
        [total, col_left, col_mid, col_right, row_top, row_mid, row_bot, centroid_x, centroid_y, lr_balance]
    ])
    return feats


class PositionClassifier:
    def __init__(self):
        self.rf_model: RandomForestClassifier | None = None
        self.is_rf_trained = False
        self.model_metadata: Dict[str, Any] = {}
        self.load_model()

    def load_model(self) -> bool:
        """Attempt to load trained Random Forest model from disk."""
        if MODEL_PATH.exists():
            try:
                data = joblib.load(MODEL_PATH)
                if isinstance(data, dict) and "model" in data:
                    self.rf_model = data["model"]
                    self.model_metadata = data.get("metadata", {})
                else:
                    self.rf_model = data
                self.is_rf_trained = True
                return True
            except Exception as e:
                print(f"[AI] Error loading model: {e}")
                self.is_rf_trained = False
        return False

    def rule_based_classify(self, fsr_values: List[float | int], empty_threshold: float = DEFAULT_EMPTY_THRESHOLD) -> Tuple[str, float]:
        """
        Rule-based classifier using pressure centroid and left/right balance.
        Guaranteed to work without any training data.
        """
        vals = np.array(fsr_values, dtype=np.float64)
        total = float(np.sum(vals))

        if total < empty_threshold:
            confidence = min(0.99, 1.0 - (total / (empty_threshold + 1e-6)))
            return "Empty", round(float(confidence), 2)

        col_left = vals[0] + vals[3] + vals[6]
        col_mid = vals[1] + vals[4] + vals[7]
        col_right = vals[2] + vals[5] + vals[8]

        total_lr = col_left + col_right + 1e-6
        lr_diff = (col_left - col_right) / total_lr
        centroid_x = (col_right - col_left) / (total + 1e-6)

        # Classification decision boundaries
        if lr_diff > 0.28 or centroid_x < -0.22:
            conf = min(0.98, 0.65 + abs(lr_diff) * 0.35)
            return "Left", round(float(conf), 2)
        elif lr_diff < -0.28 or centroid_x > 0.22:
            conf = min(0.98, 0.65 + abs(lr_diff) * 0.35)
            return "Right", round(float(conf), 2)
        else:
            # Centrally balanced pressure
            center_concentration = col_mid / (total + 1e-6)
            conf = min(0.96, 0.60 + center_concentration * 0.35)
            return "Back", round(float(conf), 2)

    def classify(self, fsr_values: List[float | int], empty_threshold: float = DEFAULT_EMPTY_THRESHOLD) -> Dict[str, Any]:
        """
        Predict posture using Random Forest if trained, otherwise rule-based fallback.
        """
        rule_pos, rule_conf = self.rule_based_classify(fsr_values, empty_threshold)

        if not self.is_rf_trained or self.rf_model is None:
            return {
                "position": rule_pos,
                "confidence": rule_conf,
                "model_type": "rule_based",
                "probabilities": {c: (rule_conf if c == rule_pos else round((1 - rule_conf) / 3, 2)) for c in CLASSES}
            }

        try:
            feats = extract_features(fsr_values).reshape(1, -1)
            probs = self.rf_model.predict_proba(feats)[0]
            classes_in_model = list(self.rf_model.classes_)

            prob_dict = {}
            for c in CLASSES:
                if c in classes_in_model:
                    idx = classes_in_model.index(c)
                    prob_dict[c] = round(float(probs[idx]), 3)
                else:
                    prob_dict[c] = 0.0

            best_class = max(prob_dict, key=prob_dict.get)
            best_prob = prob_dict[best_class]

            # If total pressure is below empty threshold, override with Empty
            if sum(fsr_values) < empty_threshold:
                return {
                    "position": "Empty",
                    "confidence": 0.95,
                    "model_type": "rf_override_empty",
                    "probabilities": prob_dict
                }

            return {
                "position": best_class,
                "confidence": round(best_prob, 2),
                "model_type": "random_forest",
                "probabilities": prob_dict
            }
        except Exception as e:
            print(f"[AI] Random Forest inference failed, falling back to rule-based: {e}")
            return {
                "position": rule_pos,
                "confidence": rule_conf,
                "model_type": "rule_based_fallback",
                "probabilities": {c: (rule_conf if c == rule_pos else 0.1) for c in CLASSES}
            }

    def train_from_dataset(self, labeled_samples: List[Tuple[str, List[int]]]) -> Dict[str, Any]:
        """
        Train Random Forest model from list of (label, fsr_list) samples.
        Computes accuracy score and confusion matrix.
        Saves model to disk.
        """
        if len(labeled_samples) < 12:
            return {
                "success": False,
                "message": f"Insufficient training samples ({len(labeled_samples)} provided, minimum 12 required)."
            }

        X = []
        y = []
        for label, fsr in labeled_samples:
            if label in CLASSES:
                X.append(extract_features(fsr))
                y.append(label)

        X = np.array(X)
        y = np.array(y)

        # Ensure representation
        unique_labels = np.unique(y)
        if len(unique_labels) < 2:
            return {
                "success": False,
                "message": f"At least 2 distinct posture classes required for training (got {len(unique_labels)})."
            }

        # Train Random Forest classifier
        clf = RandomForestClassifier(
            n_estimators=60,
            max_depth=7,
            min_samples_split=2,
            random_state=42
        )
        clf.fit(X, y)

        # Cross/Training evaluation
        preds = clf.predict(X)
        acc = float(accuracy_score(y, preds))

        # Confusion Matrix across CLASSES
        labels_eval = [c for c in CLASSES if c in unique_labels]
        cm = confusion_matrix(y, preds, labels=labels_eval)
        cm_dict = {}
        for i, actual in enumerate(labels_eval):
            cm_dict[actual] = {}
            for j, pred in enumerate(labels_eval):
                cm_dict[actual][pred] = int(cm[i][j])

        metadata = {
            "trained_samples": len(X),
            "classes": labels_eval,
            "accuracy": round(acc * 100.0, 1),
            "confusion_matrix": cm_dict
        }

        # Save to disk
        joblib.dump({"model": clf, "metadata": metadata}, MODEL_PATH)
        self.rf_model = clf
        self.is_rf_trained = True
        self.model_metadata = metadata

        return {
            "success": True,
            "accuracy": round(acc * 100.0, 1),
            "sample_count": len(X),
            "confusion_matrix": cm_dict,
            "metadata": metadata
        }
