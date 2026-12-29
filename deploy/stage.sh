#!/usr/bin/env bash
# deploy/stage.sh — stage the current build, without activating it.
set -euo pipefail
revision=$(git rev-parse --short=12 HEAD)
release="/opt/naz-website/releases/$revision"
package="scripts/verify/release-$revision"
git diff --quiet HEAD -- src studio scripts/build.mjs scripts/gallery.mjs content deploy
mkdir "$package"
cp -R dist/public dist/server.mjs deploy/nginx.conf deploy/install.sh deploy/naz-website.service "$package/"
(
  cd "$package"
  find public -type f -print | LC_ALL=C sort | while read -r file; do shasum -a 256 "$file"; done
  shasum -a 256 server.mjs nginx.conf install.sh naz-website.service
) > "$package/SHA256SUMS"
ssh oracle "sudo -n mkdir -p /opt/naz-website/releases && sudo -n mkdir '$release'"
rsync --recursive --compress --perms --chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r \
  --rsync-path='sudo -n rsync' "$package/" "oracle:$release/"
ssh oracle "cd '$release' && sha256sum --quiet -c SHA256SUMS && node --check server.mjs"
echo "Verified $release"
