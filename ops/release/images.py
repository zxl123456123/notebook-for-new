"""Save immutable Docker image identities and load them under release-specific names."""
import json
import re
import subprocess
import sys
import tarfile
from pathlib import Path


def docker(*args, capture=False):
    return subprocess.run(["docker", *args], check=True, text=True, capture_output=capture).stdout


def alias(role, digest):
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError("Unexpected image ID")
    return f"notebook-release/{role}:sha256-{digest[7:]}"


def save(target, pg, nginx):
    if any((target / name).exists() or (target / name).is_symlink() for name in ("images.tar", "images.json")):
        raise ValueError("Image output already exists")
    images = {}
    for role, ref, key in (("db", pg, "PG_VERSION"), ("proxy", nginx, "NGINX_VERSION")):
        info, = json.loads(docker("image", "inspect", ref, capture=True))
        env = dict(v.split("=", 1) for v in info["Config"]["Env"] if "=" in v)
        if (info["Os"], info["Architecture"]) != ("linux", "amd64"):
            raise ValueError(f"{role} needs Linux amd64")
        if role == "db" and env["PG_MAJOR"] != "17":
            raise ValueError("Expected PostgreSQL 17")
        images[role] = {"source": ref, "id": info["Id"], "version": env[key], "ref": alias(role, info["Id"])}
    # Saving by ID produces an untagged archive; loading cannot reassign shared service tags.
    docker("image", "save", "-o", str(target / "images.tar"), *(i["id"] for i in images.values()))
    (target / "images.json").write_text(json.dumps(images, indent=2) + "\n")


def load(bundle):
    subprocess.run(["sha256sum", "-c", "SHA256SUMS"], cwd=bundle, check=True)
    images = json.loads((bundle / "release.json").read_text())["images"]
    if not isinstance(images, dict) or set(images) != {"db", "proxy"}:
        raise ValueError("This release does not include both offline images")
    with tarfile.open(bundle / "images.tar") as archive:
        if any(i.get("RepoTags") for i in json.load(archive.extractfile("manifest.json"))):
            raise ValueError("Expected an archive saved by image IDs, without tags")
        if "index.json" in archive.getnames():
            entries = json.load(archive.extractfile("index.json"))["manifests"]
            if any(e.get("annotations", {}).get(k) for e in entries for k in (
                "org.opencontainers.image.ref.name", "io.containerd.image.name"
            )):
                raise ValueError("Image index includes a named reference")
    for role, image in images.items():
        if alias(role, image["id"]) != image["ref"]:
            raise ValueError("Invalid release-specific tag")
        current = docker("image", "ls", "-q", "--no-trunc", image["ref"], capture=True).split()
        if current and current != [image["id"]]:
            raise ValueError(f"Existing release tag conflicts: {image['ref']}")
    docker("image", "load", "-i", str(bundle / "images.tar"))
    for role, image in images.items():
        restored = docker("image", "inspect", "--format", "{{.Id}}", image["id"], capture=True).strip()
        if restored != image["id"]:
            raise ValueError("Restored ID differs from the manifest")
        # Some Docker versions register an image even if unpacking a layer fails.
        binary, flag = ("postgres", "--version") if role == "db" else ("nginx", "-v")
        docker("run", "--rm", "--network", "none", "--read-only", "--entrypoint", binary, restored, flag)
    for image in images.values():
        restored = image["id"]
        docker("image", "tag", restored, image["ref"])
        print(image["ref"], restored, image["version"])


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["save", destination, pg, nginx]:
            save(Path(destination), pg, nginx)
        case ["load", directory]:
            load(Path(directory))
        case _:
            sys.exit("Usage: images.py save DIRECTORY PG_IMAGE NGINX_IMAGE | load RELEASE_DIRECTORY")
