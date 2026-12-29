#!/usr/bin/env bash
# deploy/install.sh — first installation only, from a staged, checksummed release
set -euo pipefail
release=$(pwd)
[[ $release == /opt/naz-website/releases/* ]]
[[ -f server.mjs && -f public/index.html && -f public/admin/index.html ]]
[[ ! -e /opt/naz-website/current && ! -e /etc/nginx/sites-enabled/zz-naz-website ]]
[[ ! -e /etc/systemd/system/naz-website.service && ! -e /etc/nginx/naz-website.htpasswd ]]
sha256sum --quiet --check SHA256SUMS

# Keep the private handoff outside the release. Never print it to deploy logs.
umask 077
install -d -m 700 /root/naz-website
set -C
openssl rand -base64 21 > /root/naz-website/editor-password
htpasswd -niB -C 11 naz < /root/naz-website/editor-password > /etc/nginx/naz-website.htpasswd
chown root:www-data /etc/nginx/naz-website.htpasswd
chmod 640 /etc/nginx/naz-website.htpasswd
umask 022

ln -s "$release" /opt/naz-website/current
install -m 644 naz-website.service /etc/systemd/system/naz-website.service
systemctl daemon-reload
systemctl enable --now naz-website.service
for attempt in {1..20}; do
    if [[ -S /run/naz-website/studio.sock ]]; then break; fi
    sleep 0.25
done
sudo -u www-data curl --unix-socket /run/naz-website/studio.sock -fsS http://localhost/api/site
install -m 644 nginx.conf /etc/nginx/sites-available/zz-naz-website
ln -s /etc/nginx/sites-available/zz-naz-website /etc/nginx/sites-enabled/zz-naz-website
nginx -t
systemctl reload nginx
systemctl is-active nginx naz-website.service
