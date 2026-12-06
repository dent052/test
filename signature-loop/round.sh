#!/usr/bin/env bash
# usage: round.sh <loop_dir> <周の番号> <比べる前の周の番号>
# 1周を回す：サイコロ → 3題材を terra で作る → shoot.js → タイル画像 → 前の周と terra で比較
# 出力：<loop_dir>/it<N>/round.txt（サイコロ、機械チェックの件数、審査の結果）。人の比較シートへの追加は Claude が行う
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); L=$1; n=$2; prev=$3
SK=${SK:-$here/../.claude/skills/signature-site}
cd "$L"; mkdir -p it$n tiles
out=it$n/round.txt; : > $out
while IFS='|' read b brief; do
  d=$(python3 -c "import random as r; print('骨格', r.randint(1,4), '/ 画風', r.randint(1,12), '/ 色', r.randint(1,6), '/ 場所', r.randint(1,12))")
  echo "$b: $d" >> $out
  SK=$SK "$here/run-codex.sh" it$n/$b "$brief" "$d（各番号の意味は SKILL.md の表を見る）" >/dev/null 2>&1 &
done < "$here/briefs.txt"
wait
while IFS='|' read b brief; do
  c=$(node "$SK/shoot.js" it$n/$b 2>&1 | grep -c ': ' || true)
  python3 "$here/tile.py" it$n/$b tiles/it$n-$b.jpg
  j="-"; [ -f tiles/it$prev-$b.jpg ] && j=$("$here/judge.sh" tiles/it$n-$b.jpg tiles/it$prev-$b.jpg "$b")
  echo "$b: 機械チェック残り $c 件 / 審査（A=今回 B=it$prev）: $j" >> $out
done < "$here/briefs.txt"
cat $out
