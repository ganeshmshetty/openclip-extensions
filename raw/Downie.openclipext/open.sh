#!/bin/bash
# Send every HTTP/HTTPS URL in the selection to Downie via its URL scheme.
set -u

emit() {
  local style="$1"
  local msg="$2"
  msg=${msg//\\/\\\\}
  msg=${msg//\"/\\\"}
  printf '{"type":"toast","style":"%s","message":"%s"}\n' "$style" "$msg"
}

lang="${OPENCLIP_LANGUAGE:-en}"
input="${OPENCLIP_TEXT:-}"
if [ -z "$input" ] && [ ! -t 0 ]; then
  input="$(cat)"
fi

urls=()
while IFS= read -r u; do
  [ -n "$u" ] || continue
  dup=0
  for existing in "${urls[@]+"${urls[@]}"}"; do
    if [ "$existing" = "$u" ]; then
      dup=1
      break
    fi
  done
  [ "$dup" -eq 0 ] && urls+=("$u")
done < <(printf '%s\n' "$input" | grep -oiE 'https?://[^[:space:]<>"]+' | sed -E 's/[].,;:!?)'"'"'}]+$//')

if [ ${#urls[@]} -eq 0 ]; then
  case "$lang" in
    zh-Hans*) m="没有找到链接" ;;
    zh-Hant*) m="找不到連結" ;;
    ja*)      m="URL が見つかりません" ;;
    fr*)      m="Aucune URL trouvée" ;;
    *)        m="No link found" ;;
  esac
  emit error "$m"
  exit 0
fi

sent=0
for u in "${urls[@]}"; do
  encoded="$(printf '%s' "$u" | /usr/bin/perl -pe 's/([^A-Za-z0-9\-_.~])/sprintf("%%%02X", ord($1))/ge')"
  if ! /usr/bin/open "downie://XUOpenLink?url=${encoded}" 2>/dev/null; then
    case "$lang" in
      zh-Hans*) m="未安装 Downie" ;;
      zh-Hant*) m="未安裝 Downie" ;;
      ja*)      m="Downie がインストールされていません" ;;
      fr*)      m="Downie n'est pas installé" ;;
      *)        m="Downie isn't installed" ;;
    esac
    emit error "$m"
    exit 0
  fi
  sent=$((sent + 1))
done

if [ "$sent" -eq 1 ]; then
  case "$lang" in
    zh-Hans*) m="已发送到 Downie" ;;
    zh-Hant*) m="已傳送至 Downie" ;;
    ja*)      m="Downie に送信しました" ;;
    fr*)      m="Envoyé à Downie" ;;
    *)        m="Sent to Downie" ;;
  esac
else
  case "$lang" in
    zh-Hans*) m="已发送 ${sent} 个链接到 Downie" ;;
    zh-Hant*) m="已傳送 ${sent} 個連結至 Downie" ;;
    ja*)      m="${sent} 件のリンクを Downie に送信しました" ;;
    fr*)      m="${sent} liens envoyés à Downie" ;;
    *)        m="Sent ${sent} links to Downie" ;;
  esac
fi

emit success "$m"
