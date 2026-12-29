#!/bin/bash
# Open the selected path in an editor. Prints nothing, or one JSON error toast; always exits 0.
LC_ALL=C

fail() { # fixed strings only: nothing from the selection goes into the JSON
  printf '{"type":"toast","message":"%s","style":"error"}\n' "$1"
  exit 0
}

trim() {
  REPLY=${1#"${1%%[![:space:]]*}"}
  REPLY=${REPLY%"${REPLY##*[![:space:]]}"}
}

expand_home() {
  case $1 in
    '~' | '~/'*) REPLY=$HOME${1#?} ;;
    *) REPLY=$1 ;;
  esac
}

trim "$OPENCLIP_TEXT"; path=$REPLY
case $path in
  \"*\" | \'*\' | \`*\`) path=${path:1:${#path}-2} ;;
esac

case $path in
  file://*)
    url=${path#file://}
    case $url in
      /*) ;;
      localhost/*) url=${url#localhost} ;;
      *) fail "Unsupported file URL" ;;
    esac
    bad='%($|[^0-9A-Fa-f]|[0-9A-Fa-f]($|[^0-9A-Fa-f])|00)'
    [[ $url =~ $bad ]] && fail "Unsupported file URL"
    url=${url//\\/\\\\}
    printf -v path '%b' "${url//\%/\\x}"
    ;;
esac

[[ -z $path ]] && fail "No path selected"
[[ $path == *[[:cntrl:]]* ]] && fail "Selection must be a single line"
expand_home "$path"; path=$REPLY
[[ $path == '~'* ]] && fail "~user paths are not supported"
[[ $path == /* ]] || fail "Path is not absolute"

pos=
if [[ ! -e $path ]]; then
  suffix='^(.*):[0-9]+$'
  base=$path
  # One number first, then two, so an existing name ending in :12 wins.
  for _ in 1 2; do
    [[ ! -e $base && $base =~ $suffix ]] && base=${BASH_REMATCH[1]}
  done
  [[ -e $base ]] || fail "Path does not exist"
  [[ -d $base ]] || pos=${path#"$base"}
  path=$base
fi

default=/Applications/Zed.app
trim "$OPENCLIP_OPTION_EDITOR"; expand_home "${REPLY:-$default}"; editor=$REPLY
[[ $editor == "$default" && ! -e $editor ]] && editor=$HOME$default
while [[ $editor == ?*/ ]]; do editor=${editor%/}; done
[[ $editor == /* ]] || fail "Editor path is not absolute"
[[ -e $editor ]] || fail "Editor not found"

name=${editor##*/}
if [[ -d $editor ]]; then
  [[ $name == *.app ]] || fail "Editor cannot be run"
  case ${name%.app} in
    Zed) kind=zed cli=$editor/Contents/MacOS/cli ;;
    "Visual Studio Code") kind=code cli=$editor/Contents/Resources/app/bin/code ;;
    "Sublime Text") kind=subl cli=$editor/Contents/SharedSupport/bin/subl ;;
    *) kind=app cli=/usr/bin/open ;;
  esac
else
  cli=$editor
  case $name in
    zed | code | subl) kind=$name ;;
    *) kind=other ;;
  esac
fi
[[ -f $cli && -x $cli ]] || fail "Editor cannot be run"

window=-n
if [[ $OPENCLIP_OPTION_WINDOW == reuse ]]; then
  case $kind in
    zed) window=-e ;;
    code) window=-r ;;
    *) window= ;;
  esac
fi
case $kind in
  zed | subl) args=($window) ;;
  code) args=($window ${pos:+--goto}) ;;
  app) args=(-a "$editor") pos= ;;
  other) args=() pos= ;;
esac

[[ $path == /* ]] || fail "Path is not absolute"
"$cli" ${args[@]+"${args[@]}"} "$path$pos" </dev/null >/dev/null 2>&1 || fail "Could not open in editor"
exit 0
