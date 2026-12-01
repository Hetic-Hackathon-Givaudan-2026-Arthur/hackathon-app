"""Original placeholder artwork for missing team photos; not photographs.
Run from web/ with Pillow installed. Does not touch public/images/bank.
"""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import math, random
W,H=1400,1000
OUT=Path('public/images/fallback'); OUT.mkdir(parents=True,exist_ok=True)
R=random.Random(900)
def canvas(a,b):
    im=Image.new('RGB',(W,H)); d=ImageDraw.Draw(im)
    for y in range(H):
        t=y/(H-1); d.line((0,y,W,y),tuple(round(x*(1-t)+z*t) for x,z in zip(a,b)))
    return im
def save(im,name):
    im.save(OUT/(name+'.jpg'),quality=87,optimize=True)
def fruit(name,outer,inner,bg,kiwi=False):
    im=canvas(bg,(239,231,211)); d=ImageDraw.Draw(im)
    d.ellipse((250,760,1150,920),fill=(191,181,155))
    d.ellipse((710,125,1240,670),fill=outer)
    d.ellipse((780,175,1140,610),fill=tuple(min(255,v+12) for v in outer))
    d.ellipse((104,220,900,930),fill=outer)
    d.ellipse((145,258,859,895),fill=(250,238,205))
    d.ellipse((169,282,835,871),fill=inner)
    cx,cy=502,576
    if kiwi:
        d.ellipse((414,498,590,654),fill=(230,226,160))
        for i in range(34):
            a=i*math.tau/34; x=cx+math.cos(a)*210; y=cy+math.sin(a)*181
            d.ellipse((x-8,y-13,x+8,y+13),fill=(58,55,33))
    else:
        for i in range(10):
            a=i*math.tau/10
            d.line((cx,cy,cx+math.cos(a)*325,cy+math.sin(a)*287),fill=(250,231,190),width=10)
        d.ellipse((477,553,527,600),fill=(252,241,207))
    if name=='mandarine': d.ellipse((980,80,1270,175),fill=(78,111,63))
    save(im,name)
fruit('citron',(230,182,32),(246,211,95),(231,227,195))
fruit('orange',(226,119,38),(239,156,55),(241,222,193))
fruit('mandarine',(209,100,34),(241,145,55),(231,222,190))
fruit('pamplemousse',(225,149,91),(226,112,124),(242,218,206))
fruit('kiwi',(132,99,60),(133,177,73),(218,226,193),True)
for name in ['calanques','village-pierre','oliveraie','marche','port']:
    im=canvas((199,219,218),(239,225,199)); d=ImageDraw.Draw(im)
    if name=='calanques':
        d.rectangle((0,530,W,H),fill=(63,140,151)); d.polygon([(0,90),(400,200),(620,625),(400,1000),(0,1000)],fill=(220,211,181)); d.polygon([(1400,150),(1050,250),(925,530),(1100,850),(1400,1000)],fill=(207,198,166)); d.polygon([(0,120),(280,220),(370,410),(0,330)],fill=(95,114,73))
    elif name in ['village-pierre','port']:
        d.rectangle((0,680,W,H),fill=(94,157,165) if name=='port' else (186,170,135));
        for i in range(9):
            x=i*165-30; y=R.randint(290,530); c=R.choice([(215,186,149),(229,211,180),(192,161,131)])
            d.rectangle((x,y,x+155,720),fill=c); d.polygon([(x-8,y),(x+78,y-50),(x+163,y)],fill=(166,112,82))
            for k in range(2): d.rectangle((x+25+k*65,y+95,x+55+k*65,y+152),fill=(90,114,109))
        if name=='port':
            for x in [220,650,1060]: d.polygon([(x,820),(x+230,820),(x+180,870),(x+40,870)],fill=(248,240,218)); d.line((x+110,820,x+110,570),fill=(89,98,90),width=5)
    elif name=='oliveraie':
        d.rectangle((0,490,W,H),fill=(195,187,143))
        for x,y,s in [(140,410,1.1),(450,430,.8),(900,330,.7),(1150,480,1.2)]:
            d.line((x,y+300*s,x+25,y),fill=(109,92,69),width=int(27*s));
            for j in range(24):
                xx=x+R.randint(-170,160)*s; yy=y+R.randint(-150,50)*s; rr=R.randint(50,90)*s
                d.ellipse((xx-rr,yy-rr*.65,xx+rr,yy+rr*.65),fill=R.choice([(125,145,105),(157,168,127),(100,125,88)]))
    else:
        d.rectangle((90,260,1310,740),fill=(215,179,128));
        for i in range(8): d.rectangle((90+i*153,260,90+(i+1)*153,405),fill=(245,231,198) if i%2 else (170,113,78))
        for row in range(3):
            for i in range(10):
                x=140+i*120; y=505+row*125; c=R.choice([(214,133,56),(225,182,67),(123,151,83),(195,96,72)]); d.ellipse((x,y,x+95,y+86),fill=c)
    save(im,name)
for name in ['mousse-legere','mousse-cremeuse','eau-fraiche','gel-fondant','soyeuse','sable-fin','lait','duvet','brume']:
    im=canvas((206,222,223),(245,242,230)); d=ImageDraw.Draw(im,'RGBA')
    if name=='mousse-legere':
        for _ in range(70):
            x=R.randrange(W); y=R.randrange(H); r=R.randrange(22,140); d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,30),outline=(255,255,255,205),width=5)
    elif name in ['mousse-cremeuse','lait','gel-fondant','soyeuse','brume']:
        col={'mousse-cremeuse':(255,249,230),'lait':(255,253,240),'gel-fondant':(132,188,183),'soyeuse':(220,206,190),'brume':(241,245,242)}[name]
        for j in range(13):
            pts=[(x,400+j*53+math.sin(x/210+j*.48)*145) for x in range(-20,W+40,12)]
            d.line(pts,fill=(*col,150 if name!='mousse-cremeuse' else 240),width=95 if name in ['mousse-cremeuse','lait','brume'] else 45)
        if name=='brume': im=im.filter(ImageFilter.GaussianBlur(25))
    elif name=='eau-fraiche':
        for i in range(36):
            x=R.randrange(W); y=R.randrange(H); r=R.randrange(10,55); d.ellipse((x-r,y-r,x+r,y+r),fill=(102,165,180,80),outline=(255,255,255,190),width=4)
        for j in range(6): d.line([(x,420+j*55+math.sin(x/220)*80) for x in range(W)],fill=(111,182,194,100),width=22)
    elif name=='sable-fin':
        im=canvas((235,217,178),(203,171,126)); d=ImageDraw.Draw(im,'RGBA')
        for j in range(12): d.line([(x,50+j*80+math.sin(x/260+j)*75) for x in range(W)],fill=(255,240,211,100),width=20)
    else:
        for i in range(60):
            x=R.randrange(W); y=R.randrange(H); d.ellipse((x-120,y-28,x+120,y+28),fill=(255,255,249,100))
    save(im,name)
