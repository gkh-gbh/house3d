"""Blender background export. Retains metrical Y-up geometry and per-face mapping."""
import bpy as b, numpy as np,json,struct,sys,math,time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
from collections import defaultdict
base=Path(__file__).resolve().parents[1]
out=base/'public'
catalog=json.loads((base/'model/devices.json').read_text('utf8'))
s=b.context.scene
deps=b.context.evaluated_depsgraph_get()
bins=defaultdict(list)
triangles=0
A=np.array([[1,0,0],[0,0,1],[0,-1,0]],dtype='f')
def xyz(v):return [round(float(q),5) for q in v]
def tier(n,col,c,y):
 if col.startswith('E '):return 'land'
 if col=='C Roof' or n in ['Solar module','Cell','Downlight']:return 'roof'
 if col=='D Pendant' or n in ('Cord','Opal','Shade','Beam','Pergola'):return 'over'
 if col.startswith('F ') or col.startswith('Site'):return 'yard'
 if col.startswith('B'):return 'upper'
 if col.startswith('A'):return 'base'
 return 'upper' if y>3.75 else 'base'
def surface(c,n):
 if n=='Water':return 'pool'
 if c in ('light','led'):return 'lit'
 if c in ('glass','sea'):return c
 if c in ('nut','oak','teak','grain'):return 'wood'
 if c in ('gold','brass','dark','Mirror silver','stainless','roof','screen'):return 'metal'
 return 'matte'
allv=[];allf=[];cnt=0
for ob in s.objects:
 if ob.type!='MESH':continue
 a=ob.evaluated_get(deps)
 m=a.data; m.calc_loop_triangles()
 n=ob.name.split('.')[0];col=ob.users_collection[0].name
 c=m.materials[0].name;rgb=m.materials[0].diffuse_color[:3]
 p=np.empty((len(m.vertices),3),'f');m.vertices.foreach_get('co',p.ravel())
 M=A@np.asarray(a.matrix_world,dtype='f')[:3]
 p=p@M[:,:3].T+M[:,3]
 nr=np.empty((len(m.loops),3),'f');m.corner_normals.foreach_get('vector',nr.ravel())
 nr=nr@M[:,:3].T
 ids=np.empty(len(m.loops),'i');m.loops.foreach_get('vertex_index',ids)
 f=np.empty(len(m.loop_triangles)*3,'i');m.loop_triangles.foreach_get('loops',f)
 layer=tier(n,col,c,M[1,3]);typ=surface(c,n)
 # Glass shouldn't occlude indirect light.
 if typ not in ['glass','pool','lit'] and layer!='land':
  allv.append(p);allf.append(ids[f].reshape(-1,3)+cnt);cnt+=len(p)
 owner=ob.get('device_id','')
 bins[layer,typ].append((ob.name,col,c,owner,p[ids],nr,f,rgb))
 triangles+=len(f)//3
print('triangle count',triangles,flush=True)
occl=BVHTree.FromPolygons(np.concatenate(allv).tolist(),np.concatenate(allf).tolist(),all_triangles=True)
rays=[Vector((math.cos(k*2.4)*math.sqrt(1-(k/6)**2),k/6,math.sin(k*2.4)*math.sqrt(1-(k/6)**2))) for k in range(-5,6)]
def shade(pos,norm):
 v=Vector(pos);n=Vector(norm)
 if abs(v.x)>15 or abs(v.z)>18:return 1
 orig=v+n*.016
 hits=tot=0.
 for r in rays:
  w=n.dot(r)
  if w<.18:continue
  tot+=w;d=occl.ray_cast(orig,r,1.45)[3]
  if d is not None:hits+=w*(1-d/1.45)**2
 return max(.42,1-.69*hits/max(.01,tot))
buf=bytearray()
doc=dict(asset=dict(version='2.0',generator='Atrium / evaluated Blender geometry'),scenes=[dict(nodes=[])],scene=0,meshes=[],nodes=[],accessors=[],bufferViews=[],materials=[])
meta={'devices':catalog,'groups':{},'triangles':triangles,'parts':sum(map(len,bins.values()))}
def acc(v):
 i=len(doc['bufferViews'])
 doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=v.nbytes))
 buf.extend(v.tobytes());buf.extend(b'\0'*(-len(buf)%4))
 a=dict(bufferView=i,count=len(v),componentType={'f':5126,'I':5125,'H':5123}[v.dtype.char],type='SCALAR' if v.ndim==1 else 'VEC3')
 if v.ndim>1 and v.dtype.char=='f':a.update(min=xyz(v.min(0)),max=xyz(v.max(0)))
 if v.dtype.char=='H':a.update(normalized=True)
 doc['accessors'].append(a);return i
for (layer,typ),lst in sorted(bins.items()):
 name=layer+'_'+typ
 rows=[];indices=[];count=0;parts=[];end=0
 for key,col,c,dev,p,nr,f,rgb in lst:
  clr=np.broadcast_to(rgb,p.shape)
  rows.append(np.column_stack((p,nr,clr)).astype('f'));indices.append(f+count);count+=len(p)
  end+=len(f)//3;parts.append([end,key,col,c,dev,xyz(p.min(0)),xyz(p.max(0))])
 v,remap=np.unique(np.concatenate(rows),axis=0,return_inverse=True)
 idx=remap.ravel()[np.concatenate(indices)].astype('I')
 if typ not in ['lit','glass','pool'] and layer!='land' and '--fast' not in sys.argv:
  v[:,6:]*=np.array([shade(q[:3],q[3:6]) for q in v],dtype='f')[:,None]
 norm=v[:,3:6].copy();norm/=np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-7)
 attr=dict(POSITION=acc(v[:,:3]),NORMAL=acc(norm),COLOR_0=acc(np.rint(np.clip(v[:,6:],0,1)*65535).astype('H')))
 i=len(doc['meshes'])
 mat=dict(name=name,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.58))
 if typ=='glass':mat.update(alphaMode='BLEND');mat['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,.16]
 doc['materials'].append(mat)
 doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attr,indices=acc(idx),material=i)]))
 doc['nodes'].append(dict(mesh=i,name=name));doc['scenes'][0]['nodes'].append(i)
 meta['groups'][name]=parts
 print(name,len(v),end,flush=True)
doc['buffers']=[dict(byteLength=len(buf))]
j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
(out/'villa.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(j)+len(buf),len(j),0x4E4F534A)+j+struct.pack('<II',len(buf),0x004E4942)+buf)
(out/'index.json').write_text(json.dumps(meta,ensure_ascii=False,separators=(',',':')),'utf8')
assert sum(len(g) for g in meta['groups'].values())==len([o for o in s.objects if o.type=='MESH'])
assert set(catalog)=={p[4] for a in meta['groups'].values() for p in a if p[4]}
print('OK',len(bins),len(buf),flush=True)
