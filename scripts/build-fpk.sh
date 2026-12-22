#!/bin/sh
set -eu

root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
output="$root/dist"

if ! command -v fnpack >/dev/null 2>&1; then
    printf '%s\n' 'fnpack is not on PATH' >&2
    exit 127
fi

mkdir -p -- "$output"
stage=$(mktemp -d "$output/.fpk.XXXXXXXX")
case "$stage" in
    "$output"/.fpk.*) ;;
    *) exit 1 ;;
esac
trap 'rm -rf -- "$stage"' EXIT
trap 'exit 1' HUP INT TERM
cp -R -- "$root/packaging/fnos" "$stage/com.shenb.livemonitor"
chmod 755 "$stage"/com.shenb.livemonitor/cmd/*
(
    cd -- "$stage/com.shenb.livemonitor"
    fnpack build "$@"
)
set -- "$stage"/com.shenb.livemonitor/*.fpk "$stage"/*.fpk
found=0
for package do
    if [ -f "$package" ]; then
        mv -- "$package" "$output/"
        printf '%s\n' "$output/$(basename -- "$package")"
        found=1
    fi
done
[ "$found" -eq 1 ]
