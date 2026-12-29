"""Build and smoke-test standard and runtime-only ZIPs from tracked working files."""
from hashlib import sha256
import json
from pathlib import Path
import posixpath
import re
import subprocess
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
SYSTEM = "assets/design-systems/default/"
RUNTIME = {"SKILL.md", "VERSION", "LICENSE", "agents", "scripts", "references", "assets"}
STANDARD = RUNTIME | {"README.md", "install.sh"}


def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()


def collect():
    names = subprocess.check_output(
        ["git", "ls-files", "-z", "--", *sorted(STANDARD)], cwd=ROOT
    ).decode().split("\0")
    files = {}
    for name in sorted(filter(None, names)):
        path = ROOT / name
        parts = path.relative_to(ROOT).parts
        if (not path.is_file() or path.resolve() != path
                or any(p.startswith(".") or p in {"docs", "node_modules", "evals", "test-results"}
                       for p in parts)
                or path.suffix in {".zip", ".log", ".py"}):
            raise ValueError(f"Unexpected release file: {name}")
        files[name] = path.read_bytes()
    return files


def runtime_files(standard):
    files = {
        name: data for name, data in standard.items()
        if name.split("/")[0] in RUNTIME and not Path(name).name.lower().startswith("readme")
        and "tests" not in Path(name).parts and name != SYSTEM + "review/verification.md"
    }
    # Remove references to omitted files in the archive only.
    manifest = json.loads(files[SYSTEM + "manifest.json"])
    for key in ("readme", "verification"):
        del manifest["assets"][key]
    del manifest["validation"]["browser"]
    manifest["showcase"] = {k: manifest["showcase"][k] for k in ("cwd", "offline")}
    files[SYSTEM + "manifest.json"] = encode(manifest)
    checklist = SYSTEM + "review/checklist.md"
    lines = files[checklist].decode().splitlines()
    files[checklist] = ("\n".join(s for s in lines if "(verification.md)" not in s).rstrip() + "\n").encode()
    package = json.loads(files[SYSTEM + "showcase/package.json"])
    del package["scripts"]
    files[SYSTEM + "showcase/package.json"] = encode(package)
    return files


def check_files(files, expected):
    if {name.split("/")[0] for name in files} != expected:
        raise ValueError("Missing or unexpected archive entries")
    for name, data in files.items():
        if not name.endswith(".md") or name.endswith("THIRD-PARTY.md"):
            continue
        for link in re.findall(r"\]\(([^)]+)\)", data.decode()):
            if link.startswith(("https:", "http:", "#")):
                continue
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), link.split("#")[0]))
            if target not in files:
                raise ValueError(f"Broken link in {name}: {link}")


def smoke_test(archive):
    with tempfile.TemporaryDirectory() as tmp:
        with ZipFile(archive) as z:
            z.extractall(tmp)
        kit = Path(tmp).resolve() / "design-kit"
        app = kit.parent / "app"
        app.mkdir()

        def run(name, *args):
            cmd = ["node", kit / "scripts" / (name + ".mjs"), *args]
            return json.loads(subprocess.check_output(cmd, cwd=app))

        if run("validate-assets")["status"] != "valid":
            raise ValueError("Invalid assets")
        if run("init-project", app)["status"] != "preview" or list(app.iterdir()):
            raise ValueError("Preview failed or wrote project files")
        for name, status in [("init-project", "applied"), ("connect-app", "scaffolded"),
                             ("init-project", "unchanged")]:
            if run(name, app, "--apply")["status"] != status:
                raise ValueError(f"Unexpected result from {name}")
        if run("check-update", app)["writes"] != 0:
            raise ValueError("Update check modified project files")
        for stage in ("design", "build", "review"):
            result = run("detect-project", app, "--stage", stage)
            if result["designSystem"]["status"] != "resolved":
                raise ValueError(f"Unresolved design system at {stage}")


def main():
    standard = collect()
    version = standard["VERSION"].decode().strip()
    if (not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
            or json.loads(standard[SYSTEM + "manifest.json"])["designKitVersion"] != version):
        raise ValueError("Invalid or mismatched release version")
    variants = [
        ("design-kit.zip", standard, STANDARD),
        (f"design-kit-v{version}-skill-hub.zip", runtime_files(standard), RUNTIME),
    ]
    OUTPUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT) as tmp:
        digests = []
        for filename, files, expected in variants:
            check_files(files, expected)
            archive = Path(tmp) / filename
            with ZipFile(archive, "w") as z:
                for name, data in files.items():
                    info = ZipInfo("design-kit/" + name)
                    info.external_attr = 0o100644 << 16
                    z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
            smoke_test(archive)
            digests.append(f"{sha256(archive.read_bytes()).hexdigest()}  {filename}\n")
        (Path(tmp) / "SHA256SUMS").write_text("".join(digests), encoding="ascii")
        for file in Path(tmp).iterdir():
            file.replace(OUTPUT / file.name)
        print("".join(digests), end="")


if __name__ == "__main__":
    main()
