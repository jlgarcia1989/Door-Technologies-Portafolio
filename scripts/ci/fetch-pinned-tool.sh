#!/bin/sh
# Brings a pinned tool to a runner (design D11 of ci-pipeline): it downloads the archive of its release, stops unless
# the SHA-256 is the reviewed one, and takes nothing but the tool out of it.
#
# Usage: sh scripts/ci/fetch-pinned-tool.sh <https address of the .tar.gz> <SHA-256> <name of the tool> <folder>
# It prints the name and the SHA-256 of each licence file of the archive, which are compared with the repository of the
# tool when its version changes. It exits with 0 when the tool is in the folder, with 1 when the download or a check
# fails, and with 2 when it cannot use an argument.
set -eu

# Prints why the script stops, and stops it with the given code.
stop() {
  printf '%s\n' "$2" >&2
  exit "$1"
}

# Prints the SHA-256 of its input.
sha256() {
  sha256sum | cut -d ' ' -f 1
}

[ "$#" -eq 4 ] || stop 2 'usage: sh scripts/ci/fetch-pinned-tool.sh <https address of the .tar.gz> <SHA-256> <name of the tool> <folder>'
address=$1
expected=$2
tool=$3
folder=$4

case $address in
  https://*) ;;
  *) stop 2 "pinned tool: \"$address\" does not start with https://" ;;
esac
printf '%s' "$expected" | grep -Eqx '[0-9a-f]{64}' || stop 2 "pinned tool: \"$expected\" is not a SHA-256 in small letters"
[ -d "$folder" ] || stop 2 "pinned tool: \"$folder\" is no folder"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
archive=$work/archive.tar.gz

curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 3 \
  --connect-timeout 20 --max-time 120 --output "$archive" "$address" || stop 1 "pinned tool: cannot download $address"
actual=$(sha256 < "$archive")
[ "$actual" = "$expected" ] || stop 1 "pinned tool: the SHA-256 of $address is $actual, and not $expected"

tar -tzf "$archive" > "$work/names"
grep -Fqx -- "$tool" "$work/names" || stop 1 "pinned tool: the archive has no $tool"
if grep -Ei '(^|/)(licen[cs]e|copying|notice)[^/]*$' "$work/names" > "$work/licences"; then
  while IFS= read -r name; do
    printf 'licence file: %s %s\n' "$(tar -xzOf "$archive" -- "$name" | sha256)" "$name"
  done < "$work/licences"
else
  printf 'licence file: none in the archive\n'
fi

tar -xzf "$archive" -C "$folder" -- "$tool"
