from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[4]
DATA_ROOT = PROJECT_ROOT / "data"


def data_root() -> Path:
    return DATA_ROOT


def path_to_storage_key(path: Path) -> str:
    return path.resolve().relative_to(DATA_ROOT.resolve()).as_posix()


def resolve_storage_path(stored_path: str | None) -> Path | None:
    if not stored_path:
        return None

    path = Path(stored_path)
    if path.is_absolute():
        resolved = path.resolve()
        try:
            resolved.relative_to(DATA_ROOT.resolve())
        except ValueError:
            return None
        return resolved

    for candidate in (DATA_ROOT / path, PROJECT_ROOT / path):
        resolved = candidate.resolve()
        try:
            resolved.relative_to(DATA_ROOT.resolve())
        except ValueError:
            continue
        if resolved.exists():
            return resolved

    # Return the canonical in-data location even when missing, so callers
    # can report it or reconcile it without accepting paths outside storage.
    candidate = (DATA_ROOT / path).resolve()
    try:
        candidate.relative_to(DATA_ROOT.resolve())
    except ValueError:
        return None
    return candidate
