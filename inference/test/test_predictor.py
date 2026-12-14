from __future__ import annotations

from pathlib import Path

import pytest

from app.predictor import (
    detections_from_result,
    normalize_names,
    resolve_device,
)


class _Tensor:
    def __init__(self, values: list[float]) -> None:
        self._values = values

    def tolist(self) -> list[float]:
        return self._values


class _Box:
    def __init__(self, xyxy: list[float], cls: float, conf: float) -> None:
        self.xyxy = [_Tensor(xyxy)]
        self.cls = cls
        self.conf = conf


class _Boxes(list):
    pass


class _Result:
    def __init__(self, boxes: _Boxes) -> None:
        self.boxes = boxes


def _result(*boxes: _Box) -> _Result:
    return _Result(_Boxes(boxes))


def test_normalize_names_supports_dict_and_list() -> None:
    assert normalize_names({"0": "Ants", "1": "Bees"}) == {
        0: "Ants",
        1: "Bees",
    }
    assert normalize_names(["Ants", "Bees"]) == {0: "Ants", 1: "Bees"}
    assert normalize_names(None) == {}


def test_detections_are_normalized_and_sorted() -> None:
    detections = detections_from_result(
        _result(
            _Box([100, 200, 300, 400], 0, 0.5),
            _Box([0, 0, 500, 500], 1, 0.9),
        ),
        width=1000,
        height=500,
        names={0: "Ants", 1: "Bees"},
        max_detections=10,
    )

    assert [item.label for item in detections] == ["Bees", "Ants"]
    assert detections[0].bbox.x1 == pytest.approx(0.0)
    assert detections[0].bbox.y1 == pytest.approx(0.0)
    assert detections[0].bbox.x2 == pytest.approx(0.5)
    assert detections[0].bbox.y2 == pytest.approx(1.0)
    assert detections[1].bbox.x1 == pytest.approx(0.1)
    assert detections[1].bbox.y1 == pytest.approx(0.4)
    assert detections[1].bbox.x2 == pytest.approx(0.3)
    assert detections[1].bbox.y2 == pytest.approx(0.8)


def test_unknown_class_does_not_crash() -> None:
    detections = detections_from_result(
        _result(_Box([10, 10, 20, 20], 99, 0.7)),
        width=100,
        height=100,
        names={0: "Ants"},
        max_detections=10,
    )

    assert len(detections) == 1
    assert detections[0].class_id == 99
    assert detections[0].label == "unknown_99"
    assert detections[0].class_known is False


def test_clips_and_drops_degenerate_boxes() -> None:
    detections = detections_from_result(
        _result(
            _Box([-10, -20, 1100, 600], 0, 0.8),
            _Box([10, 10, 10, 20], 0, 0.9),
        ),
        width=1000,
        height=500,
        names={0: "Ants"},
        max_detections=10,
    )

    assert len(detections) == 1
    bbox = detections[0].bbox
    assert (bbox.x1, bbox.y1, bbox.x2, bbox.y2) == (0.0, 0.0, 1.0, 1.0)


def test_respects_max_detections() -> None:
    detections = detections_from_result(
        _result(
            _Box([0, 0, 10, 10], 0, 0.3),
            _Box([10, 10, 20, 20], 1, 0.9),
            _Box([20, 20, 30, 30], 2, 0.5),
        ),
        width=100,
        height=100,
        names={0: "Ants", 1: "Bees", 2: "Beetles"},
        max_detections=2,
    )

    assert [item.label for item in detections] == ["Bees", "Beetles"]


def test_resolve_device_cpu_and_onnx_mps() -> None:
    assert resolve_device("cpu") == "cpu"
    with pytest.raises(ValueError):
        resolve_device("mps", model_path=Path("model.onnx"))
