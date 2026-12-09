import math, random
random.seed(7)
o=[]
def poly(p,f,extra=""): o.append(f'<polygon points="{" ".join(f"{x:.0f},{y:.0f}" for x,y in p)}" fill="{f}"{extra}/>')
# 海面三角面
o.append('<rect width="1440" height="640" fill="#2F8DB0"/>')
for gx in range(0,1440+120,120):
    for gy in range(0,640+80,80):
        x,y=gx+(40 if (gy//80)%2 else 0),gy
        poly([(x,y),(x+120,y),(x+60,y+80)],"#2F8DB0" if random.random()<.5 else "#3596B8")
# 島嶼（低多邊形外框）
N=22; isl=[]
for k in range(N):
    a=2*math.pi*k/N; r=1+random.uniform(-.08,.08)
    isl.append((720+560*r*math.cos(a),340+250*r*math.sin(a)))
poly([(x,y+18) for x,y in isl],"#B99868")   # 崖面
poly(isl,"#E8D9B0")                           # 沙灘
inner=[(720+(x-720)*.9,340+(y-340)*.86) for x,y in isl]
poly(inner,"#84BF76")
def inside(px,py,P=inner):
    c=False
    for i in range(len(P)):
        (x1,y1),(x2,y2)=P[i],P[i-1]
        if (y1>py)!=(y2>py) and px<(x2-x1)*(py-y1)/(y2-y1)+x1: c=not c
    return c
for gy in range(110,600,56):
    for gx in range(160,1300,64):
        x=gx+(32 if (gy//56)%2 else 0)+random.uniform(-10,10); y=gy+random.uniform(-8,8)
        tri=[(x,y),(x+64,y),(x+32,y+56)] if random.random()<.5 else [(x,y+56),(x+64,y+56),(x+32,y)]
        if all(inside(a,b) for a,b in tri): poly(tri,random.choice(["#8CC47E","#7DB870","#91C983"]))
def cone(x,y,s=1,c="#4E9A57",d="#357A43"):
    poly([(x-10*s,y),(x,y-32*s),(x,y+3)],c); poly([(x,y-32*s),(x+10*s,y),(x,y+3)],d)
def rock(x,y,s=1):
    poly([(x-26*s,y),(x,y-46*s),(x,y+6*s)],"#A7AAAE"); poly([(x,y-46*s),(x+26*s,y),(x,y+6*s)],"#7E8287")
# 樹精森林
for x,y,s in [(380,280,1.1),(410,250,.9),(440,300,1.2),(470,262,1),(400,320,.9),(500,300,.8),(455,230,.8),(360,310,.8)]: cone(x,y,s)
# 石怪山脈
for x,y,s in [(650,190,1.3),(700,170,1.6),(750,196,1.2),(610,214,.9),(790,214,.9)]: rock(x,y,s)
# 刺蝟坡
poly([(860,270),(910,236),(960,270)],"#6FA862")
for i in range(6): x=872+i*15; poly([(x,262),(x+5,246),(x+10,262)],"#8A6440")
# 哥布林營地
for x,y,c,d in [(540,470,"#C2603F","#9E4A30"),(590,490,"#A0703F","#7F5530"),(500,500,"#C2603F","#9E4A30")]:
    poly([(x-22,y),(x,y-30),(x,y+4)],c); poly([(x,y-30),(x+22,y),(x,y+4)],d)
o.append('<circle cx="560" cy="505" r="6" fill="#F2A33B"/>')
# 史萊姆沼澤
o.append('<ellipse cx="930" cy="465" rx="70" ry="26" fill="#5E9C8C"/><ellipse cx="900" cy="458" rx="30" ry="10" fill="#7FB9A8"/>')
for x,y in [(915,470),(950,462),(975,474)]: o.append(f'<path d="M{x-10} {y} q10 -22 20 0 z" fill="#7EE0C0"/>')
# 骷髏墓地
for x,y in [(1080,320),(1110,340),(1140,318),(1100,300),(1130,296)]:
    o.append(f'<rect x="{x-7}" y="{y-18}" width="14" height="18" rx="7" fill="#D9D4C7"/><rect x="{x-7}" y="{y-4}" width="14" height="4" fill="#A9A396"/>')
o.append('<path d="M1060 312 l0 -30 l-10 -12 M1060 290 l10 -14" stroke="#5B4A3A" stroke-width="4" fill="none" stroke-linecap="round"/>')
# 符號之塔
poly([(1134,236),(1150,226),(1166,236),(1166,120),(1150,110),(1134,120)],"#5B4E78")
poly([(1150,226),(1166,236),(1166,120),(1150,110)],"#3F3558")
poly([(1130,122),(1150,84),(1170,122),(1150,112)],"#2A1F3D")
o.append('<circle cx="1150" cy="150" r="7" fill="#B79CFF"/>')
# 稻草人的田＋碼頭
for i in range(4): poly([(250+i*22,430),(268+i*22,430),(288+i*22,470),(270+i*22,470)],"#D8BE6E" if i%2 else "#C9AA55")
o.append('<path d="M330 470 v-40 M316 442 h28" stroke="#7F5530" stroke-width="5" stroke-linecap="round"/><circle cx="330" cy="424" r="8" fill="#E9C46A"/>')
poly([(250,500),(290,500),(250,560),(210,560)],"#B98E5E")
# 關卡路線
nodes={"farm":(320,455),"forest":(450,285),"stone":(700,215),"hedge":(910,250),"goblin":(560,460),"slime":(930,440),"grave":(1110,330),"tower":(1150,250)}
for a,b in [("farm","forest"),("farm","stone"),("farm","goblin"),("farm","slime"),("stone","hedge"),("goblin","grave"),("slime","tower"),("grave","tower")]:
    (x1,y1),(x2,y2)=nodes[a],nodes[b]
    o.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round" opacity="0.85"/>')
print("\n".join(o))
import sys,json; print(json.dumps(nodes),file=sys.stderr)
