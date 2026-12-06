#!/usr/bin/env bash
# usage: judge.sh <A.jpg> <B.jpg> "<題材>"  → A / B / ?（入れ替えて2回聞き、揃わなければ ?）
# 手がかり（好みのメモ）は渡さない：渡すと人との一致率が下がった（20組で検証）
set -uo pipefail
ask() {
  local home; home=$(mktemp -d); cp ~/.codex/auth.json "$home/"
  CODEX_HOME="$home" codex exec -m gpt-6.1-terra -c model_reasoning_effort='"medium"' --skip-git-repo-check --sandbox read-only -i "$1" -i "$2" 2>/dev/null <<P | tail -1 | grep -o '[AB]' | tail -1
1枚目がサイトA、2枚目がサイトBのスクリーンショット（各4画面）です。題材：$3 のブランドサイト。依頼者はどちらを良いと判断するか予想してください。
最後の行は A か B の1文字だけにしてください。その前に理由を1文。
P
  rm -rf "$home"
}
r1=$(ask "$1" "$2" "$3"); r2=$(ask "$2" "$1" "$3")
case "$r2" in A) r2=B;; B) r2=A;; esac
[ -n "$r1" ] && [ "$r1" = "$r2" ] && echo "$r1" || echo "?"
