# [suolo] la tavola delle giunzioni del suolo: una colonna per vista, sopra PRIMA (la build di prima) e sotto DOPO, nel Game Boy.
#   python3 strumenti/suolo_tavola.py <cartella prima> <cartella dopo> <uscita.jpg> "vista:titolo" ...   (le foto: <vista>.png)
import os, sys
from PIL import Image, ImageDraw, ImageFont
A, B, OUT = sys.argv[1:4]
V = [a.split(':', 1) for a in sys.argv[4:]]
def font(s):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default()
F1, F2 = font(24), font(15)
im0 = Image.open(os.path.join(A, V[0][0] + '.png')); W, H = im0.size; H = min(H, 712)   # il Game Boy fino ai tasti
PAD, TOP, LAB = 10, 48, 24
T = Image.new('RGB', (PAD + len(V) * (W + PAD), TOP + 2 * (H + LAB + PAD)), (24, 22, 28)); d = ImageDraw.Draw(T)
d.text((PAD, 12), 'Le giunzioni del suolo: PRIMA (sopra) e DOPO (sotto), nel Game Boy, stessa ora e stessa camera', fill=(240, 230, 210), font=F1)
for c, (k, t) in enumerate(V):
    x = PAD + c * (W + PAD)
    for r, (D, lab) in enumerate(((A, 'PRIMA'), (B, 'DOPO'))):
        y = TOP + r * (H + LAB + PAD); f = os.path.join(D, k + '.png')
        if os.path.exists(f): T.paste(Image.open(f).convert('RGB').crop((0, 0, W, H)), (x, y + LAB))
        d.text((x + 2, y + 3), '%s  %s' % (lab, t), fill=(250, 220, 120) if r else (200, 200, 210), font=F2)
T.save(OUT, quality=88); print(OUT, T.size)
