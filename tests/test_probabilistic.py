"""Unit tests for Week 5 quantile crossing correction, CQR, and interval metrics."""

import numpy as np
import pytest

from stockmind.forecasting.probabilistic import (
    conformal_cqr_adjustment,
    enforce_non_crossing,
    evaluate_interval_metrics,
)


def test_enforce_non_crossing_sorts_and_clips_negative() -> None:
    raw = np.array([[-2.0, 5.0, 3.0], [1.0, 2.0, 4.0]])
    fixed, rate = enforce_non_crossing(raw)
    assert rate == pytest.approx(0.5)
    assert np.all(fixed >= 0.0)
    assert np.all(np.diff(fixed, axis=1) >= 0.0)
    assert fixed[0].tolist() == [0.0, 3.0, 5.0]


def test_cqr_adjustment_expands_undercovering_intervals() -> None:
    rng = np.random.default_rng(42)
    y_cal = rng.normal(loc=10.0, scale=5.0, size=200)
    # Deliberately too-narrow initial intervals around the mean
    lo_cal = np.full(200, 9.5)
    hi_cal = np.full(200, 10.5)
    qhat = conformal_cqr_adjustment(y_cal, lo_cal, hi_cal, alpha=0.20)
    assert qhat > 0.0

    # Check empirical coverage on the calibration pool reaches >= 0.80
    metrics = evaluate_interval_metrics(y_cal, lo_cal - qhat, hi_cal + qhat)
    assert metrics["picp"] >= 0.80
    assert metrics["mpiw"] > 1.0
