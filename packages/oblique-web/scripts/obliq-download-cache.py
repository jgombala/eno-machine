"""Budget the shared, disposable download cache for local audio experiments."""

import argparse
import fcntl
import math
import os
from pathlib import Path
import shutil
import subprocess


GIB = 1024 ** 3
REPO = Path(__file__).resolve().parents[3]
DEFAULT_ROOT = REPO / ".cache" / "obliq-downloads"


def gibibytes(value):
    amount = float(value)
    if not math.isfinite(amount) or amount < 0:
        raise argparse.ArgumentTypeError("enter a finite, non-negative number of GiB")
    return round(amount * GIB)


def allocated_bytes(root):
    seen = set()
    size = 0
    for directory, _, files in os.walk(root, followlinks=False):
        for name in files:
            info = (Path(directory) / name).lstat()
            key = (info.st_dev, info.st_ino)
            if key not in seen:
                seen.add(key)
                size += info.st_blocks * 512
    return size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--budget-gib", type=gibibytes, default=8 * GIB)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("status")
    run = commands.add_parser("run", help="run under the shared cache after reserving space")
    run.add_argument("--reserve-gib", type=gibibytes, required=True)
    run.add_argument("command", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    root = args.root.expanduser().resolve()
    budget = args.budget_gib
    if args.action == "status":
        print(f"{root}: {allocated_bytes(root) / GIB:.2f} / {budget / GIB:.2f} GiB")
        return 0

    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command:
        run.error("pass a command after --")

    root.mkdir(parents=True, exist_ok=True)
    env = os.environ | {
        "UV_CACHE_DIR": str(root / "uv"),
        "PIP_CACHE_DIR": str(root / "pip"),
        "HF_HUB_CACHE": str(root / "hugging-face" / "hub"),
        "HF_XET_CACHE": str(root / "hugging-face" / "xet"),
    }
    with (root / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        usage = allocated_bytes(root)
        if usage + args.reserve_gib > budget:
            run.error(f"{root} has {usage / GIB:.2f} GiB in use and the requested reserve "
                      f"would exceed the {budget / GIB:.2f} GiB cache budget")
        if args.reserve_gib > shutil.disk_usage(root).free:
            run.error("the Data volume has less free space than the requested reserve")
        result = subprocess.run(command, env=env, check=False)
        actual = allocated_bytes(root)
        print(f"{root}: {actual / GIB:.2f} / {budget / GIB:.2f} GiB", flush=True)
        if actual > budget:
            run.exit(result.returncode or 1, "The job exceeded its cache reservation. Review the "
                     "cache before the next download.\n")
        return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
