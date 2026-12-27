"""Convert predicted cumulative demand quantiles into discrete non-negative scenarios.

Avoids any parametric Normal/Poisson assumption: uses monotonic piecewise-linear CDF
inversion over the quantile grid with conservative tail extrapolation so intermittent,
lumpy, and right-skewed retail demand distributions are preserved.
"""

from __future__ import annotations

import numpy as np


def quantiles_to_scenarios(
    q_values: np.ndarray,
    q_probs: list[float] | np.ndarray = (0.10, 0.25, 0.50, 0.75, 0.90),
    num_scenarios: int = 50,
    lower_tail_floor: float = 0.0,
    upper_tail_spread: float = 1.25,
) -> np.ndarray:
    """Invert a monotonic quantile vector (K,) or matrix (N, K) into S scenarios.

    Parameters
    ----------
    q_values:
        Shape (N, K) or (K,) of predicted quantiles corresponding to q_probs.
    q_probs:
        Strictly increasing probabilities in (0, 1).
    num_scenarios:
        Number of equally weighted quantile-grid samples S (stratified midpoint grid).
    lower_tail_floor:
        Physical lower bound (0.0 for non-negative retail demand).
    upper_tail_spread:
        Slope multiplier extending upper tail beyond max(q_probs) to reflect right-skew.

    Returns
    -------
    scenarios:
        Array of shape (N, S) (or (S,) if 1D input), non-negative floats.
    """
    arr = np.asarray(q_values, dtype=float)
    squeeze = arr.ndim == 1
    if squeeze:
        arr = arr[None, :]
    probs = np.asarray(q_probs, dtype=float)
    if arr.shape[1] != len(probs):
        raise ValueError("q_values width must match length of q_probs")

    # Guarantee monotonicity & non-negativity
    arr = np.maximum(np.sort(arr, axis=1), lower_tail_floor)
    n = arr.shape[0]
    u_grid = (np.arange(num_scenarios, dtype=float) + 0.5) / num_scenarios

    scenarios = np.zeros((n, num_scenarios), dtype=float)
    p0, p_last = probs[0], probs[-1]
    p_prev = probs[-2] if len(probs) >= 2 else p0 * 0.5

    for i in range(n):
        row = arr[i]
        # Construct knots including boundary tails at u=0 and u=1
        lower_val = lower_tail_floor
        upper_slope = (row[-1] - row[-2]) / max(p_last - p_prev, 1e-6) if len(row) >= 2 else 0.0
        upper_val = row[-1] + upper_tail_spread * upper_slope * (1.0 - p_last)

        knot_p = np.concatenate([[0.0], probs, [1.0]])
        knot_v = np.concatenate([[lower_val], row, [max(row[-1], upper_val)]])
        scenarios[i] = np.maximum(np.interp(u_grid, knot_p, knot_v), lower_tail_floor)

    return scenarios[0] if squeeze else scenarios
