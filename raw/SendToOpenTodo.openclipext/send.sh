#!/bin/zsh
# Send to OpenTodo: POST the selection as a new Inbox task (first line = title, rest = description).
# Shell + curl, not openclip.fetch: fetch blocks localhost/LAN, where self-hosted servers usually live.
set -u

CURL=/usr/bin/curl
JQ=""
for c in /usr/bin/jq /opt/homebrew/bin/jq /usr/local/bin/jq; do
  [[ -x "$c" ]] && { JQ="$c"; break; }
done

toast() { # toast <style> <message> -> one JSON toast effect on stdout, then stop
  if [[ -n "$JQ" ]]; then
    "$JQ" -nc --arg s "$1" --arg m "$2" '{type: "toast", message: $m, style: $s}'
  else # only reached for the "jq missing" message, which is plain ASCII
    printf '{"type":"toast","message":"%s","style":"%s"}\n' "$2" "$1"
  fi
  exit 0
}

[[ -n "$JQ" ]] || toast error "jq is required. Install it with: brew install jq"

server="${OPENCLIP_OPTION_SERVER:-}"
token="${OPENCLIP_OPTION_TOKEN:-}"
if [[ -z "$token" && -r "$HOME/.openclip/secrets.json" ]]; then
  # shortcut: assumes secrets.json is a flat {key: value} map; drop if the host always injects secret env vars
  token="$("$JQ" -r --arg k "action.${OPENCLIP_ACTION_ID:-}.option.token" '.[$k] // empty' "$HOME/.openclip/secrets.json" 2>/dev/null)"
fi

server="${server//[[:space:]]/}"
while [[ "$server" == */ ]]; do server="${server%/}"; done
server="${server%/api/v1}"
# No user:password@ (it would show in toasts), no ?query or #fragment (they would swallow the API path).
[[ "$server" =~ '^https?://[^/@?#]+(/[^?#]*)?$' ]] || toast error "Set the OpenTodo server URL (e.g. http://localhost:8080) in the extension options."
token="${token//[[:space:]]/}"
[[ -n "$token" ]] || toast error "Set an OpenTodo API token in the extension options."
[[ "$token" =~ '^[A-Za-z0-9._~+/=-]+$' ]] || toast error "The API token contains invalid characters."

body="$(printf '%s' "${OPENCLIP_TEXT:-}" | "$JQ" -Rsc '
  gsub("\r\n?"; "\n") | split("\n") as $l
  | ([$l | to_entries[] | select(.value | test("\\S"))][0]) as $f
  | if $f == null then empty else
      ($f.value | gsub("^\\s+|\\s+$"; "")) as $t
      | ($l[$f.key + 1:] | join("\n") | gsub("^\\s*\\n|\\s+$"; "")) as $rest
      | if ($t | length) > 500
        then {title: ($t[0:499] + "…"), description: ([$t, $rest] | map(select(length > 0)) | join("\n"))}
        else {title: $t} + (if ($rest | length) > 0 then {description: $rest} else {} end)
        end
    end')"
[[ -n "$body" ]] || toast error "Select some text to send to OpenTodo."

resp="$(mktemp "${TMPDIR:-/tmp}/opentodo.XXXXXX")" || toast error "Could not create a temporary file."
trap 'rm -f "$resp"' EXIT

# Token via header file (not argv) so it never shows in `ps`.
# -q (must be first) ignores ~/.curlrc; with --noproxy the token and text only go to the configured server.
code="$(printf '%s' "$body" | "$CURL" -q --noproxy '*' -sS --max-time 20 -o "$resp" -w '%{http_code}' \
  -X POST "$server/api/v1/tasks" \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -H @<(printf 'Authorization: Bearer %s\n' "$token") \
  --data-binary @- 2>/dev/null)"
case $? in
  0) ;;
  28|52|56) toast error "No reply from OpenTodo. The task may have been created; check the Inbox before retrying." ;;
  *) toast error "Could not reach OpenTodo at $server" ;;
esac

case "$code" in
  2??) # a login page or captive portal can answer 200; only a created task has an id
       "$JQ" -e '.id? // empty' "$resp" >/dev/null 2>&1 || toast error "Unexpected reply ($code). Is the server URL right? The task was not confirmed."
       toast success "Added to OpenTodo: $("$JQ" -r '.title[0:60]' <<<"$body")" ;;
  401) toast error "OpenTodo rejected the API token (401). Check the token in the extension options." ;;
  *)   msg="$("$JQ" -r '.error.message // empty' "$resp" 2>/dev/null)"
       toast error "OpenTodo error $code${msg:+: $msg}" ;;
esac
