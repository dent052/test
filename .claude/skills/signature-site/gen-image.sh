#!/usr/bin/env bash
# usage: gen-image.sh <img_dir> <name> <WxH> <transparent:0|1> "<prompt>"
# 1枚生成して <img_dir>/<name>.png に保存する。
# Codex の作業フォルダ(CODEX_HOME)を毎回分けるので、並行して動く他の生成と画像が混ざらない。
set -euo pipefail
[ $# -eq 5 ] || { echo "usage: $0 <img_dir> <name> <WxH> <transparent:0|1> \"<prompt>\"" >&2; exit 2; }
mkdir -p "$1"; dir=$(cd "$1" && pwd); name=$2; size=$3; trans=$4; prompt=$5
out="$dir/$name.png"
home=$(mktemp -d)
trap 'rm -rf "$home"' EXIT
cp ~/.codex/auth.json "$home/"
extra=""; [ "$trans" = 1 ] && extra="背景は透過（アルファチャンネル付きPNG）。"
rm -f "$out"
CODEX_HOME="$home" codex exec --skip-git-repo-check --sandbox workspace-write --cd "$dir" \
  "画像生成ツールを使って、次の画像を1枚生成し、このディレクトリに $name.png として保存してください。サイズ${size}。${extra} 内容：${prompt} 確認や質問は不要です。" \
  </dev/null > "$dir/$name.log" 2>&1 || true
# 保存されていなければ、この実行専用の generated_images から拾う（他の作業の画像は入っていない）
if [ ! -f "$out" ]; then
  found=$(find "$home/generated_images" -name '*.png' -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)
  [ -n "$found" ] && cp "$found" "$out"
fi
[ -f "$out" ] || { echo "FAILED: $name (log: $dir/$name.log)" >&2; exit 1; }
python3 - "$out" "$trans" <<'EOF'
import sys
from PIL import Image
im = Image.open(sys.argv[1]); print(sys.argv[1], im.size, im.mode, end=' ')
if sys.argv[2] == '1':
    a = im.convert('RGBA').getpixel((0, 0))[3]
    print('transparent' if a == 0 else 'NOT TRANSPARENT')
else:
    print()
EOF
