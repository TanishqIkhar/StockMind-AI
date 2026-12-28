"""Optional startup artifact bootstrapper for stateless cloud containers.

If processed data/model artifacts are absent (e.g. fresh Render/Railway container)
and ARTIFACTS_URL is configured (e.g. a GitHub Release zip asset), downloads and
extracts them safely into the repository root before uvicorn boots.
"""

from __future__ import annotations

import os
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from stockmind.config import resolve_project_root


def ensure_artifacts(project_root: Path | None = None) -> bool:
    root = project_root or resolve_project_root(__file__, parents_up=3)
    ready_marker = root / "data" / "processed" / "favorita_subset.parquet"
    model_marker = root / "models" / "lgbm_point_7d.txt"
    if ready_marker.exists() and model_marker.exists():
        return True

    url = os.getenv("ARTIFACTS_URL", "").strip()
    if not url:
        print("[bootstrap] Artifacts missing and ARTIFACTS_URL not set; starting empty.")
        return False

    print(f"[bootstrap] Downloading StockMind artifacts from {url} ...")
    tmp_path: Path | None = None
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "stockmind-bootstrap"})
        with urllib.request.urlopen(req, timeout=180) as resp:
            with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tf:
                tmp_path = Path(tf.name)
                while True:
                    chunk = resp.read(1024 * 1024)
                    if not chunk:
                        break
                    tf.write(chunk)

        root_resolved = root.resolve()
        with zipfile.ZipFile(tmp_path, "r") as zf:
            for member in zf.infolist():
                target = (root_resolved / member.filename).resolve()
                if root_resolved not in target.parents and target != root_resolved:
                    raise ValueError(f"Unsafe zip entry path: {member.filename}")
            zf.extractall(root_resolved)

        print(f"[bootstrap] Artifacts extracted. ready={ready_marker.exists()}")
        return ready_marker.exists()
    except Exception as exc:
        print(f"[bootstrap] Warning: failed to fetch artifacts: {exc}")
        return False
    finally:
        if tmp_path is not None and tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


if __name__ == "__main__":
    ensure_artifacts()
