#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
  echo 'Usage: bash ops/release/build.sh [--candidate] COMMIT NEW_OUTPUT_DIRECTORY' >&2
  echo 'For an offline release, set PG_IMAGE and NGINX_IMAGE to the two verified local Docker image tags.' >&2
  exit 2
}
mode=release
if [[ ${1:-} == --candidate ]]; then mode=candidate; shift; fi
[[ $# == 2 ]] || usage
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'Linux x86_64 required' >&2; exit 1; }
commit=$(git rev-parse --verify --end-of-options "$1^{commit}")
out=$(realpath -m -- "$2")
[[ ! -e $out && ! -L $out && -d $(dirname "$out") ]] || { echo 'Choose a new output under an existing directory' >&2; exit 1; }
tools_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
stage=$(mktemp -d -- "$(dirname "$out")/.notebook-build.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
bundle=$stage/bundle
app=$stage/app
mkdir -p "$bundle/templates" "$app/runtime/bin" "$app/runtime/lib/node_modules"
git archive "$commit" -- package.json package-lock.json next.config.ts next-env.d.ts tsconfig.json public scripts src | tar -x -C "$app"
templates=(build.sh images.py capture-installed.sh compose.yaml nginx.conf.template notebook.service.in compose.env.example app.env.example)
for file in "${templates[@]}"; do
  if [[ $mode == release ]]; then
    git show "$commit:ops/release/$file" > "$bundle/templates/$file"
    cmp -- "$tools_dir/$file" "$bundle/templates/$file"
  else
    cp -- "$tools_dir/$file" "$bundle/templates/$file"
  fi
done

# Include the runtime used for the build, with npm for migrations and first-user setup.
node=$(node -p 'process.execPath')
npm_cli=$(realpath "$(command -v npm)")
npm_dir=$(dirname "$(dirname "$npm_cli")")
[[ -f $npm_dir/bin/npm-cli.js ]] || { echo 'Use a Node distribution with npm/bin/npm-cli.js' >&2; exit 1; }
cp -- "$node" "$app/runtime/bin/node"
cp -a -- "$npm_dir" "$app/runtime/lib/node_modules/npm"
ln -s ../lib/node_modules/npm/bin/npm-cli.js "$app/runtime/bin/npm"
export PATH="$app/runtime/bin:$PATH"
(
  cd "$app"
  npm ci --engine-strict --include=dev --no-audit --no-fund
  node -e "require('sharp')"
  # Config validation during prerender must not inherit real credentials, upload roots or publication mode.
  export PAYLOAD_SECRET="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
  export PRIVATE_UPLOAD_DIR="$stage/build-uploads" RESEARCH_SHOWCASE_MODE=legacy NEXT_TELEMETRY_DISABLED=1
  export DATABASE_URL="${NOTEBOOK_BUILD_DATABASE_URL:-postgresql://build@127.0.0.1:1/build}"
  node -e "if (!['127.0.0.1','localhost','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname)) process.exit(1)"
  npm run build
  [[ -s .next/BUILD_ID ]]
)
tar -C "$stage" --exclude='app/.next/cache' --exclude='app/.next/dev' --exclude='app/tsconfig.tsbuildinfo' -czf "$bundle/app.tar.gz" app

if [[ $mode == release || -n ${PG_IMAGE:-} || -n ${NGINX_IMAGE:-} ]]; then
  : "${PG_IMAGE:?required}" "${NGINX_IMAGE:?required}"
  python3 "$bundle/templates/images.py" save "$bundle" "$PG_IMAGE" "$NGINX_IMAGE"
fi

(
  cd "$bundle"
  export RELEASE_KIND="$mode" SOURCE_COMMIT="$commit" APP_DIGEST="$(sha256sum app.tar.gz | cut -d' ' -f1)"
  export LOCK_DIGEST="$(sha256sum "$app/package-lock.json" | cut -d' ' -f1)"
  node --input-type=module <<'NODE'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
const env = process.env
const images = existsSync('images.json') ? JSON.parse(readFileSync('images.json', 'utf8')) : null
writeFileSync('release.json', JSON.stringify({
  kind: env.RELEASE_KIND, layout: 'bundled', commit: env.SOURCE_COMMIT, platform: process.platform + '/' + process.arch,
  node_version: process.version, app_sha256: env.APP_DIGEST, lock_sha256: env.LOCK_DIGEST,
  images
}, null, 2) + '\n')
if (images) unlinkSync('images.json')
NODE
  files=(app.tar.gz release.json templates/*)
  [[ ! -f images.tar ]] || files+=(images.tar)
  sha256sum "${files[@]}" > SHA256SUMS
  sha256sum -c SHA256SUMS
)
# Never replace an existing concurrent build.
mv -nT -- "$bundle" "$out"
[[ ! -d $bundle ]] || { echo 'Destination appeared during the build' >&2; exit 1; }
echo "$out"
