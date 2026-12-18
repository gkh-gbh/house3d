import bpy as b,bmesh,os,sys,math,random,json
from math import *
from mathutils import Vector
from pathlib import Path
root=Path(__file__).parent
assert b.app.background and not b.data.filepath
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.unit_settings.system='METRIC'
random.seed(71)
R=random.uniform
def group(name):
 global g
 g=b.data.collections.get(name) or b.data.collections.new(name)
 if not g.name in s.collection.children:s.collection.children.link(g)
colors=dict(cream='efe7d6',stone='c8b8a1',lime='ddcbb2',white='fffaf1',gold='bb8c51',teak='a5663d',oak='c98e5c',nut='73442e',grain='b97949',dark='26292a',roof='3f494d',glass='80a6ad',blue='386667',sea='328e98',linen='dcc9ae',rust='be6237',pine='224c40',leaf='678147',sage='98a469',fern='406046',sand='d8c9b4',earth='686254',screen='16232b',clay='99452c',coral='d35a25',sun='ec9634',light='ffdb91')
colors.update(onyx='263636',brass='b78a54',wine='6b2639',jade='1e675e',mist='a5bbaa')
colors['Mirror silver']='d0d6d8'
colors.update(signal='bf292d',led='66fff2',porcelain='e7eee9',stainless='88918f',ink='16262c',indigo='234557')
M={}
for k,c in colors.items():
 m=M[k]=b.data.materials.new(k)
 v=tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
 m.diffuse_color=v
 m.use_nodes=True
 t=m.node_tree;p=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
 def setv(a,x):p.inputs[a].default_value=x
 setv('Base Color',v);setv('Roughness',.52)
 if k in ('gold','roof','dark','stainless'):setv('Metallic',.65);setv('Roughness',.29)
 if k=='Mirror silver':setv('Metallic',1);setv('Roughness',.048)
 if k=='glass':setv('Alpha',.115);setv('Roughness',.07);setv('Metallic',.55);m.diffuse_color=(*v[:3],.22)
 if k=='led':setv('Emission Color',v);setv('Emission Strength',2)
 if k=='light':setv('Emission Color',v);setv('Emission Strength',7)
 if k in ('onyx','sea','teak','oak','nut','grain','lime','stone','sand','linen','cream','blue'):
  def node(a):return t.nodes.new('ShaderNode'+a)
  link=t.links.new
  tex=node('TexCoord');vec=node('VectorMath');vec.operation='MULTIPLY'
  wood=k in ('teak','nut','grain','oak')
  vec.inputs[1].default_value=(.9,18,4) if wood else (1,1,1)
  link(tex.outputs['Object'],vec.inputs[0]);n=node('TexNoise');link(vec.outputs[0],n.inputs[0])
  n.inputs['Scale'].default_value=3 if wood or k=='sea' else 6
  n.inputs['Detail'].default_value=5
  a=node('ValToRGB');link(n.outputs[0],a.inputs[0])
  for e,h,f in zip(a.color_ramp.elements,(.26,.73),(.54,1.28) if wood or k=='sea' else (.78,1.09)):
   e.position=h;e.color=tuple(q*f for q in v[:3])+(1,)
  link(a.outputs[0],p.inputs['Base Color'])
  bump=node('Bump');bump.inputs['Strength'].default_value=.32;bump.inputs['Distance'].default_value=.09 if k=='sea' else .006
  link(n.outputs[0],bump.inputs['Height']);link(bump.outputs[0],p.inputs['Normal'])
  if k=='sea':setv('Roughness',.13);setv('Coat Weight',.55)
def mesh(name,pos,vs,fs,c,r=0):
 d=b.data.meshes.new(name);d.from_pydata(vs,[],fs);d.update()
 o=b.data.objects.new(name,d);g.objects.link(o);o.location=pos;d.materials.append(M[c])
 if name in ('Crown','Shrub'):o.rotation_euler.z=sum(pos)*2.39;o.rotation_euler.x=pos[0]*.77;o.rotation_euler.y=pos[1]*5.643
 if r:
  mod=o.modifiers.new('Soft edges','BEVEL');mod.width=r;mod.segments=4 if r>.03 else 2;mod.harden_normals=True
  o.modifiers.new('Normals','WEIGHTED_NORMAL').keep_sharp=True
 return o
def B(n,x,y,z,w,d,h,c,r=.008,a=0):
 assert min(w,d,h)>0,n
 o=mesh(n,(x,y,z),[(i*w/2,j*d/2,k*h/2) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],c,min(r,min(w,d,h)*.48))
 o.rotation_euler.z=a;return o
def lathe(n,x,y,z,profile,c,N=32):
 vs=[(u*cos(i*tau/N),v*sin(i*tau/N),h) for u,v,h in profile for i in range(N)]
 L=len(vs);fs=[tuple(reversed(range(N))),tuple(range(L-N,L))]
 for j in range(0,L-N,N):
  for i in range(N):
   a=j+i;q=j+(i+1)%N;fs.append((a,q,q+N,a+N))
 o=mesh(n,(x,y,z),vs,fs,c)
 for f in list(o.data.polygons)[2:]:f.use_smooth=True
 return o
def C(x,y,z,r,h,c,n='Column',top=None):
 t=top or r
 return lathe(n,x,y,z,[(r,r,-h/2),(t,t,h/2)],c,24)
def rod(p,q,r,c,t=None):
 a=Vector(p);d=Vector(q)-a;shift=d.normalized()*(.0009*(len(b.data.objects)%13));a-=shift;d+=shift;o=C(*(a+d*.5),r,d.length,c,'Stem',t);o.rotation_euler=d.to_track_quat('Z','Y').to_euler()

 return o
def ball(x,y,z,u,v,w,c,n='Bud',sub=2):
 bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1)
 bm.verts.index_update()
 o=mesh(n,(x,y,z),[(a.co.x*u,a.co.y*v,a.co.z*w) for a in bm.verts],[tuple(a.index for a in f.verts) for f in bm.faces],c)
 bm.free()

 return o
def plant(x,y,z,h):
 C(x,y,z+h*.14,.14*h,.28*h,'cream','Planter',.18*h);C(x,y,z+h*.28,.16*h,.012,'earth')
 for i in range(15):
  a=i*tau/15;r=R(.08,.29)*h;l=R(.35,.65)*h
  p=Vector((x+.065*h*cos(a),y+.065*h*sin(a),z+h*.26));v=Vector((r*cos(a),r*sin(a),l-r*.48))
  rod(p,p+v*.74,.004*h,'fern')
  o=ball(*(p+v*.9),.065*h,.026*h,.18*h,random.choice(['leaf','fern','pine']),'Leaf',1);o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
def wall(x,y,w,h=3.4,vert=False,c='cream',z=0,d=.2):
 return B('Wall',x,y,z+h/2,d if vert else w,w if vert else d,h,c,.005)
def opening(x,y,w,vert=False,door=False,z=0,H=2.95,N=3):
 def box(n,u,l,k,m,h,c,r=.004):
  return B(n,x+(l if vert else u),y+(u if vert else l),k,m[1] if vert else m[0],m[0] if vert else m[1],h,c,r)
 if z:wall(x,y,w,z,vert)
 lintel=wall(x,y,w,3.4-H,vert,z=H)
 if door:lintel.name='Lintel'
 for i in range(N+1):
  # A moving mullion must clear both rails.
  floating=door and 0<i<N
  box('Jamb',(w-.06)*(i/N-.5)+(.011 if floating else 0),0,(H+z)/2-(.024 if floating else 0),(.048 if floating else .06,.125),H-z-(.078 if floating else .008),'dark')
 # Keep continuous crossing surfaces at doorways.
 base=.005 if door else .06
 box('Rail',0,0,z+base/2,(w-.12,.10),base,'dark',.0015)
 box('Rail',0,0,H-.03,(w-.12,.10),.06,'dark')
 sill=.012 if door else base
 panel_h=H-z-sill-.06
 for i in range(N):
  u=(w-.06)*((i+.5)/N-.5);a=(w-.06)/N-.06
  box('Pivot' if door else 'Glazing',u,0,z+sill+panel_h/2,(a-.010 if door else a,.075 if door else .014),panel_h,'nut' if door else 'glass')
  if door:
   for j in range(8):box('Veneer',u,-.046,z+sill+panel_h*(j+.5)/8,(a-.02,.017),panel_h/8-.006,'teak')
   box('Pull',u+a*.34,-.08,1.13,(.032,.055),.64,'gold')
def legs(x,y,w,d,H,z=0):
 for i in (-1,1):
  for j in (-1,1):C(x+w*i/2,y+d*j/2,z+H/2,.032,H,'nut','Leg')
def chair(x,y,sign):
 legs(x,y,.38,.39,.43)
 B('Seat',x,y,.46,.54,.54,.105,'linen',.05)
 B('Bentwood',x,y+.242*sign,.65,.52,.08,.42,'teak',.037)
 B('Backrest',x,y+.195*sign,.689,.475,.095,.294,'cream',.04)
def lamp(x,y,z,top):
 C(x,y,(z+top)/2,.013,top-z,'gold','Cord')
 ball(x,y,z,.167,.167,.17,'light','Opal',3);C(x,y,z+.14,.081,.1,'gold')
def vase(x,y,z):
 lathe('Ceramic',x,y,z,[(.09,.09,0),(.125,.125,.17),(.05,.05,.26),(.05,.05,.3)],'cream')
 for i in range(8):
  v=(x+.159*cos(i*pi/4),y+.151*sin(i*pi/4),z+R(.47,.67))
  rod((x+.028*cos(i*pi/4),y+.028*sin(i*pi/4),z+.28),v,.005,'fern');ball(*v,.049,.045,.062,'sun' if i%2 else 'rust')
def bed(y,w,c):
 B('Carpet',5.77 if y<0 else 6.045,y,.014,3.31 if y<0 else 2.76,w+1.37,.028,'linen',.013)
 B('Platform',6.33,y,.185,2.35,w+.21,.322,'nut',.057)
 B('Headboard',7.579,y,.76,.27,w+1.015,1.52,'teak',.04)
 for i in range(10):
  B('Quilted panel',7.4,y+(i-4.5)*w/10,.87,.102,w/10-.009,1.09,'linen',.044)
 B('Mattress',6.23,y,.49,2.19,w,.29,'white',.121)
 B('Duvet',5.98,y,.663,1.726,w+.09,.204,'cream',.095)
 B('Runner',5.499,y,.775,.602,w+.1,.069,c,.033)
 for i in (-1,1):
  B('Pillow',7.04,y+i*w*.245,.789,.581,w*.455,.265,'white',.128)
  B('Accent',6.714,y+i*w*.23,.893,.297,w*.329,.315,c,.127)
  a=y+i*(w/2+(.327 if y<0 else .362))
  C(6.946,a,.29525,.252 if y<0 else .281,.5345,'nut','Nightstand')
  C(6.946,a,.575,.26 if y<0 else .291,.039,'lime');lamp(6.946,a,1.45,3.4)
def closet(x,y,num):
 for i in range(num):
  Y=y+i*.599
  B('Closet',x,Y,1.426,.587,.596,2.852,'nut')
  B('Panel',x+.31,Y,1.431,.03,.581,2.806,'oak')
  B('Grip',x+.34,Y+.188,1.27,.034,.032,.7,'gold')
def bath(x,y,w,d):
 B('Tile',x,y,.006,w,d,.012,'stone')
def toilet(x,y):
 B('Tank',x,y+.246,.435,.455,.183,.813,'white',.069)
 lathe('WC',x,y-.086,.026,[(.139,.192,0),(.143,.19,.19),(.198,.287,.314),(.189,.274,.381)],'white')
 B('Seat lid',x,y-.085,.439,.388,.538,.064,'cream',.031)
 B('Flush',x,y+.241,.848,.111,.049,.012,'gold')
def vanity(x,y,w,N):
 B('Vanity',x,y,.447,w,.58,.842,'teak',.022);B('Quartz',x,y,.877,w+.03,.616,.076,'cream')
 for i in range(N):
  u=x+w*((i+.5)/N-.5)
  lathe('Basin',u,y-.04,.915,[(.159,.12,0),(.257,.183,.13),(.236,.163,.139),(.15,.109,.023)],'white')
  C(u,y+.212,1.08,.017,.334,'gold');rod((u,y+.212,1.24),(u,y+.009,1.24),.017,'gold')
  for r,c,t in [(.387,'gold',.28),(.36,'Mirror silver',.246)]:
   o=C(u,y+t,1.723,r,.039,c,'Mirror');o.rotation_euler.x=pi/2

def light(x,y,z,power,size,kind='AREA'):
 d=b.data.lights.new('Daylight',kind);o=b.data.objects.new('Daylight',d);g.objects.link(o);o.location=(x,y,z)
 d.color=(1,.665,.37);d.energy=power
 if kind=='SUN':d.angle=.133;o.rotation_euler=Vector((-x,-y,-z)).to_track_quat('-Z','Y').to_euler()
 else:d.shape='DISK';d.size=size
 return o
def camera(n,pos,target,lens,ortho=0):
 d=b.data.cameras.new(n);o=b.data.objects.new(n,d);g.objects.link(o);o.location=pos;o.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler();d.lens=lens
 if ortho:d.type='ORTHO';d.ortho_scale=ortho
 return o
def shift(dx=0,dy=0,dz=0):
 for ob in g.objects:ob.location+=Vector((dx,dy,dz))
def line(u,v,a,holes=(),V=False):
 def fill(lo,hi):
  if a==5.9 and not V and abs(lo+1.37)<.001 and hi==1.85:
   # 360 x 300 outside-air outlet for the kitchen hood.
   for x0,x1 in ((lo,-1.00),(-.64,hi)):wall((x0+x1)/2,a,x1-x0)
   wall(-.82,a,.36,h=2.5)
   wall(-.82,a,.36,h=.6,z=2.8)
   return
  if hi>lo+.001:wall(a if V else (lo+hi)/2,(lo+hi)/2 if V else a,hi-lo,vert=V)
 for l,h,k in holes:
  fill(u,l)
  if k!=0:opening(a if V else (l+h)/2,(l+h)/2 if V else a,h-l,V,k<0,max(k-1,0),2.67 if k<0 else 3.22,abs(k) if k<0 else max(1,round((h-l)/1.7)))
  u=h
 fill(u,v)
def frame(x,y,z,w,d,h=.4):
 B('Soffit',x,y,z+.05,w,d,.1,'nut')
 B('Bronze reveal',x,y,z+.135,w-.08,d-.08,.07,'dark')
 B('Ivory cornice',x,y,z+.17+(h-.17)/2,w,d,h-.17,'lime',.027)
 B('Ribbon light',x,y-d/2+.045,z+.128,w-.12,.026,.022,'light')
def guard(x,y,z,l,v=False):
 n=ceil(l/1.7)
 def piece(u,k,w,d,h,c):
  B('Balustrade',x if v else x+u,y+u if v else y,z+k,d if v else w,w if v else d,h,c,.003)
 piece(0,.05,l,.072,.1,'dark');piece(0,1.201,l,.048,.058,'gold')
 for i in range(n):piece(-l/2+l*(i+.5)/n,.637,l/n-.012,.025,1.076,'glass')
def fins(x,y,n,h,z=0):
 for i in range(n):B('Sun blade',x+.172*i,y,z+h/2,.062,.253,h,'teak',.009,.28)
def sconce(x,y,z):
 B('Wall lantern',x,y,z,.156,.14,1.43,'dark')
 B('Lamp',x,y-.081,z,.051,.023,1.18,'light')
def spots(x,y,z,n,dx):
 for j in range(n):C(x+j*dx,y,z,.071,.026,'light','Downlight')
def poolwindow(x,y,z,w,h,n):
 for i in range(n+1):B('Mullion',x-w/2+w*i/n,y,z+h/2,.063,.13,h,'dark')
 for i in range(n):
  u=x-w/2+w*(i+.5)/n
  B('Clerestory',u,y,z+5.23,w/n-.064,.017,3.42,'glass')
  B('Pane',u,y,z+1.702,w/n-.064,.017,3.404,'glass')
group('A0 Ground')
for x,y,w,d in [(0,.5,12,11),(-9.5,-1,7,14),(9.5,-1,7,14)]:
 B('Foundation',x,y,-.345,w,d,.61,'stone')
 for i in range(w):
  for j in range(d):B('Limestone',x-w/2+i+.5,y-d/2+j+.5,-.02,.998,.998,.04,random.choice(['lime','sand','lime']),.001)
group('A1 Envelope')
line(-13,13,5.9,[(-11.99,-9.59,2),(-8.46,-6.58,2.9),(-4.68,-1.37,2.14),(1.85,3.85,-2),(7.24,11.71,1.4)])
for k in (-1,1):
 side_window=(-5.105,-3.29,0) if k<0 else (-6.92,-3.29,1.3)
 line(-7.8,5.8,12.9*k,[side_window,(2.53,4.89,1.79)],True)
 if k<0:
  # Half-width west opening. Fixed low light and an outward top-hung sash.
  wy=-4.1975
  wall(-12.9,wy,1.815,.30,True)
  wall(-12.9,wy,1.815,.18,True,z=3.22)
  for y in (-5.075,-3.32):B('Jamb',-12.9,y,1.76,.125,.06,2.92,'dark')
  for z in (.33,1.46,3.19):B('Rail',-12.9,wy,z,.1,1.695,.06,'dark')
  B('Glazing',-12.9,wy,.895,.014,1.695,1.07,'glass',0)
  awning=B('Glazing',-12.9,wy,2.325,.014,1.609,1.576,'glass',0)
 line(9.5*k-3.5,9.5*k+3.5,-7.9,[(9.5*k-2.43,9.5*k+2.43,1)])
 if k<0:
  # Open-plan study only: assume independent support for the upper floor.
  # Keep the stone core, west column and upper slab. No load model is available.
  line(-7.8,-4.24,-6,V=True)
  line(1.87,5.8,-6,V=True)
 else:line(-7.8,5.8,6,[(-4.58,-3.1,0),(2.92,4.42,0)],True)
 fins(k*9.5-2.96,-8.16,8,3.4)
 sconce(k*9.5+2.94,-8.07,1.77)
# Both bedrooms now face the dining hall. Keep the night entrance north
# of the wardrobe and put the everyday door in the return by the desk.
line(-12.8,-8.76,-.96)
line(-4.44,1.87,-8.66,[(-2.34,-1.14,-1),(-.77,.35,-1)],True)
line(-8.56,-6.1,-4.34,[(-8.35,-7.13,-1)])
line(-8.96,-6.1,1.97,[(-7.29,-6.15,-1)])
line(2.07,5.8,-8.96,V=True)
spots(-7.89,.51,3.387,2,.99)
spots(-7.89,-2.29,3.387,2,.99)
line(6.1,12.8,.29,[(7.04,8.32,-1)])
poolwindow(0,-4.886,0,11.61,6.94,8)
B('Transom',0,-4.91,3.46,11.85,.159,.106,'dark')
for x in (-5.69,5.69):
 B('Travertine pier',x,-5.223,3.474,.57,.6,6.97,'stone')
 B('Gold line',x,-5.532,3.45,.041,.029,6.49,'light')
group('B0 Upper floor')
frame(9.68,-1.22,3.4,7.56,15.56)
frame(0,4.55,3.4,11.8,2.9)
# Align the west enclosure with the ground-floor exterior walls.
# Keep only an eave beyond it and an open terrace over the south edge.
frame(-9.58,-1.33,3.4,7.36,15.30)
guard(9.62,-8.85,3.8,7.31)
for x in (6.05,13.23):guard(x,-7.445,3.8,2.74,True)
# West, south and short atrium return. End the east guard at the wall.
guard(-12.93,-5.037,3.8,7.294,True)
guard(-9.555,-8.72,3.8,6.822)
guard(-6.18,-6.762,3.8,3.844,True)
B('Guard return',-6.14,-4.8,4.415,.08,.08,1.23,'dark')
guard(-.95,3.143,3.8,9.97)
group('B1 Upper walls')
line(-6,13,5.9,[(-4.83,4.84,1.37),(7.13,11.78,2.58)])
line(-4.84,5.8,-6,[(-4.32,1.74,1.2),(3.5,5.21,-2)],True)
line(-5.8,5.8,6,[(-4.47,-.67,1.46),(4.44,5.74,-1)],True)
line(-5.8,5.8,12.9,[(-5.44,-3.98,1.2),(.96,4.27,2.81)],True)
line(6,13,-5.9,[(6.71,12.17,1)])
line(6.1,12.8,.26,[(6.17,7.34,0),(10.838,12.06,-1)])
line(.36,5.8,7.485,[(1.11,2.42,0)],True)
line(.36,5.8,9.6,V=True)
shift(dz=3.8)
group('C Roof')
frame(.06,.03,7.2,13.14,13.48,.53)
frame(10,-.62,7.2,7.6,13.98,.4)
B('Header',0,-4.91,7.07,11.81,.207,.26,'nut')
for i in range(29):B('Ceiling batten',-5.59+.4*i,.38,7.116,.084,10.49,.141,'teak')
for i in range(3):
 for j in range(4):
  B('Solar module',7.93+i*1.64,4.55-j*2.45,7.66,1.59,2.41,.12,'roof')
  for k in range(6):B('Cell',7.93+i*1.64,3.57-j*2.45+k*.39,7.727,1.53,.38,.014,'screen',.002)
spots(-5.24,-6.23,7.196,9,1.3);spots(6.96,-7.12,7.196,6,1.19)
group('A2 Stairs')
rise=3.8/22;tread=.3
for i in range(22):
 y=-3.35+i*tread;z=(i+1)*rise
 B('Oak tread',4.96,y,z-.055,1.798,.299,.11,'teak',.018)
 B('Step light',4.96,y-.151,z-.075,1.44,.012,.013,'light',.002)
for x in (4.36,5.56):
 B('Stair stringer',x,-.15,1.76,.141,7.58,.22,'roof').rotation_euler.x=atan(rise/tread)
for x in (4.11,5.81):
 for i in range(0,22,2):
  y=-3.35+tread*i
  C(x,y,rise*(i+1)+.52,.018,1.085,'gold','Baluster')
 rod((x,-3.36,1.21),(x,3.12,4.943),.035,'nut')
 # Each laminated panel follows the stair pitch. Close the open riser-side gaps.
 for j in range(11):
  low=-3.49+.6*j
  ys=(low,low+.596)
  zs=lambda y:(y+3.5)*rise/tread
  corners=[(y,zs(y)+dz) for y,dz in [(ys[0],-.01),(ys[1],-.01),(ys[1],1.075),(ys[0],1.075)]]
  mesh('Stair glass',(x+(-.027 if x<5 else .027),0,0),[(q,y,z) for q in (-.009,.009) for y,z in corners],
       [(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],'glass')
# Guard at the bedroom's low east window.
guard(12.764,-4.71,3.8,1.52,True)
B('West column',-6,-5.16,3.499,.26,.22,6.986,'nut')
B('Stone core',-5.82,2.05,3.568,.43,.46,7.164,'stone')


group('A3 Lounge')
B('Woven rug',-.94,-1.1,.016,3.94,4,.032,'linen',.016)
for i in (-1,1):
 for j in range(3):B('Rug edge',-.94+i*(1.74+j*.064),-1.1,.033,.022,3.86,.004,'rust',0)
B('Sofa base',-2.38,-1.14,.2,1.05,3.55,.34,'cream',.1)
B('Back',-2.83,-1.14,.566,.24,3.56,.72,'cream',.109)
for j in (-1,0,1):
 y=-1.14+j*1.06
 B('Upholstery',-2.24,y,.456,.86,1.048,.237,'cream',.088)
 B('Cushion',-2.58,y,.78,.275,1.01,.566,'linen',.13).rotation_euler.y=-.16
 if j:
  B('Arm',-2.31,-1.14+j*1.69,.493,.94,.2,.49,'cream',.08)
  B('Throw',-2.32,y,.794,.21,.53,.48,'rust' if j<0 else 'blue',.09,j*.27).rotation_euler.y=-.23
for x,y,r,h,c in [(-.75,-.86,.62,.39,'nut'),(-.31,-1.81,.395,.49,'lime')]:
 C(x,y,h/2,r*.55,h-.06,'teak','Fluted base');C(x,y,h,r,.069,c,'Coffee table')
vase(-.72,-.94,.425)

shift(1.24,.52)
group('A4 Kitchen')
def kitchen_cabinets():
 # Continuous C-shaped stone surface. The two long slabs own the corners.
 west,inside=-5.892,-5.13
 for x0,x1,y0,y1 in [(west,-.21,5.03,5.792),(west,inside,3.106,5.03),(west,-2.04,2.344,3.106)]:
  B('Counter',(x0+x1)/2,(y0+y1)/2,.943,x1-x0,y1-y0,.086,'cream',.005)

 # The first unit of each long run extends into a blind corner. Offset the
 # usable face by 100 mm from the perpendicular drawers to clear their pulls.
 for sign,back,ends,finish in [
    (-1,5.79,[-4.19,-3.41,-2.63,-1.85,-1.07,-.29],'teak'),
    (1,2.346,[-4.32,-3.566,-2.812,-2.058],'blue')]:
  left=west+.002
  length=ends[-1]-left
  B('Toe kick',left+length/2,back+sign*.331,.045,length,.662,.09,'ink',0)
  for i,right in enumerate(ends):
   B('Cabinet',(left+right)/2,back+sign*.362,.495,right-left-.004,.724,.81,'nut',.003)
   start=left if i else inside+.1
   x=(start+right)/2
   # Full-height front at each corner, shallow and deep drawers elsewhere.
   rows=[(.494,.786)] if not i else [(.338,.474),(.736,.302)]
   for z,h in rows:
    B('Door',x,back+sign*.74,z,right-start-.008,.032,h,finish,.005)
    B('Handle',x,back+sign*.774,z+h/2-.074,.292,.036,.022,'brass',.004)
   if not i:B('Corner filler',inside+.05,back+sign*.74,.494,.1,.032,.786,finish,.003)
   left=right

 # Three east-facing base units. Keep a recessed kick line at the turn.
 B('Toe kick',-5.56,4.068,.045,.66,1.924,.09,'ink',0)
 for i in range(3):
  y=3.428+.64*i
  B('Cabinet',-5.528,y,.495,.724,.636,.81,'nut',.003)
  for z,h in [(.338,.474),(.736,.302)]:
   B('Door',-5.15,y,z,.032,.632,h,'teak',.005)
   B('Handle',-5.116,y,z+h/2-.074,.036,.256,.022,'brass',.004)

 # Wall cupboards stay on the solid west wall, clear of the north window.
 # A recessed oak niche and task light break up the long bank of doors.
 for y in (3.048,5.088):
  B('Cabinet',-5.729,y,2.154,.342,1.22,1.06,'oak',.006)
  for side in (-1,1):
   B('Door',-5.545,y+side*.305,2.154,.026,.602,1.046,'cream',.004)
   B('Handle',-5.516,y+side*.05,1.816,.032,.017,.22,'brass',.004)
 B('Niche back',-5.886,4.068,2.154,.028,.82,1.06,'nut',0)
 for z in (1.64,2.13,2.668):
  B('Shelf',-5.715,4.068,z,.314,.82,.032,'oak',.004)
 B('Task light',-5.61,4.068,1.618,.028,3.18,.012,'light',.003)
 for i in range(3):
  y=3.831+.237*i
  C(-5.712,y,1.747,.084,.182,'blue' if i==1 else 'cream','Spice jar')
  C(-5.712,y,1.85,.086,.024,'teak','Jar lid')

 # Existing north sink and hob retain their plumbing, vent and control axes.
 B('Wet sink',-3.19,5.435,.99,.962,.456,.014,'stainless',.005)
 B('Bowl',-3.19,5.435,1,.91,.413,.011,'ink',.005)
 rod((-3.19,5.71,.985),(-3.19,5.71,1.38),.022,'gold')
 rod((-3.19,5.71,1.38),(-3.19,5.449,1.38),.022,'gold')
 B('Hob',-.82,5.392,.995,.99,.564,.018,'screen')
 for x in (-1.064,-.576):
  C(x,5.398,1.016,.166,.024,'ink','Burner')
  C(x,5.398,1.032,.115,.011,'stainless','Burner cap')
  C(x,5.398,1.043,.099,.011,'roof','Burner ring')
  C(x,5.16,1.023,.035,.038,'stainless','Cook knob')
 vase(-2.585,2.651,.986)
kitchen_cabinets()

def ring(x,y,z,r,t,c,tilt=0):
 vs=[];fs=[]
 for i in range(80):
  a=i*pi/40
  for j in range(8):
   u=j*pi/4;k=r+t*cos(u)
   vs.append((k*cos(a),k*sin(a),t*sin(u)))
   l=8*i+j;m=8*i+(j+1)%8;fs.append((l,(l+8)%640,(m+8)%640,m))
 # correct winding
 o=mesh('Halo',(x,y,z),vs,fs,c);o.rotation_euler.x=tilt
def sofa(x,y,a=0,length=2.73):
 for h,z,w,d,c,offset in [(.34,.17,2.73,.91,'nut',0),(.22,.445,2.72,.91,'linen',0),(.77,.68,2.76,.217,'cream',.392)]:
  B('Daybed',x-sin(a)*offset,y+cos(a)*offset,z,w+length-2.73,d,h,c,.094,a)
 for u in (-(length/2-.295),length/2-.295):B('Throw',x+cos(a)*u-sin(a)*.15,y+sin(a)*u+cos(a)*.15,.747,.49,.24,.471,'jade',.114,a)
def table(x,y,h=.432,r=.54):
 C(x,y,h/2,r*.59,h,'nut');C(x,y,h+.032,r,.064,'lime')
group('A5 Dining')
B('Table',-3.813,-.86,.796,1.22,3.768,.112,'onyx',.052)
for y in (-2.06,.34):C(-3.813,y,.37,.31,.74,'teak')
for i in range(4):
 y=-2.238+.917*i
 for k in (-1,1):
  x=-3.813+k*.876
  legs(x,y,.391,.397,.439);B('Saddle',x,y,.49,.539,.557,.119,'linen',.055)
  B('Backrest',x+k*.237,y,.68,.118,.548,.48,'teak',.053)
  C(-3.813+k*.354,y,.864,.176,.024,'white')
  C(-3.813+k*.354,y,.88,.117,.011,'stone')
for y in (-1.45,-.29):vase(-3.81,y,.852)
group('A6 Hearth')
B('Travertine monolith',3.326,-.491,3.6,.466,3.45,7.2,'stone',.039)
for j in range(9):
 B('Vein cut slab',3.058,-.491,j*.79+.401,.081,3.43,.784,'lime',.006)
B('Slate',2.976,-.491,1.904,.084,2.77,1.56,'screen')
# Narrow bronze shadow joints in the stone chimney.
for j in range(1,9):
 B('Mantel trim',3.02,-.491,j*.79+.006,.012,3.42,.005,'brass',.001)
B('Hearth',2.812,-.491,.226,.77,3.62,.452,'onyx',.058)
B('Firebox',3.002,-.491,.681,.064,2.82,.419,'dark')
B('Linear fire',2.962,-.491,.537,.027,2.61,.038,'light')
plant(3.05,-2.74,0,1.48)
group('D Pendant')
for j,(r,h,angle) in enumerate([(1.53,4.86,.23),(1.23,4.15,-.24),(.86,3.477,.22)]):
 ring(0,-.62,h,r,.049,'gold',angle);ring(0,-.62,h-.059,r,.026,'light',angle)
 for i in range(3):
  a=i*tau/3+j*.44;x=r*cos(a);y=-.62+r*sin(a)*cos(angle);z=h+r*sin(a)*sin(angle)
  C(x,y,(7.2+z)/2,.007,7.2-z,'gold','Cord')
for i in range(5):lamp(-3.81,-2.293+i*.726,2.49+.29*sin(i*1.76),7.2)
# Child study and bedroom share the existing bath via the public vestibule.
child_script=root/'children.py'
garden_rng=random.getstate()
exec(compile(child_script.read_text('utf8'),str(child_script),'exec'),globals())
random.setstate(garden_rng)
# Keep the original planting layout deterministic downstream.
for i in range(75):random.choice(range(3))
for i in range(15):R(0,1);R(0,1);random.choice(range(3))

group('A8 Guest')
bed(0,1.94,'rust')
for ob in g.objects:
 ob.location.x*=-1;ob.location.y*=-1;ob.rotation_euler.z+=pi
shift(-5.081,1.368)
# Low upholstered footboard screens the mattress from seated diners.
B('Footboard',-10.151,1.368,.494,.09,2.152,.988,'teak',.038)
B('Footboard pad',-10.097,1.368,.57,.018,2.04,.714,'linen',.009)
B('Footboard wing',-10.586,.247,.494,.96,.09,.988,'teak',.035)
B('Footboard wing pad',-10.586,.193,.57,.86,.018,.714,'linen',.009)
group('A9 Study')
# High cabinets against the bathroom wall; leave the west window clear.
closet(0,0,2)
for ob in g.objects:
 ob.location.x=-9.363-ob.location.x
 ob.location.y=4.48-ob.location.y
 ob.rotation_euler.z+=pi
B('Desk',-10.568,5.282,.806,2.34,.785,.104,'teak');legs(-10.568,5.282,2.1,.632,.754);chair(-10.47,4.437,-1)
vase(-9.628,5.26,.858)
group('AA Shower')
def shower(x,y):
 B('Shower tray',x,y,.071,1.54,1.718,.09,'white')
 B('Glass',x+.721,y+.253,1.34,.022,1.21,2.46,'glass')
 C(x,y+.797,1.319,.024,2.433,'gold');rod((x,y+.797,2.51),(x,y+.23,2.51),.024,'gold')
 C(x,y+.23,2.48,.194,.058,'gold')
bath(-7.52,3.933,2.67,3.712);shower(-8.066,4.922);toilet(-6.755,5.346);vanity(-8.025,3.116,1.37,1)
B('Mirror support',-8.025,3.48,1.42,1.44,.13,2.81,'stone')
for ob in g.objects:
 if ob.name!='Tile':ob.location.z-=.014
group('AB Cinema')
B('Cinema panel',10.469,.094,1.687,4.318,.18,3.374,'nut')
# Slim wall speakers leave the adjoining gym door clear.
B('Screen',10.469,-.018,1.73,3.454,.078,1.946,'screen')
B('Console',10.469,-.196,.255,3.48,.390,.51,'onyx')
for x in (8.529,12.409):
 B('Speaker',x,-.059,1.395,.285,.126,1.181,'dark',.026)
 for h in (1.033,1.405,1.74):
  for r,y,c in ((.106,-.132,'roof'),(.086,-.151,'ink'),(.031,-.17,'stainless')):
   C(x,y,h,r,.02,c,'Speaker cone').rotation_euler.x=pi/2
for x in (8.26,10.68):sofa(x,-2.863,pi,1.806)
table(9.47,-2.855,.442,.249)

B('Pool table',9.42,-5.625,.73,2.23,1.15,.243,'nut',.067)
legs(9.42,-5.625,1.93,.9,.609)
B('Baize',9.42,-5.625,.854,2.07,.99,.022,'jade')
for i in range(5):
 for j in range(i+1):ball(9.79+i*.065,-5.625+(j-i/2)*.072,.901,.036,.036,.036,random.choice(['rust','white','sun','dark']))
ball(8.72,-5.625,.901,.036,.036,.036,'white')
# Walnut rails, felt cushions, brass sights and six pocket liners.
for side in (-1,1):
 for flank in (-1,1):
  x=9.42+flank*.518
  B('Billiard rail',x,-5.625+.536*side,.868,.913,.078,.072,'nut',.008)
  B('Billiard cushion',x,-5.625+.485*side,.877,.889,.026,.04,'jade',.006)
  for j in (-1,0,1):C(x+j*.238,-5.625+.536*side,.905,.007,.002,'lime','Sight')
 B('Billiard rail',9.42+1.075*side,-5.625,.868,.08,.85,.072,'nut',.008)
 B('Billiard cushion',9.42+1.024*side,-5.625,.877,.026,.826,.04,'jade',.006)
 for i in (-1,0,1):
  x,y=9.42+1.033*i,-5.625+side*.494
  C(x,y,.86,.068,.034,'dark','Pocket')
  C(x,y,.878,.052,.004,'screen','Pocket liner')
# Suspended lighting over the table, clear of the cueing area.
for sign in (-1,1):
 C(9.42+sign*.73,-5.625,2.87,.009,1.06,'dark','Suspension')
B('Billiard pendant',9.42,-5.625,2.32,1.93,.154,.068,'dark')
B('Billiard diffuser',9.42,-5.625,2.282,1.89,.128,.012,'light',.003)
group('AC Wellness')
for x in (8.534,10.06):
 B('Running belt',x,3.85,.129,.973,2.09,.258,'roof',.054)
 B('Tread',x,3.85,.26,.79,1.96,.029,'dark')
 for k in (-1,1):rod((x+k*.411,4.46,.254),(x+k*.411,4.627,1.435),.044,'dark')
 B('Monitor',x,4.629,1.436,1,.313,.141,'screen').rotation_euler.x=.28
for i in range(2):B('Yoga mat',11.464+i*.914,2.985,.024,.716,2.154,.048,'blue' if i else 'linen')
plant(12.11,5.03,0,1.667)
# Slatted backing, open cubbies and a hanging rail in the utility zone.
for i in range(12):
 B('Utility slat',12.747,.536+i*.094,1.73,.041,.049,1.832,'oak',.004)
for h in (1.57,2.17,2.62):
 B('Utility ledge',12.48,1.06,h,.494,1.236,.039,'nut')
for y in (.56,1.08):
 B('Linen basket',12.434,y+.11,1.729,.356,.391,.28,'sand',.04)
 B('Basket tab',12.252,y+.11,1.744,.01,.121,.046,'teak')
B('Utility light',12.27,1.046,1.545,.019,1.086,.012,'light')
group('B2 Suite')
bed(-2.73,2.279,'jade');shift(5.017,0,3.8)
group('B3 Dressing')
B('Upholstered bench',9.64,-2.73,.311,.486,1.53,.569,'linen',.144)
sofa(7.516,-2.99,-pi/2);table(7.61,-4.814,.379,.29)
plant(6.856,-4.977,0,1.534)
# A separate wardrobe accessed from the private hall, clear aisle 1.27 m.
for i in range(7):
 y=.719+i*.619
 B('Closet',9.188,y,1.49,.6,.612,2.98,'nut')
 B('Panel',8.872,y,1.49,.034,.602,2.916,'teak' if i%3 else 'grain')
 B('Grip',8.833,y+.202,1.342,.051,.022,.884,'gold')
B('Plinth light',8.861,2.573,.058,.063,4.29,.016,'light')
B('Vanity desk',8.524,5.441,.809,1.81,.647,.105,'teak')
legs(8.524,5.441,1.615,.502,.757)
C(8.484,5.145,.24,.259,.48,'linen','Ottoman')
B('Full mirror',7.626,3.525,1.565,.084,1.556,2.774,'gold')
B('Silver',7.675,3.525,1.565,.015,1.501,2.713,'Mirror silver')
B('Runner',6.734,2.423,.012,.852,3.907,.024,'linen')
for y in (.859,2.996,4.976):
 C(6.764,y,3.385,.068,.035,'light','Hall lamp')
C(8.272,3.58,3.385,.074,.035,'light','Closet lamp')
shift(dz=3.8)
group('B4 Spa')
bath(11.25,3.08,3.084,5.424)
def rotate_fixture(fn,x,y,a):
 old=set(g.objects)
 fn()
 for o in set(g.objects)-old:
  X,Y,Z=o.location
  o.location=(x+X*cos(a)-Y*sin(a),y+X*sin(a)+Y*cos(a),Z)
  o.rotation_euler.z+=a
rotate_fixture(lambda:vanity(0,0,1.98,2),9.9995,1.452,pi/2)
# WC against side wall, concealed from the entry by a privacy return.
rotate_fixture(lambda:toilet(0,0),12.421,2.314,-pi/2)
B('Privacy return',12.254,1.574,1.079,1.092,.115,2.116,'stone')
B('Partition cap',12.254,1.574,2.142,1.095,.117,.023,'gold')
B('Privacy glass',12.258,3.081,1.059,1.083,.034,2.074,'glass')
B('Trim',11.722,3.081,1.054,.031,.047,2.078,'gold')
B('Shower tray',10.441,4.945,.051,1.455,1.675,.05,'white')
B('Glass',11.161,4.944,1.291,.023,1.682,2.432,'glass')
B('Glass',9.981,4.118,1.287,.552,.021,2.421,'glass')
B('Trim',11.161,4.113,1.293,.036,.038,2.454,'gold')
C(10.354,5.707,1.299,.021,2.452,'gold')
rod((10.354,5.707,2.511),(10.354,5.153,2.511),.023,'gold')
C(10.354,5.153,2.471,.209,.051,'gold')
# Keep the north edge, shift the spout over the shorter tub.
lathe('Bath',12.043,4.806,.026,[(.372,.63,0),(.553,.85,.535),(.548,.846,.601),(.48,.78,.615),(.319,.596,.127)],'white',64)
C(12.691,4.515,.462,.033,.872,'gold')
rod((12.691,4.515,.891),(12.21,4.515,.891),.026,'gold')
B('Bath mat',10.838,1.62,.043,.745,1.67,.034,'linen')
B('Drain',10.499,5.514,.078,.87,.063,.007,'stainless')
B('Niche',9.799,3.184,1.037,.198,1.036,.069,'teak')
for j in range(3):
 C(9.81,2.915+.217*j,1.176,.062,.219,'jade' if j!=1 else 'white')
 C(9.81,2.915+.217*j,1.308,.023,.053,'gold')
shift(dz=3.8)
for ob in g.objects:
 if not ob.name.startswith('Tile'):ob.location.z-=.014
group('E Landscape')
# Grade with an actual excavation around the pool.
for x,y,w,d in [(0,4.57,43,30.86),(0,-19.144,43,3.712),(-14.956,-14.074,13.088,6.428),(14.956,-14.074,13.088,6.428)]:
 B('Estate',x,y,-1.169, w,d,1.041,'fern',.003)
B('Setting',0,0,-2.04,380,380,.704,'fern')
for i in (-1,1):
 B('Garden wall',i*18,-4,.317,.269,32,1.952,'stone')
 B('Hedge',i*17.411,-4,.316,.855,31.843,1.931,'leaf',.226)
 for j in range(13):
  x=i*16.38;y=-18.42+j*2.392;h=R(3,6.64)
  C(x,y,.441,.156,2.223,'nut')
  ball(x,y,h*.48,.772,.87,h*.545,'pine' if j%2 else 'fern','Cypress',2)
for i in range(23):
 x=-19.63+i*1.81;x=x+(11.67 if x>1 else -11.67) if -7.9<x<9.87 else x;y=R(8.82,11.31);h=R(4,8.1)
 C(x,y,1.806,.212,5.06,'nut')
 for j in range(7):
  a=j*2.39
  ball(x+1.21*cos(a),y+1.21*sin(a),h*.698+R(-1.05,.95),1.882,1.94,1.849,random.choice(['pine','fern','leaf']),'Crown',2)
for j in range(0):
 B('Approach',2.85,6.39+j*.813,-.333-j*.052,3.66,.785,.636-j*.104,'lime')
def planter(x,y,z,w,d):
 B('Garden bed',x,y,z+.292,w,d,.584,'stone',.057)
 B('Soil',x,y,z+.59,w-.13,d-.13,.047,'earth')
 for i in range(round(w*d*4)):
  k=R(.198,.434)
  ball(x+R(-.459,.459)*w,y+R(-.411,.411)*d,z+.627+sin(i*1.437)*.071,k,k*.959,k*1.38,random.choice(['fern','sage','pine','leaf']),'Shrub',2)
group('B5 Sky lounge')
# Low planting beds return around the south-west corner of the terrace.
# Its own random stream leaves the original courtyard planting unchanged.
def roof_garden():
 rng=random.Random(175)
 for x0,x1,y0,y1 in [(-12.06,-11.44,-7.23,-1.84),(-12.06,-7.16,-7.85,-7.23)]:
  x,y=(x0+x1)/2,(y0+y1)/2
  B('Garden bed',x,y,3.932,x1-x0,y1-y0,.264,'stone',.017)
  B('Soil',x,y,4.067,x1-x0-.086,y1-y0-.086,.018,'earth',.005)
  for i in range(17):
   f=(i+.5)/17
   a,b=(x+rng.uniform(-.06,.06),y0+f*(y1-y0)) if x1-x0<1 else (x0+f*(x1-x0),y+rng.uniform(-.06,.06))
   ball(a,b,4.16,.218,.21,rng.uniform(.21,.36),rng.choice(['fern','leaf','sage','pine']),'Garden foliage',2)
roof_garden()
for _ in range(100):
 R(.198,.434);R(-.459,.459);R(-.411,.411);random.choice(['fern','sage','pine','leaf'])
group('B6 Garden plants')
plant(-10.811,-2.403,0,2.06)
for x in (7.466,11.612):plant(x,-8.079,0,1.43)
shift(dz=3.8)
group('F Pool')
def deck(x,y,w,d):
 B('Deck base',x,y,-.369,w,d,.598,'nut')
 n=ceil(d/.188)
 for j in range(n):B('Ipe',x,y-d/2+(j+.5)*d/n,-.045,w,d/n-.006,.05,random.choice(['teak','grain','nut','teak']),.004)
deck(0,-6.5,12,3);deck(0,-9.43,26,2.86)
for i in (-1,1):deck(10.706*i,-14.074,4.588,6.428)
# Water surface -0.1465 m; a 1.20 m model depth with tiered entry.
pool_bottom=-1.3465
B('Pool floor',0,-14.074,pool_bottom-.17,16.824,6.428,.34,'blue')
for sign in (-1,1):
 B('Pool shell',8.322*sign,-14.074,-.84825,.18,6.428,.9965,'blue')
 B('Pool shell',0,-14.074+3.123*sign,-.84825,16.464,.182,.9965,'blue')
for sign in (-1,1):
 y=-14.074+sign*1.72
 for x,z in [(-8.325,-.01),(-6.14,-1.14)]:
  rod((x,y,z),(x,y,.80 if x<-8 else -.246),.028,'stainless')
 rod((-8.325,y,.80),(-6.14,y,-.246),.028,'stainless')
B('Water',0,-14.074,-.235,16.46,6.075,.177,'sea')
for i in (-1,1):
 B('Rim',8.323*i,-14.074,-.185,.178,6.428,.351,'cream')
 B('Rim',0,-14.074+i*3.122,-.185,16.469,.184,.351,'cream')
 B('Line',0,-14.074+i*3.017,-.132,16.43,.032,.022,'light')
for i in range(6):
 top=-.201-.191*i
 B('Immersed step',-8.03+i*.4,-14.074,(pool_bottom+top)/2,.4,5.999,top-pool_bottom,'mist',.006)
for j in range(2):
 x=9.664+1.721*j
 B('Teak lounger',x,-12.796,.143,1.116,2.46,.326,'nut',.078)
 B('Cotton',x,-13.164,.416,1.084,1.698,.234,'cream',.082)
 B('Incline',x,-11.919,.596,1.078,.974,.219,'cream',.081).rotation_euler.x=.541
 B('Pillow',x,-11.852,.816,.852,.337,.184,'blue',.084)
C(10.512,-14.329,1.453,.039,2.964,'gold')
lathe('Parasol',10.512,-14.329,2.5,[(1.663,1.663,0),(1.67,1.67,.086),(.068,.068,.55)],'cream',12)
for i in range(8):
 a=i*pi/4
 if i==2:continue
 B('Conversation pit',-10.697+1.51*cos(a),-13.943+1.51*sin(a),.15,1.214,.831,.34,'teak',.057,a-pi/2)
 B('Seat',-10.697+1.51*cos(a),-13.943+1.51*sin(a),.428,1.18,.78,.216,'linen',.09,a-pi/2)
 B('Bolster',-10.697+1.86*cos(a),-13.943+1.86*sin(a),.604,1.416,.173,.668,'cream',.072,a-pi/2)
C(-10.697,-13.943,.219,.838,.478,'onyx');C(-10.697,-13.943,.468,.683,.036,'dark')
ring(-10.697,-13.943,.507,.512,.033,'light')
for x in (-10.261,10.261):planter(x,-16.666,-.02,4.293,1.044)
for i in (-1,1):
 planter(14.181*i,-4.036,-.648,2.14,23.714)
 for y in (-14.68,-9.47,-4.642,1.21,5.16):
  C(14.24*i,y,.774,.103,1.732,'dark')
  C(14.24*i,y,1.794,.093,.313,'light')

group('E Horizon')
for j in range(3):
 for i in range(23):
  a=-1.49+i*.142
  r=R(54,71)+j*32
  x,y=r*sin(a),r*cos(a)
  ball(x,y,-9,18+j*5,17,15+j*4+R(0,7),['pine','fern','blue'][j],'Ridge',2)
for i in range(27):
 x=R(-36,36);y=R(15,24);h=R(4,9)
 ball(x,y,1.83,3.965,3.49,h,random.choice(['pine','fern','leaf']),'Crown',2)
group('B7 Reading garden')
# Clear the full route along the east edge. Floor datum 3.80 m.
def reading_garden():
 x,y=-9.51,-4.98
 def box(n,dx,dy,h,w,d,t,c,r=.006,a=0):
  return B('Garden '+n,x+dx,y+dy,3.8+h,w,d,t,c,r,a)
 # Freestanding teak pergola with bronze feet and a folded canvas roof.
 for i in (-1,1):
  for j in (-1,1):
   box('foot',1.57*i,1.92*j,.046,.158,.158,.092,'dark')
   box('post',1.57*i,1.92*j,1.256,.103,.103,2.328,'teak')
   box('cap',1.57*i,1.92*j,2.44,.116,.116,.04,'brass')
  box('beam',1.57*i,0,2.533,.124,4.10,.146,'nut')
  box('beam',0,1.92*i,2.533,3.016,.108,.146,'teak')
 for i in range(9):
  box('batten',0,(i-4)*.48,2.631,3.42,.049,.05,'teak')
 # Curved two-sided fabric, welded to the batten lines. Hem drops 75 mm.
 vs=[];fs=[]
 for j in range(8*8+1):
  h=2.656-.075*sin(pi*j/8)**2
  for u,k in [(-1.55,0),(1.55,0),(1.55,.014),(-1.55,.014)]:
   vs.append((u,-1.92+j*.06,h+k))
  if j:
   for a in range(4):
    l=4*(j-1)+a;r=4*(j-1)+(a+1)%4
    fs.append((l,l+4,r+4,r))
 last=len(vs)-4
 fs.extend([(0,1,2,3),tuple(range(last+3,last-1,-1))])
 mesh('Garden canopy',(x,y,3.8),vs,fs,'linen')
 # A reading table with rounded corners and an open approach from the east.
 box('table',0,0,.698,1.31,.84,.064,'teak',.028)
 for i in (-1,1):
  for j in (-1,1):box('leg',i*.525,j*.312,.333,.068,.068,.666,'nut')
 def armchair(cx,cy,a,colour):
  def part(n,u,v,h,w,d,t,c,r=.008):
   return box(n,cx+u*cos(a)-v*sin(a),cy+u*sin(a)+v*cos(a),h,w,d,t,c,r,a)
  for i in (-1,1):
   for j in (-1,1):part('leg',i*.341,j*.268,.296,.048,.052,.592,'nut')
   part('arm',i*.341,0,.614,.074,.684,.044,'teak',.016)
  part('frame',0,0,.326,.632,.642,.06,'teak')
  part('cushion',0,-.038,.413,.628,.56,.114,'linen',.045)
  part('back',0,.293,.61,.632,.054,.508,'nut',.016)
  part('pillow',0,.191,.661,.614,.15,.382,colour,.065)
 for j in (-1,1):armchair(0,j*.976,0 if j==1 else pi,'jade')
 armchair(-1.196,0,pi/2,'rust')
 for i in (-1,1):
  box('cover',.224+i*.106,.016,.735,.212,.283,.01,'jade')
  box('pages',.224+i*.104,.016,.75,.202,.267,.02,'cream')
  for k in range(5):box('print',.224+i*.104,.102-k*.032,.761,.135 if k<4 else .076,.005,.002,'sand',0)
 for j in (-1,1):
  C(x-.36,y+.236*j,4.539,.091,.018,'cream','Garden saucer')
  C(x-.36,y+.236*j,4.59,.05,.084,'jade','Garden cup',.063)
  C(x-.36,y+.236*j,4.633,.053,.002,'nut','Garden tea')
reading_garden()
group('B8 Suite detail')
for i in range(22):
 B('Walnut fluting',12.763,-3.899+i*.181,5.494,.067,.129,3.386,'nut',.011)
B('Headboard light',12.725,-2.67,5.653,.031,3.42,.032,'light')
for x in (6.73,12.078):
 for i in range(0):C(x+i*.066-.225,-5.676+.035*(-1)**i,5.49,.046,3.38,'linen','Drape')
B('Balcony sofa',9.667,-7.93,3.985,2.741,.764,.37,'teak',.068)
B('Balcony seat',9.667,-7.93,4.313,2.635,.723,.292,'cream',.095)
group('F Pool')
B('Pool apron',0,-17.485,-.354,16.693,.42,.608,'stone')
B('Reflector',0,-17.703,-.149,16.574,.028,.044,'light')
for x in (-4.655,4.655):
 plant(x,-6.481,-.02,1.69)
for x in (-14.91,14.91):
 for y in (-13,-6,1,5.25):
  o=light(x,y,.202,112,1.2);o.rotation_euler.x=pi

b.data.objects['Shrub.036'].rotation_euler.y+=.36
devices={}
def device(key,caption,point,kind):
 global pivot
 group('Systems | '+kind)
 pivot=b.data.objects.new(key,None);g.objects.link(pivot);pivot.location=point;pivot.empty_display_size=.11
 pivot['label']=caption;pivot['category']=kind
 devices[key]=dict(label=caption,category=kind,position=list(point),parts=[])
def link(o):
 o.parent=pivot;o.location-=pivot.location
 o['device_id']=pivot.name
 devices[pivot.name]['parts'].append(o.name)
 return o
def bundle():
 for o in list(g.objects):
  if o.type=='MESH' and not o.parent:link(o)
def disc(x,y,z,r,h,c,n='Button'):
 o=C(x,y,z,r,h,c,n);o.rotation_euler.x=pi/2;return o
def led(x,y,z,w=.043):return B('Pilot',x,y,z,w,.009,.013,'led',.003)
def strip(a,b,r=.023,c='gold'):return rod(a,b,r,c)
def path(nodes,r,c):
 for v,w in zip(nodes,nodes[1:]):strip(v,w,r,c)
def vent(x,y,z,w,count):
 for j in range(count):B('Vent',x,y,z+.026*j,w,.014,.011,'ink',.003)
def panel(x,y,z):
 B('Glass keypad',x,y,z,.317,.055,.217,'dark',.026)
 B('Touch display',x,y-.03,z,.282,.011,.181,'screen',.005)
 for i in range(4):
  for j in range(2):
   B('Tile icon',x-.094+i*.062,y-.039,z-.048+j*.064,.043,.007,.04,'led' if (i+j)%3==0 else 'stainless',.003)
 led(x-.064,y-.04,z+.062,.108)
def window_frame(x,y,z,w,h):
 for k in (-1,1):
  B('Stile',x+k*(w-.038)/2,y,z,.038,.053,h,'dark',.004)
  B('Sill',x,y,z+k*(h-.038)/2,w-.076,.054,.038,'dark',.003)
device('CHILD.VENT','儿童房西侧透气窗',(-12.93,wy,3.151),'Home')
link(awning)
for side in (-1,1):
 B('Vent stile',-12.9,wy+side*.824,2.325,.056,.039,1.652,'dark')
 B('Vent rail',-12.9,wy,2.325+side*.807,.056,1.609,.038,'dark')
B('Vent pull',-12.855,wy,1.518,.034,.21,.024,'brass')
bundle()
for ob in list(b.data.objects):
 if ob.type!='MESH':continue
 x,y,z=ob.location
 if ob.name.startswith('Pane') and abs(x)<1:
  sign=1 if x>0 else -1
  device('COMFORT.PATIO.'+('E' if sign>0 else 'W'),'客厅推拉门',(x,y,0),'Comfort')
  x-=.026*sign;ob.location.x=x
  ob.location.y+=.112;link(ob);window_frame(x,y+.112,z,1.394,3.402)
  # Overlap the fixed jamb in projection without touching the second track.
  B('Stile',x+.734*sign,y+.112,z,.075,.053,3.402,'dark',.003)
  B('Door pull',x-.665*sign,y+.176,1.16,.027,.104,.6,'gold')
  bundle()
 if ob.name.startswith('Glazing') and -4.7<x<-1.36 and abs(y-5.9)<.01 and z<3.3:
  w=ob.dimensions.x;h=ob.dimensions.z
  device('COMFORT.WINDOW.'+('L' if x<-3 else 'R'),'厨房外开窗',(x,5.935,z+h/2),'Comfort')
  for v in ob.data.vertices:
   v.co.x*=(w-.074)/w;v.co.z*=(h-.074)/h
  link(ob);window_frame(x,y,z,w,h)
  B('Window latch',x,y-.039,1.223,.146,.08,.024,'gold')
  bundle()
# The central patio mullion travels with the left door.
o=next(ob for ob in b.data.objects if ob.name.startswith('Mullion') and abs(ob.location.x)<.01)
o.location.z=5.203;o.dimensions.z=3.474
for v in o.data.vertices:v.co.z*=o.scale.z
o.scale.z=1
device('COMFORT.PATIO.TRACK','推拉门导轨',(0,-4.79,0),'Comfort')
B('Recessed track',0,-4.774,-.004,5.817,.126,.008,'dark',.003)
B('Head track',0,-4.813,3.455,5.819,.152,.08,'dark')
bundle()
for side in (-1,1):
 x=9.44+side*2.84
 device('SMART.CURTAIN.'+('R' if side>0 else 'L'),'主卧电动帘',(x,-5.62,7.157),'Smart')
 for i in range(16):
  u=x-side*.066*i
  C(u,-5.638+(-1)**i*.044,5.494,.049,3.286,'linen','Linen fold')
  C(u,-5.638+(-1)**i*.044,7.147,.012,.036,'dark','Hook')
 bundle()
device('SMART.CURTAIN.MOTOR','窗帘驱动器',(9.44,-5.63,7.172),'Smart')
B('Curtain rail',9.44,-5.63,7.168,5.92,.183,.064,'dark');bundle()
for i,(x,y,z) in enumerate([(-2.787,4.131,3.4),(2.75,4.482,3.4),(8.837,-3.76,3.4),(8.265,-1.527,7.2),(-10.1,.57,3.4),(2.52,4.555,7.2)]):
 device(f'SAFE.SMOKE.{i+1}','光电感烟器',(x,y,z),'Safety')
 C(x,y,z-.025,.111,.052,'white','Smoke detector');C(x,y,z-.057,.095,.024,'dark');C(x,y,z-.083,.091,.032,'white')
 C(x+.043,y,z-.1,.009,.008,'signal')
 bundle()
for i,(x,y,z) in enumerate([(2.02,4.816,3.4),(9.86,-1.725,3.4),(-7.268,1.21,3.4),(6.782,3.685,7.2),(4.733,3.712,7.2)]):
 device(f'SMART.PIR.{i+1}','人体存在传感器',(x,y,z),'Smart')
 C(x,y,z-.025,.087,.05,'porcelain');ball(x,y,z-.049,.062,.062,.059,'mist','Lens')
 bundle()
for i,(x,y,z,l) in enumerate([(-1.463,3.284,3.4,1.828),(10.268,-5.258,3.4,2.62),(10.514,-.51,7.2,2.202),(-10.72,3.04,3.4,2.23),(1.14,4.995,7.2,2.72)]):
 device(f'COMFORT.HVAC.{i+1}','中央空调及新风风口',(x,y,z),'Comfort')
 B('Diffuser',x,y,z-.029,l,.289,.06,'porcelain',.015)
 for k in range(4):B('Air slot',x,y-.087+k*.058,z-.063,l-.079,.027,.011,'ink',.004)
 bundle()
for i,(x,y,z) in enumerate([(1.66,5.772,1.414),(6.618,.1625,1.322),(9.126,.135,5.21),(-8.11,1.846,1.339)]):
 device('SMART.PANEL.'+str(i+1),'场景控制屏',(x,y,z),'Smart');panel(x,y,z);bundle()
device('SMART.LOCK','入户智能锁',(2.703,5.835,1.28),'Smart')
B('Lock body',2.703,5.815,1.286,.112,.081,.474,'dark',.031)
for j in range(4):
 for k in range(3):disc(2.676+k*.027,5.77,1.329+j*.034,.007,.012,'led')
B('Lever',2.641,5.735,1.177,.219,.081,.042,'gold',.019);bundle()
device('SAFE.EXIT','疏散标志及应急双灯',(2.85,5.8,2.973),'Safety')
B('Exit casing',2.85,5.75,2.977,.86,.114,.318,'dark')
B('Exit plate',2.85,5.689,2.977,.816,.021,.28,'jade')
B('Arrow',2.996,5.676,2.98,.025,.012,.192,'light')
for k in (-1,1):
 strip((2.996,5.676,2.889),(2.996+k*.065,5.676,2.962),.014,'light')
 disc(2.85+k*.532,5.689,2.993,.111,.234,'porcelain')
 disc(2.85+k*.532,5.567,2.993,.094,.014,'light')
B('Exit icon',2.637,5.675,2.976,.13,.009,.208,'light')
B('Exit door',2.653,5.668,2.968,.093,.009,.186,'jade');bundle()
for i,(x,y,z) in enumerate([(1.683,5.476,0),(5.353,5.527,3.8),(12.552,-.835,0)]):
 device('SAFE.EXT.'+str(i+1),'灭火器',(x,y,z),'Safety')
 C(x,y,z+.04,.164,.08,'dark')
 lathe('Cylinder',x,y,z,[(.097,.097,.08),(.109,.109,.129),(.109,.109,.575),(.093,.093,.623),(.039,.039,.668)],'signal')
 C(x,y,z+.426,.111,.193,'white');C(x,y,z+.686,.041,.054,'gold')
 B('Lever',x+.057,y,z+.73,.191,.043,.039,'dark')
 disc(x,y-.054,z+.676,.034,.051,'white')
 path([(x-.013,y,z+.691),(x-.122,y,z+.661),(x-.15,y,z+.505),(x-.126,y,z+.245)],.014,'dark')
 bundle()
device('SAFE.GAS','厨房燃气阀',(-.956,5.73,1.287),'Safety')
path([(-.89,5.79,.988),(-.89,5.79,1.305),(-1.236,5.79,1.305)],.022,'gold')
disc(-.959,5.748,1.304,.044,.091,'gold');B('Shutoff',-.959,5.688,1.304,.14,.036,.039,'signal');bundle()
device('SAFE.HANDRAIL','楼梯与二楼连廊扶手',(4.11,3.12,4.943),'Safety')
path([(4.11,3.12,4.943),(4.006,3.145,5.048),(-5.81,3.145,5.048)],.03,'nut')
for o in list(b.data.collections['A2 Stairs'].objects):
 if o.name.startswith(('Stem','Baluster','Stair glass')):link(o)
bundle()

for i,(x,y,z) in enumerate([(-8.766,4.969,.012),(9.769,4.951,3.812)]):
 device(f'SAFE.BATH.{i+1}','浴室扶手及折叠凳',(x,y,z),'Safety')
 X=x+.075
 for Y in (y-.533,y+.46):
  strip((x-.09,Y,z+.919),(X,Y,z+.919),.025,'gold')
 strip((X,y-.535,z+.919),(X,y+.483,z+.919),.022,'gold')
 strip((X,y-.328,z+.913),(X,y-.328,z+1.56),.022,'gold')
 strip((x-.087,y-.328,z+1.55),(X,y-.328,z+1.55),.024,'gold')
 for Y in (y-.113,y+.272):
  B('Seat hinge',x+.1595 if i==0 else x+.172,Y,z+.476,.507 if i==0 else .482,.038,.06,'stainless')
 for j in range(5):B('Teak seat',x-.014+.094*j,y+.09,z+.527,.084,.51,.05,'teak')
 bundle()
device('GREEN.BATTERY','储能电池柜',(4.873,6.396,-.649),'Green')
B('Equipment pad',5.374,6.575,-.57,2.729,1.067,.158,'stone')
B('Battery',4.856,6.395,.462,1.27,.654,1.907,'porcelain',.072)
B('Service strip',4.856,6.718,.697,1.176,.027,.188,'ink')
for j in range(5):B('State',4.639+.106*j,6.735,.705,.077,.012,.027,'led')
for j in range(4):B('Module seam',4.856,6.724,-.281+j*.183,1.121,.016,.012,'stainless')
bundle()
device('GREEN.INVERTER','光伏逆变器',(5.991,6.173,1.638),'Green')
B('Inverter',6.052,6.175,1.574,.87,.353,1.167,'white',.055)
B('OLED',6.052,6.347,1.622,.607,.038,.215,'screen')
B('Yield',6.052,6.369,1.62,.267,.014,.029,'led')
for i in range(5):B('Vent',6.052,6.351,1.115+.046*i,.65,.02,.014,'roof')
for x in (5.833,6.034):path([(x,6.181,1.03),(x,6.181,.363),(5.457,6.181,.363+(x-5.833))],.027,'dark')
path([(6.41,6.131,2.065),(6.41,6.131,3.62),(6.41,5.936,3.62),(6.41,5.936,7.478),(7.932,5.483,7.59)],.029,'roof')
bundle()
device('GREEN.RAIN','屋面雨水回收罐',(-5.58,6.794,-.65),'Green')
C(-5.66,6.878,-.558,.88,.187,'stone')
lathe('Cistern',-5.66,6.878,-.473,[(.685,.685,0),(.735,.735,.117),(.735,.735,1.979),(.679,.679,2.123),(.339,.339,2.248)],'jade',48)
for j in range(4):ring(-5.66,6.878,-.183+j*.489,.734,.023,'stainless')
C(-5.66,6.878,1.808,.35,.08,'roof')
path([(-5.66,6.878,1.84),(-5.66,6.878,2.29),(-5.66,6.195,2.689),(-5.66,6.195,7.647),(-5.66,6.761,7.647)],.078,'stainless')
B('Gutter',-.14,6.811,7.644,11.196,.104,.171,'roof')
disc(-5.66,7.628,.198,.065,.154,'gold')
B('Tap',-5.66,7.737,.197,.177,.071,.039,'gold');bundle()
device('HOME.FRIDGE','双开门冰箱',(.335,5.423,0),'Home')
B('Fridge',.335,5.432,1.367,1.477,.723,2.734,'dark',.035)
for k in (-1,1):
 for z,h in ((.434,.797),(1.78,1.852)):
  B('Brushed steel',.335+k*.367,5.045,z,.724,.083,h,'stainless',.028)
 B('Bar',.335+k*.07,4.946,1.536,.035,.121,1.004,'gold')
B('Water dispenser',-.097,4.988,1.442,.391,.051,.655,'ink',.025)
led(-.097,4.958,1.666,.182)
B('Drip tray',-.097,4.942,1.146,.33,.118,.041,'stainless')
bundle()
pivot.location.x+=.24
devices['HOME.FRIDGE']['position'][0]+=.24
device('HOME.WASHER','洗烘一体机',(12.187,1.024,0),'Home')
B('Laundry',12.182,1.014,.478,.919,1.225,.956,'porcelain',.053)
B('Walnut shelf',12.182,1.014,.996,.989,1.264,.08,'nut',.026)
for r,x,c in [(.325,11.71,'stainless'),(.279,11.689,'dark'),(.224,11.665,'screen')]:
 o=C(x,1.014,.435,r,.034,c);o.rotation_euler.y=pi/2
B('Laundry controls',11.718,1.014,.829,.036,1.089,.116,'ink')
for j in range(3):B('Folded towel',12.154,1.024,1.096+j*.119,.57,.795,.124,'linen' if j%2 else 'blue',.05)
bundle()
group('Home | Detail')
for x,y,z in [(-8.441,3.221,.903),(10.092,2.325,4.703)]:
 for i in range(2):
  u=x+.117*i
  C(u,y,z+.093,.045,.191,'jade' if i else 'nut')
  C(u,y,z+.211,.023,.044,'gold')
  B('Soap pump',u,y-.019,z+.232,.029,.086,.016,'gold')
for x,y,z in [(-4.835,2.58,.9875),(-4.603,2.58,.9875),(-4.371,2.58,.9875)]:
 C(x,y,z+.079,.087,.161,'cream','Canister')
 C(x,y,z+.171,.09,.025,'teak')
for i in range(3):
 B('Album',.22,-.19,.448+.047*i,.381,.26,.047,['jade','cream','rust'][i],.004,.119*i)
# Large hand-built abstract relief in the cinema.
B('Gallery frame',12.743,-1.987,1.746,.123,2.256,2.36,'nut')
B('Canvas',12.664,-1.987,1.746,.046,2.174,2.261,'linen')
for i,(u,z,r,c) in enumerate([(-.33,2.096,.601,'rust'),(.396,1.466,.564,'jade'),(-.318,1.214,.389,'gold'),(.465,2.439,.19,'onyx')]):
 o=C(12.623-.029*i if i<3 else 12.623,u-1.987,z,r,.036,c);o.rotation_euler.y=pi/2
# Guide lights now follow the bedroom walls, clear of cabinets and hinges.
for y in (-3.92,-3.32,-2.72,.91):
 B('Night beacon',-8.552,y,.238,.016,.142,.04,'light')
for x,y in [(-9.31,-1.068),(-9.76,-1.068),(-8.37,1.862),(-7.64,1.862)]:
 B('Night beacon',x,y,.238,.185,.016,.04,'light',.003)
# Tag existing parts without merging independent controls.
for key,caption,prefix,cat in [('GREEN.PV','屋顶光伏阵列',('Solar module','Cell'),'Green'),('SMART.PATH','楼梯及走廊夜灯',('Step light','Night beacon'),'Smart'),('SMART.CINEMA','观影屏幕',('Screen',),'Smart'),('SMART.CHANDELIER','客厅吊灯',('Halo','Opal','Cord'),'Smart')]:
 obs=[o for o in b.data.objects if o.type=='MESH' and not o.parent and o.name.startswith(prefix) and not (o.name.startswith('Halo') and o.location.x<-6)]
 device(key,caption,obs[0].location.copy(),cat)
 for ob in obs:link(ob)
kitchen_script=root/'kitchen.py'
exec(compile(kitchen_script.read_text('utf8'),str(kitchen_script),'exec'),globals())
# North approach, with two level landings.
group('Site | Approach')
B('Entry landing',2.86,7.275,-.327,2.17,2.55,.644,'lime')
v=[(x,y,z) for x in (-1.085,1.085) for y,z in [(0,-.681),(7.83,-.681),(7.83,-.641),(0,-.005)]]
mesh('Sloped walk',(2.86,8.55,0),v,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],'lime',.004)
B('End landing',2.86,17.18,-.676,2.17,1.60,.07,'stone')
for k in (-1,1):
 x=2.86+k*1.034
 for i in range(8):
  C(x,8.555+i*1.117,.438-i*.09086,.027,.901,'roof','Post')
 strip((x,8.55,.885),(x,16.38,.249),.038,'teak')

# Level protection beside the approach, recessed drain and bronze canopy.
 for y in (6.18,7.35):
  C(x,y,.439,.027,.90,'roof','Post')
 strip((x,6.18,.885),(x,8.55,.885),.038,'teak')
 B('Curb',x,7.275,.038,.064,2.55,.086,'stone')
 B('Curb',x,12.465,-.28,.064,7.856,.09,'stone').rotation_euler.x=-atan(.636/7.83)
B('Drain grille',2.86,6.20,-.004,1.94,.094,.002,'dark',0)
for i in range(41):B('Drain rib',1.93+i*.0465,6.2,-.002,.016,.092,.003,'stainless',0)
B('Porch roof',2.86,7.30,3.35,2.98,2.76,.118,'dark',.014)
for i in range(21):B('Porch slat',1.49+i*.137,7.30,3.27,.094,2.74,.052,'teak',.006)
for x in (1.58,4.14):
 B('Porch trim',x,7.3,3.235,.024,2.65,.024,'light',.002)
 strip((x,8.454,3.37),(x,5.936,4.052),.019,'stainless')
B('Garden walk',2.86,18.96,-.673,2.17,1.96,.064,'stone')

# Independent hinges for room doors, both entry leaves and garden doors.
leaves=[o for o in b.data.objects if o.name.startswith('Pivot')]
fittings=[o for o in b.data.objects if o.name.startswith(('Veneer','Pull'))]
world={o:o.location.copy() for o in leaves}
def child_door_id(ob):
 x,y,z=world[ob]
 if z<3 and abs(y+4.34)<.01 and x<-6:return 10
 if z<3 and abs(x+8.66)<.01 and y<-1:return 12
 return 0
for idx,door in enumerate(sorted(leaves,key=lambda a:(child_door_id(a),*world[a]))):
 x,y,z=door.location
 vert=door.dimensions.x<door.dimensions.y
 u=1 if vert else 0
 # Nearby doors on perpendicular lobby walls are not a double door.
 other=next((q for q in leaves if q!=door and abs(world[q][1-u]-world[door][1-u])<.01
             and (world[door]-world[q]).length<1.15),None)
 right=other is not None and world[other][u]<world[door][u]
 number=child_door_id(door) or idx+1  # 11 belongs to the kitchen slider.
 reverse_single=number==12 or (vert and abs(x-6)<.01 and z>3.8)
 p=door.location.copy();p.z-=door.dimensions.z/2;p[u]+=door.dimensions[u]*(.5 if right or reverse_single else -.5)
 # Offset the pivot to the opening face and the hinge edge, not the panel centreline.
 if number!=9:
  p[u]+=.005 if (right or reverse_single) else -.005
  p[1-u]+=-.056 if number in (1,3,4,12) else .056
 device(f'DOOR.{number:02d}',{3:'家庭书房双门南扇',4:'家庭书房双门北扇',12:'儿童房夜间门',10:'儿童房学习区门',9:'主卫移门',8:'健身房门',2:'共用卫生间门',1:'客房门'}.get(number,'门扇铰链'),p,'Access')
 marks=[o for o in fittings if min(leaves,key=lambda a:(world[a]-o.location).length)==door]
 front=(abs(y-5.9)<.05 and x<2.85 and not vert)
 if front:
  lock=b.data.objects['SMART.LOCK'];lock.parent=pivot;lock.location-=pivot.location
  devices['SMART.LOCK']['parent']=pivot.name
 for o in marks:
  if o.name.startswith('Pull'):
   if front:
    b.data.objects.remove(o,do_unlink=True);continue
   if right or reverse_single:o.location[u]=door.location[u]-door.dimensions[u]*.34
  link(o)
 fittings=[o for o in b.data.objects if o.name.startswith(('Veneer','Pull')) and not o.parent]
 if right:
  near=min([j for j in b.data.objects if j.name.startswith('Jamb') and not j.parent],key=lambda j:(j.location-(world[door]+world[other])*.5).length)
  assert (near.location-(world[door]+world[other])*.5).length<.1
  link(near)
 link(door)
library_script=root/'library.py'
exec(compile(library_script.read_text('utf8'),str(library_script),'exec'),globals())
b.context.view_layer.update()
for k,info in devices.items():
 assert info['parts'],k
for ob in b.data.objects:
 if ob.type=='MESH' and ob.name.startswith('Stem') and ob.location.x in (4.11,5.81):ob['category']='railing'
(root/'devices.json').write_text(json.dumps(devices,ensure_ascii=False,indent=2),encoding='utf8')


group('Z Lighting')
s.world=b.data.worlds.new('Twilight')
s.world.use_nodes=True
bg=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.365,.564,.932,1);bg.inputs[1].default_value=.48
sun=light(-9,-5,4,1.18,0,'SUN')
for x,y,z,p,size in [(0,-1,6.79,1100,4),(-3,4,3.23,248,2),(1,4,6.87,336,2),(-9,-4,3.2,535,3),(10,-4,3.21,538,3),(9,3,3.21,236,2),(-10,2,3.2,289,2),(-7.51,4,3.16,102,1.4),(9.5,-2.86,6.98,728,3),(11,4,6.971,279,2),(7.6,2.33,6.95,192,2),(-9.56,-3.176,6.45,331,3),(0,-5.933,6.943,347,5),(10,-7.26,6.882,243,3)]:
 light(x,y,z,p,size)
for x in (-12.386,-6.54,6.646,12.438):
 light(x,-8.605,3.263,78,.65)
for x in (-6,-2,2,6):
 o=light(x,-13.875,2.9,96,3);o.data.color=(.1,.77,1)
spa=camera('Spa',(12.58,.662,5.302),(10.65,3.041,5.034),17)
poolside=camera('Poolside',(6.21,-19.45,1.269),(-1.92,-5.17,3.064),22)
wet=camera('Tub',(9.29,3.645,5.51),(11.64,4.72,4.983),18)
hero=camera('Twilight',(-10.8,-39.2,9.05),(0,-4.61,2.48),34)
day=camera('Day',(19,-36,16.98),(0,-4.87,2.15),35)
lounge=camera('Salon',(-5.29,-4.432,1.539),(.19,.476,2.647),16)
master=camera('Suite',(7.766,-5.483,5.376),(11.18,-2.29,4.96),20)
childCam=camera('Children',(-11.92,-7.2,1.63),(-9.25,-2.95,1.11),21)
plan=camera('Ground',(0,-4.62,34),(0,-1,0),45,29)
upper=camera('PianoNobile',(0,-5.16,34),(0,-1.36,0),45,29)
reading=camera('Family study',(-7.02,-2.35,5.43),(-10.81,-5.38,5.02),19)

kitchen=camera('Kitchen',(-4.38,3.91,1.64),(-.82,5.26,1.565),20)
energy=camera('Energy',(5.236,10.323,1.652),(5.015,6.176,.88),23)
entry=camera('Entry',(3.531,2.891,1.552),(2.145,5.751,1.571),19)
wash=camera('Wash',(12.397,3.766,5.232),(9.667,5.181,4.982),19)
guestview=camera('Media',(6.47,-6.986,1.77),(10.513,-1.097,1.47),21)
rain=camera('Rain',(-3.26,11.39,1.786),(-5.116,6.815,.94),25)
light(5.681,7.196,3.022,87,1.89)
light(-5.343,7.582,3.091,78,1.33)
light(-.79,4.074,3.161,97,2)
light(10.882,3.957,6.897,94,1.43)
light(8.211,2.774,6.92,137,1.55)
light(1.68,4.422,3.096,107,1.44)
light(10.811,-2.491,3.22,207,2.739)


s.camera=hero
s.render.engine='CYCLES';s.cycles.samples=20;s.cycles.use_denoising=True;s.cycles.max_bounces=7
s.render.resolution_percentage=100;s.render.resolution_x=1664;s.render.resolution_y=1040
s.view_settings.look='AgX - Medium High Contrast'
prefs=b.context.preferences.addons['cycles'].preferences
try:
 prefs.compute_device_type='OPTIX';prefs.get_devices()
 for d in prefs.devices:d.use=d.type=='OPTIX'
 if any(d.use for d in prefs.devices):s.cycles.device='GPU'
except:pass
for a in b.context.screen.areas:
 if a.type=='VIEW_3D':
  v=a.spaces.active;v.overlay.show_overlays=False;v.shading.color_type='MATERIAL';v.shading.show_cavity=True;v.region_3d.view_perspective='CAMERA'
b.context.view_layer.update()
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(root/'Atrium-Phase2.blend'),compress=True)
