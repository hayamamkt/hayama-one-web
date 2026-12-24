import math, random, json, sys
random.seed(5)
U=40; OX=720; OY=120; C=0.866
def P(i,j,z=0): return (OX+C*U*(i-j), OY+0.5*U*(i+j)-z)
def S(ps): return " ".join(f"{x:.0f},{y:.0f}" for x,y in ps)
base=[]; items=[]
def poly(ps,f,dst=None,extra=""): (base if dst is None else dst).append(f'<polygon points="{S(ps)}" fill="{f}"{extra}/>')
# 海
base.append('<rect width="1440" height="720" fill="{{sea}}"/>')
for gx in range(-60,1500,120):
    for gy in range(0,760,90):
        x=gx+(60 if (gy//90)%2 else 0)
        if random.random()<.5: poly([(x,gy),(x+120,gy),(x+60,gy+90)],"{{seaBand}}")
# 島（在格子座標畫橢圓再投影）
def ring(r1,r2,n=26,jit=.05):
    pts=[]
    for k in range(n):
        a=2*math.pi*k/n; r=1+random.uniform(-jit,jit)
        pts.append((6.5+r1*r*math.cos(a),6+r2*r*math.sin(a)))
    return pts
outer=ring(7.6,7.0)
poly([P(i,j,-22) for i,j in outer],"#A88B5E")
poly([P(i,j) for i,j in outer],"#E8D9B0")
inner=[(6.5+(i-6.5)*.86,6+(j-6)*.86) for i,j in outer]
poly([P(i,j) for i,j in inner],"{{grass}}")
for k in range(40):
    i=random.uniform(1,12); j=random.uniform(1,11)
    if ((i-6.5)/6.2)**2+((j-6)/5.7)**2<1:
        poly([P(i,j),P(i+.9,j),P(i+.4,j+.8)],"{{grass2}}")
# 小路
def path(a,b,w=.45):
    (i1,j1),(i2,j2)=a,b
    dx,dy=i2-i1,j2-j1; L=math.hypot(dx,dy); nx,ny=-dy/L*w,dx/L*w
    poly([P(i1+nx,j1+ny),P(i2+nx,j2+ny),P(i2-nx,j2-ny),P(i1-nx,j1-ny)],"#E6D7B6")
plaza=(6.5,6)
for t in [(3.2,4),(9.5,3),(10,8.2),(3.5,9),(6.5,12.6)]: path(plaza,t)
c=P(*plaza); base.append(f'<ellipse cx="{c[0]:.0f}" cy="{c[1]:.0f}" rx="56" ry="28" fill="#E6D7B6"/>')
# 碼頭
poly([P(6,12.4),P(7,12.4),P(7,14.6),P(6,14.6)],"#B98E5E")
def box(i,j,w,d,h,top,left,right,extra=None,key=None):
    g=[]
    a=P(i,j+d); b=P(i+w,j+d); c2=P(i+w,j)
    poly([a,b,(b[0],b[1]-h),(a[0],a[1]-h)],left,g)
    poly([b,c2,(c2[0],c2[1]-h),(b[0],b[1]-h)],right,g)
    poly([P(i,j,h),P(i+w,j,h),P(i+w,j+d,h),P(i,j+d,h)],top,g)
    if extra: g+=extra(i,j,w,d,h)
    items.append((key if key is not None else i+w+j+d,g))
def tree(i,j,s=1):
    x,y=P(i,j); g=[f'<polygon points="{x-11*s:.0f},{y:.0f} {x:.0f},{y-34*s:.0f} {x:.0f},{y+3:.0f}" fill="#4E9A57"/>',f'<polygon points="{x:.0f},{y-34*s:.0f} {x+11*s:.0f},{y:.0f} {x:.0f},{y+3:.0f}" fill="#357A43"/>']
    items.append((i+j+.2,g))
# Breakout 電玩館：深色＋霓虹
def neon(i,j,w,d,h):
    a=P(i,j+d,h-10); b=P(i+w,j+d,h-10); a2=P(i,j+d,h-18); b2=P(i+w,j+d,h-18)
    x,y=P(i+w/2,j+d,h)
    return [f'<polygon points="{S([a,b,b2,a2])}" fill="#FF5FA2"/>',
            f'<polygon points="{S([P(i+.3,j+d,8),P(i+.3+w*.35,j+d,8),P(i+.3+w*.35,j+d,40),P(i+.3,j+d,40)])}" fill="{{{{win}}}}"/>',
            f'<rect x="{x-46:.0f}" y="{y-34:.0f}" width="92" height="26" rx="6" fill="#120E24" stroke="#FF5FA2" stroke-width="3"/><text x="{x:.0f}" y="{y-15:.0f}" text-anchor="middle" font-family="Chakra Petch, sans-serif" font-weight="700" font-size="16" fill="#FFB4D2">FEVER</text>']
box(2.2,3,2.2,1.8,62,"#2B2540","#231C3A","#1A1430",neon)
# 希戟羅之塔：紫石塔＋頂端骰子
def dice(i,j,w,d,h):
    x,y=P(i+w/2,j+d/2,h)
    return [f'<polygon points="{x:.0f},{y-58:.0f} {x+20:.0f},{y-46:.0f} {x:.0f},{y-34:.0f} {x-20:.0f},{y-46:.0f}" fill="#D8C8FF"/>',
            f'<polygon points="{x-20:.0f},{y-46:.0f} {x:.0f},{y-34:.0f} {x:.0f},{y-12:.0f} {x-20:.0f},{y-24:.0f}" fill="#9A7BFF"/>',
            f'<polygon points="{x:.0f},{y-34:.0f} {x+20:.0f},{y-46:.0f} {x+20:.0f},{y-24:.0f} {x:.0f},{y-12:.0f}" fill="#5B33E0"/>',
            f'<polygon points="{S([P(i+w,j+.3,h-30),P(i+w,j+.9,h-30),P(i+w,j+.9,h-70),P(i+w,j+.3,h-70)])}" fill="#7B4DFF"/>']
box(9,2.2,1.4,1.4,130,"#7A6C9A","#5B4E78","#3F3558",dice)
# 任命：機庫＋像素火箭
def hangar(i,j,w,d,h):
    a=P(i+.4,j+d); b=P(i+w-.4,j+d)
    door=f'<polygon points="{S([a,b,(b[0],b[1]-34),(a[0],a[1]-34)])}" fill="#1B2733"/>'
    x,y=P(i+w+.9,j+.6)
    rk=(f'<rect x="{x-8:.0f}" y="{y-70:.0f}" width="16" height="58" fill="#E9EEF3"/><rect x="{x-8:.0f}" y="{y-82:.0f}" width="16" height="12" fill="#FF8A3D"/>'
        f'<rect x="{x-16:.0f}" y="{y-30:.0f}" width="8" height="18" fill="#5DA9FF"/><rect x="{x+8:.0f}" y="{y-30:.0f}" width="8" height="18" fill="#5DA9FF"/><rect x="{x-4:.0f}" y="{y-58:.0f}" width="8" height="8" fill="#5DA9FF"/>')
    return [door,rk]
box(8.8,7.2,2.2,1.6,46,"#C9CED4","#AEB5BD","#8F98A2",hangar)
x,y=P(10.2,9.6); items.append((19.9,[f'<polygon points="{S([P(9.8,9.4),P(10.8,9.4),P(10.8,10.2),P(9.8,10.2)])}" fill="#2E2826"/>',f'<polygon points="{S([P(9.95,9.55),P(10.65,9.55),P(10.65,10.05),P(9.95,10.05)])}" fill="#120E0C"/>']))
# 葉山的部屋：小屋＋腳踏車
def roof(i,j,w,d,h):
    r1=P(i,j+d/2,h+22); r2=P(i+w,j+d/2,h+22)
    x,y=P(i+w+.5,j+d-.2)
    bike=f'<g fill="none" stroke="#1B2733" stroke-width="3"><circle cx="{x-12:.0f}" cy="{y-8:.0f}" r="8"/><circle cx="{x+12:.0f}" cy="{y-8:.0f}" r="8"/><path d="M{x-12:.0f} {y-8:.0f} L{x-2:.0f} {y-22:.0f} L{x+8:.0f} {y-22:.0f} L{x+12:.0f} {y-8:.0f} M{x-2:.0f} {y-22:.0f} L{x+2:.0f} {y-8:.0f}"/></g>'
    win=f'<polygon points="{S([P(i+.5,j+d,12),P(i+1.1,j+d,12),P(i+1.1,j+d,28),P(i+.5,j+d,28)])}" fill="{{{{win}}}}"/>'
    return [f'<polygon points="{S([P(i,j+d,h),P(i+w,j+d,h),r2,r1])}" fill="#D9734E"/>',f'<polygon points="{S([P(i+w,j+d,h),P(i+w,j,h),r2])}" fill="#B85A3A"/>',win,bike]
box(2.6,8.2,1.8,1.6,34,"#F7F4EE","#E8DFD0","#CFC6B6",roof)
# 施工中空地（未公開的下一個）
def lot(i,j,w,d,h):
    g=[f'<polygon points="{S([P(i,j),P(i+w,j),P(i+w,j+d),P(i,j+d)])}" fill="#CDB892"/>']
    for t in range(6):
        fx,fy=P(i+w*t/5,j+d); g.append(f'<rect x="{fx-2:.0f}" y="{fy-16:.0f}" width="4" height="16" fill="#F2A33B"/>')
    fx,fy=P(i+w,j+d); ax,ay=P(i,j+d); g.append(f'<line x1="{ax:.0f}" y1="{ay-10:.0f}" x2="{fx:.0f}" y2="{fy-10:.0f}" stroke="#F2A33B" stroke-width="3"/>')
    sx,sy=P(i+w/2,j+d/2); g.append(f'<rect x="{sx-3:.0f}" y="{sy-44:.0f}" width="6" height="44" fill="#7F5530"/><rect x="{sx-22:.0f}" y="{sy-62:.0f}" width="44" height="26" rx="4" fill="#FFD23F" stroke="#1B2733" stroke-width="2"/><text x="{sx:.0f}" y="{sy-43:.0f}" text-anchor="middle" font-size="18" font-weight="900" fill="#1B2733">？</text>')
    return g
box(6.2,1.6,1.8,1.6,0,"#CDB892","#CDB892","#CDB892",lot)
# 公告欄（最新消息）
x,y=P(7.6,10.8); items.append((18.6,[f'<rect x="{x-2:.0f}" y="{y-40:.0f}" width="4" height="40" fill="#7F5530"/><rect x="{x+26:.0f}" y="{y-40:.0f}" width="4" height="40" fill="#7F5530"/><rect x="{x-8:.0f}" y="{y-58:.0f}" width="44" height="30" rx="3" fill="#A0703F"/><rect x="{x-3:.0f}" y="{y-53:.0f}" width="14" height="10" fill="#F7F4EE"/><rect x="{x+15:.0f}" y="{y-51:.0f}" width="14" height="12" fill="#FFE27A"/>']))
# 作品陳列館：白牆、藍色玻璃圓頂，四面旗子
def museum(i,j,w,d,h):
    g=[]
    cx,cy=P(i+w/2,j+d/2,h)
    g.append(f'<ellipse cx="{cx:.0f}" cy="{cy-8:.0f}" rx="24" ry="16" fill="#BFE3F2"/><ellipse cx="{cx:.0f}" cy="{cy-14:.0f}" rx="16" ry="9" fill="#E8F6FB"/>')
    for k,col in enumerate(["#3F86D0","#E2574C","#2FA58C","#F0AE2E"]):
        fx,fy=P(i+.2+k*(w-.4)/3.2,j+d,h-14); g.append(f'<rect x="{fx:.0f}" y="{fy-14:.0f}" width="8" height="14" fill="{col}"/>')
    dx,dy=P(i+w/2,j+d)
    g.append(f'<rect x="{dx-7:.0f}" y="{dy-22:.0f}" width="14" height="22" fill="#F1E4C4"/>')
    return g
box(4.2,0.5,2.0,1.5,40,"#F7F4EE","#E8DFD0","#CFC6B6",museum)
for t in [(1.5,6),(1.8,7.2),(4.8,2),(5.2,11),(11.6,5),(12,6.2),(8.2,1.2),(11.5,10.4),(4.6,6.8),(8.6,5.2),(1.6,4.6),(12.2,8.2)]: tree(*t)
for k,g in sorted(items,key=lambda z:z[0]): base+=g
base.append('<rect width="1440" height="720" fill="#0B1230" opacity="{{shadeOp}}"/>')
print("\n".join(base))
spots={"breakout":P(3.3,3.6,90),"sigiroll":P(9.7,2.9,190),"ninmei":P(9.9,8,80),"blog":P(3.5,9,72),"lot":P(7.1,2.4,70),"news":P(7.9,10.8,70),"works":P(5.2,1.25,80)}
print(json.dumps({k:[round(a),round(b)] for k,(a,b) in spots.items()}),file=sys.stderr)
