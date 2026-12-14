#!/bin/bash
# يجمّع مجلد public اللي بيترفع على Firebase Hosting من ملفات الريبو
set -e
cd "$(dirname "$0")"
rm -rf public
mkdir -p public
cp -r index.html sw.js css js icons vendor sounds fonts public/
cp manifest.webmanifest public/manifest.webmanifest
# على أصل hamlagaa.web.app التطبيق على الجذر، مش على /nagaty/
sed -i 's#"id": "/nagaty/"#"id": "/"#; s#"start_url": "/nagaty/"#"start_url": "/"#; s#"scope": "/nagaty/"#"scope": "/"#' public/manifest.webmanifest
mkdir -p public/dl
# Spark plan ممنوع يخدّم ملفات تنفيذية (.apk)، فبنخزنه .bin وبنعمل rewrite على /7amlagaa.apk
[ -f 7amlagaa.apk ] && cp 7amlagaa.apk public/dl/7amlagaa
echo "public: $(find public -type f | wc -l) files, $(du -sh public | cut -f1)"
