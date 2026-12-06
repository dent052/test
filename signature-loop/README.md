# signature-site 改善ループの道具

- `run-codex.sh <site_dir> "<題材>" "<サイコロ>"`：Codex（gpt-6.1-terra）にスキルどおりサイトを作らせる。`SK=<skill dir>` で別版のスキルを試せる
- `tile.py <site_dir> <out.jpg>`：本編＋3セクションを1枚に（審査用）
- `judge.sh <A.jpg> <B.jpg> "<題材>"`：terra が A/B を判定。入れ替えて2回聞き、揃わなければ `?`
- `pairs.json` `human.txt` `pairs-img/`：人が判定した20組（正解データ）。審査役を変えたらこれで一致率を測る

## 審査役の検証（20組）
| 審査 | 人との一致 |
|---|---|
| 主観の30点採点（Claude） | 9/17 |
| terra 1回 | 11/20 |
| terra＋好みメモ | 11/20（メモ未使用の組 3/10） |
| terra 入替2回・揃った組のみ | 10/14 |
