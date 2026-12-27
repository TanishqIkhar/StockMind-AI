"""Sanity tests for project configuration and provenance contract (Week 1)."""

from datetime import date

from stockmind.config import DataProvenance, load_config


def test_default_config_loads_and_has_chronological_splits() -> None:
    cfg = load_config()
    splits = cfg["splits"]
    train_end = date.fromisoformat(splits["train_end"])
    val_start = date.fromisoformat(splits["val_start"])
    val_end = date.fromisoformat(splits["val_end"])
    test_start = date.fromisoformat(splits["test_start"])
    test_end = date.fromisoformat(splits["test_end"])

    assert train_end < val_start <= val_end < test_start <= test_end


def test_subset_selection_does_not_leak_past_train_end() -> None:
    cfg = load_config()
    selection_end = date.fromisoformat(cfg["data"]["subset"]["selection_end_date"])
    train_end = date.fromisoformat(cfg["splits"]["train_end"])
    assert selection_end <= train_end


def test_simulation_provenance_and_quantiles_sorted() -> None:
    cfg = load_config()
    assert cfg["simulation"]["provenance"] == DataProvenance.SIMULATED.value
    quantiles = cfg["forecasting"]["quantiles"]
    assert quantiles == sorted(quantiles)
    assert all(0.0 < q < 1.0 for q in quantiles)
