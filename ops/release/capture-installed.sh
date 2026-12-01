#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $# == 5 ]] || { echo 'Usage: capture-installed.sh SITE_ROOT UNIT NEW_OUTPUT DB_CONTAINER PROXY_CONTAINER' >&2; exit 2; }
root=$(realpath -e -- "$1")
unit=$2
out=$(realpath -m -- "$3")
[[ $out != "$root" && $out != "$root/"* && ! -e $out && ! -L $out && -d $(dirname "$out") ]]
tools_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
release=$(realpath -e -- "$root/current")
[[ $(dirname "$release") == "$root/releases" ]]
label=$(basename "$release")
pid=$(systemctl show "$unit" -p MainPID --value)
[[ $pid =~ ^[1-9][0-9]*$ ]]
node="$release/runtime/node_modules/node-linux-x64/bin/node"
check_source() {
  [[ $(systemctl show "$unit" -p ActiveState --value) == active ]]
  [[ $(systemctl show "$unit" -p MainPID --value) == "$pid" ]]
  [[ $(realpath -e "$root/current") == "$release" ]]
  [[ $(realpath -e "/proc/$pid/cwd") == "$release/app" ]]
  [[ $(realpath -e "/proc/$pid/exe") == "$(realpath -e "$node")" ]]
}
check_source
stage=$(mktemp -d -- "$(dirname "$out")/.notebook-capture.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
for item in .next node_modules src scripts public package.json package-lock.json next.config.ts tsconfig.json; do
  [[ -e $release/app/$item ]]
done
# Permit only install/runtime files. Never archive a site root or follow external runtime links.
python3 - "$release" <<'PY'
import os, sys
from pathlib import Path
root = Path(sys.argv[1])
def check(path):
    if not path.resolve(strict=True).is_relative_to(root):
        raise ValueError(f"Install path points outside release: {path.relative_to(root)}")
for directory in ("app", "runtime", "app/.next", "app/node_modules", "app/src", "app/scripts", "app/public"):
    check(root / directory)
for directory in ("runtime", "app/.next", "app/node_modules", "app/src", "app/scripts", "app/public"):
    for parent, dirs, files in os.walk(root / directory):
        for name in dirs + files:
            path = Path(parent, name)
            if path.is_symlink(): check(path)
for filename in ("package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "next-env.d.ts"):
    path = root / "app" / filename
    if path.exists(): check(path)
PY
items=(runtime app/.next app/node_modules app/src app/scripts app/public app/package.json app/package-lock.json app/next.config.ts app/tsconfig.json)
[[ ! -f $release/app/next-env.d.ts ]] || items+=(app/next-env.d.ts)
tar -C "$release" --exclude='app/.next/cache' --exclude='app/.next/dev' --exclude='app/.next/trace*' \
  --exclude='app/.next/diagnostics' --exclude='.env*' --exclude='*.pem' --exclude='*.key' \
  --exclude='.npmrc' --exclude='.git' --exclude='*.log' -czf "$stage/app.tar.gz" "${items[@]}"
# Inspect container identities only; never include docker inspect or environment dumps in the package.
db=$(docker inspect --type container --format '{{.Image}}' "$4")
proxy=$(docker inspect --type container --format '{{.Image}}' "$5")
python3 "$tools_dir/images.py" save "$stage" "$db" "$proxy"
check_source
(
  cd "$stage"
  python3 - "$label" "$unit" "$("$node" --version)" "$(sha256sum app.tar.gz | cut -d' ' -f1)" <<'PY'
import json, sys
from pathlib import Path
label, unit, version, digest = sys.argv[1:]
images = Path("images.json")
Path("release.json").write_text(json.dumps(dict(kind="installed-capture", layout="installed",
    commit=None, installed_label=label, source_unit=unit, node_version=version, app_sha256=digest,
    images=json.loads(images.read_text())), indent=2) + "\n")
images.unlink()
PY
  mkdir templates
  cp "$tools_dir/images.py" templates/
  sha256sum app.tar.gz images.tar release.json templates/images.py > SHA256SUMS
  sha256sum -c SHA256SUMS
)
mv -nT -- "$stage" "$out"
[[ ! -d $stage ]] || { echo 'Capture target already exists' >&2; exit 1; }
