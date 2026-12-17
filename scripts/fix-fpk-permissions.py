import sys
import tarfile
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory


def fix_permissions(package: Path) -> None:
    with TemporaryDirectory(dir=package.parent) as directory:
        updated = Path(directory) / package.name
        with tarfile.open(package, "r:gz") as source:
            members = source.getmembers()
            callbacks = [
                member
                for member in members
                if member.isfile() and PurePosixPath(member.name).parent == PurePosixPath("cmd")
            ]
            if not callbacks:
                raise ValueError("FPK contains no lifecycle scripts")
            if all(member.mode == 0o755 for member in callbacks):
                return
            for member in callbacks:
                member.mode = 0o755
            with tarfile.open(updated, "w:gz") as target:
                for member in members:
                    target.addfile(member, source.extractfile(member) if member.isfile() else None)
        updated.replace(package)
        print(f"Set executable permissions on {len(callbacks)} fnOS lifecycle scripts")


if __name__ == "__main__":
    fix_permissions(Path(sys.argv[1]))
