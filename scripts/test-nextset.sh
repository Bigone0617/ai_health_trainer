#!/bin/sh
set -eu
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
./node_modules/.bin/tsc --target ES2022 --module commonjs --esModuleInterop --skipLibCheck --strict --outDir "$tmp" tests/*.test.ts
node --test "$tmp/tests/"*.test.js
