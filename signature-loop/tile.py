# usage: python3 tile.py <site_dir> <out.jpg>  本編と3セクションを2x2に並べる（審査用）
import sys,os
from PIL import Image
d=sys.argv[1]+'/_shots';W=Image.new('RGB',(1440,900))
for i,f in enumerate(['pc-1-main.png','pc-2-nav1.png','pc-3-nav2.png','pc-4-nav3.png']):
    p=f'{d}/{f}'
    if os.path.exists(p): W.paste(Image.open(p).convert('RGB').resize((720,450)),((i%2)*720,(i//2)*450))
W.resize((1000,625)).save(sys.argv[2],quality=72)
