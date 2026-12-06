#!/usr/bin/env bash
# usage: run-codex.sh <site_dir> "<brief>" "<dice>"
# Codex（terra）にスキルどおりサイトを1つ作らせる。ログは <site_dir>/_codex.log
set -euo pipefail
SK=${SK:-/home/user/test/.claude/skills/signature-site}
mkdir -p "$1"; d=$(cd "$1" && pwd)
codex exec -m gpt-6.1-terra -c model_reasoning_effort='"high"' --skip-git-repo-check \
  --sandbox workspace-write -c sandbox_workspace_write.network_access=true --add-dir /tmp --cd "$d" \
  "あなたはWebサイトの制作者です。$SK/SKILL.md を読み、その手順どおりにこのフォルダにサイトを作ってください。
題材：$2
サイコロの結果（自分で振らず、これを使う）：$3
画像生成は $SK/gen-image.sh を使う。確認は node $SK/shoot.js . を実行し、出た問題を全部直し、_shots の画像を全部自分で開いて見て、SKILL.md の「確認」の項目を直す。
質問はしないで最後まで作り切ること。終わったら、作ったものと直せなかった点を5行で報告。" \
  </dev/null > "$d/_codex.log" 2>&1
tail -8 "$d/_codex.log"
