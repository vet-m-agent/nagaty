#!/bin/bash
# زوّد رقم البيلد، اعمل كوميت، وpush بـdeploy key خاص بالريبو
set -e
cd "$(dirname "$0")"
CUR=$(grep -o 'app\.js?v=[0-9]*' index.html | grep -o '[0-9]*')
NEW=$((CUR+1))
sed -i "s/app\.css?v=$CUR/app.css?v=$NEW/; s/app\.js?v=$CUR/app.js?v=$NEW/" index.html
sed -i "s/nagaty-v[0-9]*/nagaty-v$NEW/" sw.js
sed -i "s/export const BUILD = [0-9]*;/export const BUILD = $NEW;/" js/version.js
git add -A
git commit -qm "${1:-update}" || true
GIT_SSH_COMMAND='ssh -i '"$HOME"'/.ssh/nagaty_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=no' git push -q git@github.com:vet-m-agent/nagaty.git HEAD:main
echo "deployed build $NEW"
