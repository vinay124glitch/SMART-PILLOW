import csv
import math
from functools import lru_cache

from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC

from .config import DATA_DIR

DATASET_PATH = DATA_DIR / "smart_pillow_500_complete_dataset.csv"
POSTURE_DATASET_PATH = DATA_DIR / "smart_pillow_5000_synthetic.csv"
PRESSURE_COLUMNS = tuple(f"P{index}" for index in range(1, 10))
TEMPERATURE_COLUMNS = ("Temperature1", "Temperature2")


def read_sensor(row, column):
    raw = row.get(column)
    if raw is None or not raw.strip():
        return None
    value = float(raw)
    return value if math.isfinite(value) else None


def compare_models(rows, labels, columns):
    features = [[row[column] for column in columns] for row in rows]
    x_train, x_test, y_train, y_test = train_test_split(
        features, labels, test_size=0.25, random_state=42, stratify=labels
    )
    svm = make_pipeline(StandardScaler(), LinearSVC(dual=False, random_state=42))
    return evaluate_models(columns, x_train, x_test, y_train, y_test, [("Linear SVM", svm)])


def evaluate_models(columns, x_train, x_test, y_train, y_test, other_models=()):
    forest = RandomForestClassifier(n_estimators=100, random_state=42)
    performance = []
    for name, model in (("Random Forest", forest), *other_models):
        model.fit(x_train, y_train)
        predictions = model.predict(x_test)
        precision, recall, f1, _ = precision_recall_fscore_support(
            y_test, predictions, average="macro", zero_division=0
        )
        performance.append({
            "name": name,
            "accuracy": accuracy_score(y_test, predictions),
            "precision": float(precision),
            "recall": float(recall),
            "f1": float(f1),
            "matrix": confusion_matrix(y_test, predictions, labels=model.classes_).tolist(),
        })
    return {
        "labels": forest.classes_.tolist(),
        "features": columns,
        "training_rows": len(y_train),
        "test_rows": len(y_test),
        "performance": performance,
        "importance": [
            {"feature": column, "importance": float(value)}
            for column, value in zip(columns, forest.feature_importances_)
        ],
    }


@lru_cache(maxsize=1)
def get_posture_classification():
    columns = (*PRESSURE_COLUMNS, *TEMPERATURE_COLUMNS)
    with POSTURE_DATASET_PATH.open(encoding="utf-8-sig", newline="") as source:
        rows = sorted(csv.DictReader(source), key=lambda row: int(row["Time"]))
    features = [[float(row[column]) for column in columns] for row in rows]
    labels = [row["Posture"] for row in rows]
    split = len(rows) * 4 // 5
    return evaluate_models(columns, features[:split], features[split:], labels[:split], labels[split:])


@lru_cache(maxsize=1)
def get_dataset_replay():
    with DATASET_PATH.open(encoding="utf-8-sig", newline="") as source:
        rows = sorted(csv.DictReader(source), key=lambda row: int(row["Time"]))

    sensor_rows = []
    for row in rows:
        readings = {column: read_sensor(row, column) for column in (*PRESSURE_COLUMNS, *TEMPERATURE_COLUMNS)}
        if "Temperature1" not in row:
            readings["Temperature1"] = read_sensor(row, "Temperature")
        sensor_rows.append(readings)

    complete_columns = [
        column for column in (*PRESSURE_COLUMNS, *TEMPERATURE_COLUMNS)
        if all(row[column] is not None for row in sensor_rows)
    ]
    pressure_features = [column for column in complete_columns if column in PRESSURE_COLUMNS]
    if not pressure_features:
        raise ValueError("Dataset replay requires at least one complete pressure channel")
    pressure = [[row[column] for column in pressure_features] for row in sensor_rows]
    labels = [row["Posture"] for row in rows]
    train_indices, test_indices = train_test_split(
        range(len(rows)), test_size=0.2, random_state=42, stratify=labels
    )
    model = RandomForestClassifier(n_estimators=100, random_state=42)
    model.fit([pressure[i] for i in train_indices], [labels[i] for i in train_indices])
    predictions = model.predict(pressure)
    probabilities = model.predict_proba(pressure)
    expected = [labels[i] for i in test_indices]
    predicted = predictions[test_indices]
    test_rows = set(test_indices)

    return {
        "comparison": compare_models(sensor_rows, labels, complete_columns),
        "evaluation": {
            "features": pressure_features,
            "training_rows": len(train_indices),
            "test_rows": len(test_indices),
            "accuracy": accuracy_score(expected, predicted),
            "labels": model.classes_.tolist(),
            "confusion_matrix": confusion_matrix(expected, predicted, labels=model.classes_).tolist(),
        },
        "samples": [
            {
                "time": int(row["Time"]),
                "pressure": [sensor_rows[i][column] for column in PRESSURE_COLUMNS],
                "temperature": sensor_rows[i]["Temperature1"],
                "temperatures": [sensor_rows[i][column] for column in TEMPERATURE_COLUMNS],
                "accel": [float(row[f"Acc{axis}"]) for axis in "XYZ"],
                "gyro": [float(row[f"Gyro{axis}"]) for axis in "XYZ"],
                "eeg": float(row["EEG"]),
                "recorded_posture": labels[i],
                "predicted_posture": str(predictions[i]),
                "confidence": float(max(probabilities[i])),
                "held_out": i in test_rows,
            }
            for i, row in enumerate(rows)
        ],
    }
