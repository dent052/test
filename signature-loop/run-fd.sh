#!/usr/bin/env bash
# usage: run-fd.sh <site_dir> "<題材>"   比較用：frontend-design スキルだけで terra に作らせる（画像生成は可、shoot.js は渡さない）
set -euo pipefail
FD=${FD:?frontend-design の SKILL.md と gen-image.sh を置いたフォルダ}
mkdir -p "$1"; d=$(cd "$1" && pwd)
codex exec -m gpt-6.1-terra -c model_reasoning_effort='"high"' --skip-git-repo-check \
  --sandbox workspace-write -c sandbox_workspace_write.network_access=true --add-dir /tmp --cd "$d" \
  "あなたはWebサイトの制作者です。$FD/SKILL.md（デザインの指針）を読み、それに従ってこのフォルダにブランドサイトを作ってください。
題材：$2
形式：index.html / style.css / main.js（素の HTML/CSS/JS、file:// で開いて動く）と img/。
画像が必要なら $FD/gen-image.sh で作ってよい（引数：<画像フォルダ> <名前> <幅x高さ> <透過 0|1> \"<プロンプト>\"、timeout は長めに）。
確認のためにスクリーンショットを撮って自分で見てよい（node で require('playwright') が使える。chromium.launch() は引数不要）。
質問はしないで最後まで作り切ること。終わったら5行で報告。" </dev/null > "$d/_codex.log" 2>&1
tail -6 "$d/_codex.log"
