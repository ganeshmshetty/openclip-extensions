#!/bin/bash
# validate.sh — validate one or all OpenClip extension packages against manifest rules.
#
# Usage:
#   ./scripts/validate.sh [<path-to-extension>]
#   ./scripts/validate.sh --all
#
# Exit code: 0 = valid, 1 = invalid

set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

if ! command -v jq >/dev/null 2>&1; then
    echo "Error: jq is required but not installed. Install via 'brew install jq'." >&2
    exit 1
fi

validate_single() {
    local SRC_DIR="$1"
    if [ ! -d "$SRC_DIR" ]; then
        echo "Error: not a directory: $SRC_DIR" >&2
        return 1
    fi

    local MANIFEST=""
    for candidate in openclip.json manifest.json Config.json; do
        if [ -f "$SRC_DIR/$candidate" ]; then
            MANIFEST="$SRC_DIR/$candidate"
            break
        fi
    done

    if [ -z "$MANIFEST" ]; then
        echo "Error: no manifest (openclip.json/manifest.json) found in $SRC_DIR" >&2
        return 1
    fi

    if ! jq empty "$MANIFEST" >/dev/null 2>&1; then
        echo "Error: $MANIFEST is not valid JSON" >&2
        return 1
    fi

    local JQ_PROGRAM
    JQ_PROGRAM=$(cat <<'EOF'
# ---- helpers ----
def sv: if type == "string" then . else "" end;
def is_blank: (type != "string") or (length == 0) or (test("^[[:space:]]*$"));
def is_valid_text:
  if type == "string" then
    (length > 0 and (test("^[[:space:]]*$") | not))
  elif type == "object" then
    ((.en? // (to_entries | map(select(.value | type == "string" and (length > 0 and (test("^[[:space:]]*$") | not)))) | .[0]?.value) // "") != "")
  else
    false
  end;
def has_script:     ((.script? | sv | is_blank | not));
def has_scriptCode: ((.scriptCode? | sv | is_blank | not));
def has_url:        ((.url? | sv | is_blank | not));
def has_payload: has_script or has_scriptCode or has_url;
def kind: ((.type // "url") | ascii_downcase);
def known_kinds: ["url","urltemplate","js","javascript","applescript","shell","shellinline","script","scriptfile","textsnippet","snippet","text","websearch","web","search","keypress","keys","shortcut","keyboardshortcut","service","servicemenu","group","subactions"];
def is_group: ((kind == "group") or (kind == "subactions"));
def secondary_types: ["copy","paste","openURL","toast","success","none"];
def toast_styles: ["success","error","info"];
def input_values: ["optional","text","liveSelection","editableSelection"];

# Option metadata must be complete and unique; malformed options reject the manifest at decode.
def option_dups($p):
  ((.options? // []) as $opts
   | [ $opts[] | select(((.identifier? | sv) | is_blank) or ((.label? | is_valid_text) | not) or ((.type? | sv) | is_blank))
        | "\($p): option requires identifier, label, and type" ]
     + [ $opts | group_by(.identifier) | map(select(length > 1))
         | map("\($p): duplicate option identifier \"\(.[0].identifier)\"") ]);

# ---- per-action validation (recursive over subActions) ----
def check_action($p):
  . as $self |
  def subErrors:
    if ($self | is_group) and (($self.subActions? | type) == "array") then
      [$self.subActions
       | range(0; length) as $i
       | $self.subActions[$i] | check_action("\($p).subActions[\($i)]")]
      | add
    else [] end;
  def secondaryErrors:
    if (($self.secondary? | type) == "object") then
      [
        (($self.secondary.type? | sv) as $st |
         if ($st | is_blank) then
           "\($p): secondary requires a type (copy, paste, openURL, toast, success, or none)"
         elif (secondary_types | index($st)) == null then
           "\($p): unknown secondary type \"\($st)\" (expected copy, paste, openURL, toast, success, or none)"
         else empty end),
        (if (($self | kind) == "js" or ($self | kind) == "javascript") then
           "\($p): secondary is not supported on javascript actions; branch on openclip.input.isSecondaryClick in the script instead"
         else empty end)
      ]
    else [] end;
  def toastErrors($key):
    (($self[$key]? | type) == "object") as $present |
    if $present then
      [
        (($self[$key].style? | sv) as $ts |
         if ($ts | is_blank) then empty
         elif (toast_styles | index($ts)) == null then
           "\($p): unknown \($key).style \"\($ts)\" (expected success, error, or info)"
         else empty end)
      ]
    else [] end;
  def scriptErrors:
    if (($self.script? | sv) | is_blank | not) then
      (($self.script? | sv) as $sc |
       if ($sc | startswith("/")) or ($sc | startswith("~")) or ($sc | contains(":")) or ($sc | test("(^|/)\\.\\.(/|$)")) then
         ["\($p): script path escapes extension directory \"\($sc)\""]
       else [] end)
    else [] end;
  def requirementsErrors:
    if (($self.requirements? | type) == "object") then
      ($self.requirements) as $r |
      [
        (if ($r | has("input")) and (($r.input | type) != "string" or (input_values | index($r.input)) == null) then
           "\($p): requirements.input must be one of optional, text, liveSelection, editableSelection"
         else empty end),
        (if ($r | has("input")) and (($r | has("requiresSelection")) or ($r | has("requires-selection"))) then
           "\($p): requirements.input cannot be combined with legacy requiresSelection/requires-selection; use only input"
         else empty end),
        (if ($r | has("requiresSelection")) and (($r.requiresSelection | type) != "boolean") then
           "\($p): requirements.requiresSelection must be a boolean"
         else empty end),
        (if ($r | has("requires-selection")) and (($r["requires-selection"] | type) != "boolean") then
           "\($p): requirements.requires-selection must be a boolean"
         else empty end),
        (if ($r | has("requiresSelection")) and ($r | has("requires-selection")) and ($r.requiresSelection != $r["requires-selection"]) then
           "\($p): conflicting requiresSelection/requires-selection values; use one alias"
         else empty end),
        (if ($r | has("requiresPasteTarget")) and (($r.requiresPasteTarget | type) != "boolean") then
           "\($p): requirements.requiresPasteTarget must be a boolean"
         else empty end),
        (if ($r | has("requires-paste-target")) and (($r["requires-paste-target"] | type) != "boolean") then
           "\($p): requirements.requires-paste-target must be a boolean"
         else empty end),
        (if ($r | has("requiresPasteTarget")) and ($r | has("requires-paste-target")) and ($r.requiresPasteTarget != $r["requires-paste-target"]) then
           "\($p): conflicting requiresPasteTarget/requires-paste-target values; use one alias"
         else empty end)
      ]
    elif ($self | has("requirements")) and $self.requirements != null then
      ["\($p): requirements must be an object"]
    else [] end;
  ($self | option_dups($p)) +
  [
    (($self.type // "url") | ascii_downcase) as $t |
    if (known_kinds | index($t)) == null then
      "\($p): unknown action type \"\($t)\""
    elif ($t == "keypress" or $t == "keys") then
      (if (($self.keyPress? | sv) | is_blank) then "\($p): missing required field keyPress" else empty end)
    elif ($t == "shortcut" or $t == "keyboardshortcut") then
      (if (($self.shortcutName? | sv) | is_blank) then "\($p): missing required field shortcutName" else empty end)
    elif ($t == "group" or $t == "subactions") then
      (if (($self.subActions? | type) != "array" or (($self.subActions // []) | length) == 0) then "\($p): group requires non-empty subActions" else empty end)
    elif ($t == "service" or $t == "servicemenu") then
      empty
    else
      (if ($self | has_payload | not) then "\($p): missing required payload (url, script, or scriptCode)" else empty end)
    end
  ] + requirementsErrors + secondaryErrors + toastErrors("toast") + toastErrors("secondaryToast") + toastErrors("secondary-toast") + scriptErrors + subErrors;

# ---- top-level ----
. as $m |
def manifest_actions:
  if (($m.actions? | type) == "array") then $m.actions
  elif (($m.action? | type) == "object") then [$m.action]
  else [] end;

[
  (if (($m.identifier? | sv) | is_blank) then "manifest: missing identifier" else empty end),
  (if (($m.identifier? | sv) | test("^[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$") | not) then "manifest: identifier should be reverse-DNS (e.g. com.example.name)" else empty end),
  (if (($m.name? | is_valid_text) | not) then "manifest: missing name" else empty end),
  (if (($m.capabilities? // []) | length) > 0 then "manifest: capabilities must be empty or absent (host knows none)" else empty end),
  ($m | option_dups("manifest")),
  (manifest_actions as $acts
   | if ($acts | length) == 0 then ["manifest: requires actions (array) or action (object)"]
     else [$acts | range(0; length) as $i | $acts[$i] | check_action("actions[\($i)]")] | add
     end)
]
| flatten
EOF
    )

    local ERRORS
    ERRORS="$(jq -r "$JQ_PROGRAM | .[]" "$MANIFEST" 2>/dev/null)"
    if [ -n "$ERRORS" ]; then
        echo "✗ $MANIFEST failed validation:" >&2
        printf '  %s\n' "$ERRORS" >&2
        return 1
    fi

    # Check script references
    local MISSING=""
    local real_base
    real_base="$(cd "$SRC_DIR" && pwd -P)"
    while IFS= read -r script; do
        [ -n "$script" ] || continue
        case "$script" in
            /*|~*|*:*)
                echo "✗ $MANIFEST unsafe script path: $script" >&2
                return 1
                ;;
        esac
        if [ ! -f "$SRC_DIR/$script" ]; then
            MISSING="$MISSING missing script file: $script;"
        fi
    done < <(jq -r '[.. | objects | .script?] | map(select(type == "string" and length > 0)) | unique[]' "$MANIFEST")

    if [ -n "$MISSING" ]; then
        echo "✗ $MANIFEST references missing script file(s): $MISSING" >&2
        return 1
    fi

    # Check local icon file references
    local MISSING_ICON=""
    while IFS= read -r icon; do
        [ -n "$icon" ] || continue
        case "$icon" in
            symbol\(*|symbol:*|http://*|https://*) continue ;;
        esac
        local icon_lower
        icon_lower="$(printf '%s' "$icon" | tr '[:upper:]' '[:lower:]')"
        case "$icon_lower" in
            *.png|*.jpg|*.jpeg|*.icns|*.gif|*.svg)
                if [ ! -f "$SRC_DIR/$icon" ]; then
                    MISSING_ICON="$MISSING_ICON missing icon file: $icon;"
                fi
                ;;
            *) continue ;;
        esac
    done < <(jq -r '[.. | objects | .icon?] | map(select(type == "string" and length > 0)) | unique[]' "$MANIFEST")

    if [ -n "$MISSING_ICON" ]; then
        echo "✗ $MANIFEST references missing local icon file(s): $MISSING_ICON" >&2
        return 1
    fi

    # Validate external locales/*.json files and %key% references if locales/ exists or tokens are used
    local TOKENS
    TOKENS="$(jq -r '[.. | strings | select(test("^%[^%[:space:]]+%$")) | .[1:-1]] | unique[]' "$MANIFEST")"
    if [ -d "$SRC_DIR/locales" ] || [ -n "$TOKENS" ]; then
        if [ ! -d "$SRC_DIR/locales" ]; then
            echo "✗ $MANIFEST uses %key% localization tokens but locales/ directory is missing" >&2
            return 1
        fi

        if ! jq -e '
          def parts: split(".") | map(tonumber? // 0);
          (.minOpenClipVersion // "") | parts as $v
          | ($v[0] > 1)
            or ($v[0] == 1 and $v[1] > 13)
            or ($v[0] == 1 and $v[1] == 13 and (($v[2] // 0) >= 0))
        ' "$MANIFEST" >/dev/null 2>&1; then
            echo "✗ $MANIFEST uses external locales/ but minOpenClipVersion must be 1.13.0 or newer" >&2
            return 1
        fi

        local REQUIRED_LOCALES="en de es fr it ja ko nl pt-BR zh-Hans zh-Hant"
        local MISSING_LOCALES=""
        for req_locale in $REQUIRED_LOCALES; do
            if [ ! -f "$SRC_DIR/locales/$req_locale.json" ]; then
                MISSING_LOCALES="$MISSING_LOCALES $req_locale"
            fi
        done
        if [ -n "$MISSING_LOCALES" ]; then
            echo "✗ $SRC_DIR/locales is missing required shared-roster locale file(s):$MISSING_LOCALES" >&2
            return 1
        fi

        local EN_LOCALE="$SRC_DIR/locales/en.json"
        local LOCALE_ERRORS=""
        for loc_file in "$SRC_DIR/locales"/*.json; do
            [ -f "$loc_file" ] || continue
            local loc_name
            loc_name="$(basename "$loc_file" .json)"
            if ! printf '%s' "$loc_name" | grep -Eq '^[a-z]{2,3}(-[A-Za-z]{4})?(-([A-Z]{2}|[0-9]{3}))?$'; then
                LOCALE_ERRORS="$LOCALE_ERRORS invalid BCP 47 locale filename: locales/$loc_name.json;"
                continue
            fi
            case " $REQUIRED_LOCALES " in
                *" $loc_name "*) ;;
                *)
                    LOCALE_ERRORS="$LOCALE_ERRORS unsupported locale file locales/$loc_name.json (not in shared language roster);"
                    continue
                    ;;
            esac
            if ! jq -e 'type == "object" and (to_entries | all(.value | type == "string"))' "$loc_file" >/dev/null 2>&1; then
                LOCALE_ERRORS="$LOCALE_ERRORS locales/$loc_name.json must be a flat JSON object of string values;"
            fi
        done

        if [ -n "$LOCALE_ERRORS" ]; then
            echo "✗ $MANIFEST locale validation failed:$LOCALE_ERRORS" >&2
            return 1
        fi

        local MISSING_KEYS=""
        while IFS= read -r tok; do
            [ -n "$tok" ] || continue
            if ! jq -e --arg k "$tok" 'has($k) and (.[$k] | length > 0)' "$EN_LOCALE" >/dev/null 2>&1; then
                MISSING_KEYS="$MISSING_KEYS $tok"
            fi
        done <<< "$TOKENS"

        if [ -n "$MISSING_KEYS" ]; then
            echo "✗ $MANIFEST references %key% token(s) missing from locales/en.json:$MISSING_KEYS" >&2
            return 1
        fi
    fi

    echo "✓ Valid: $(basename "$SRC_DIR") ($MANIFEST)"
    return 0
}

TARGET="${1:-}"

if [ -z "$TARGET" ] || [ "$TARGET" = "--all" ] || [ "$TARGET" = "-a" ]; then
    echo "Validating all extensions in $REPO_ROOT/raw/*.openclipext ..."
    FAILED=0
    TOTAL=0
    for pkg in "$REPO_ROOT/raw"/*.openclipext; do
        [ -d "$pkg" ] || continue
        TOTAL=$((TOTAL + 1))
        if ! validate_single "$pkg"; then
            FAILED=$((FAILED + 1))
        fi
    done
    echo "----------------------------------------"
    if [ "$FAILED" -eq 0 ]; then
        echo "✓ All $TOTAL extensions passed validation!"
        exit 0
    else
        echo "✗ $FAILED of $TOTAL extensions failed validation." >&2
        exit 1
    fi
else
    validate_single "$TARGET"
    exit $?
fi
