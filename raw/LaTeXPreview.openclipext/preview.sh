#!/bin/sh
set -eu
directory=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
viewer="$directory/LaTeX Preview.app/Contents/MacOS/LatexPreview"
test -x "$viewer"
export PATH="$directory/tectonic/$(/usr/bin/uname -m):${PATH:-/usr/bin:/bin}"
export POPCLIP_BUNDLE_IDENTIFIER="${OPENCLIP_BUNDLE_ID:-}"
if [ "${OPENCLIP_TEXT+x}" = x ]; then
    printf '%s' "$OPENCLIP_TEXT" | "$viewer" >/dev/null 2>&1 &
else
    exec 3<&0
    "$viewer" <&3 3<&- >/dev/null 2>&1 &
fi
