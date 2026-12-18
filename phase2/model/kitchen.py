"""North hot kitchen. Coordinates here are Blender metres, with +Y north."""
def hot_kitchen():
 group('A4 Hot kitchen')
 # Slide behind the fixed lights, stopping 30 mm short of the worktop.
 # The west wall terminates in the two-storey stone core at this latitude.
 screen=2.16
 track=screen+.104
 west,east=-5.605,1.36
 mid,width=(west+east)/2,east-west
 edge=screen-.054
 wall(1.42,(edge+5.8)/2,5.8-edge,vert=True,d=.12)
 B('Kitchen lintel',mid,screen,3.05,width,.108,.70,'cream')
 B('Kitchen track',mid,screen+.051,2.647,width,.205,.106,'ink')
 B('Kitchen trim',mid,screen-.06,2.647,width,.015,.074,'brass')
 for x0,x1 in [(west,-3.92),(-3.92,-1.94),(-.12,east)]:
  x=(x0+x1)/2
  sill=1.06 if x1<0 else .11
  B('Kitchen frame',x,screen,sill/2,x1-x0,.084,sill,'nut')
  for side in (-1,1):
   B('Kitchen frame',x+side*((x1-x0)/2-.025),screen,(sill+2.594)/2,.05,.085,2.594-sill,'ink')
  B('Kitchen glass',x,screen,(sill+2.594)/2,x1-x0-.1,.018,2.594-sill,'glass',0)
  B('Kitchen trim',x,screen-.048,sill-.028,x1-x0,.012,.045,'brass')
 # Rail is on the hot side. The pull never sweeps through the fixed lights.
 device('DOOR.11','中厨玻璃移门',(-1.03,track,.008),'Access')
 for x in (-1.939,-.121):
  B('Kitchen stile',x,track,1.301,.048,.062,2.586,'ink')
 for z,h in ((.065,.114),(2.56,.068)):
  B('Kitchen stile',-1.03,track,z,1.77,.062,h,'ink')
 B('Kitchen leaf',-1.03,track,1.324,1.77,.016,2.404,'glass',0)
 for q in (-1,1):
  B('Kitchen grip',-.198,track+.038*q,1.17,.036,.024,.462,'brass')
  for z in (.958,1.382):B('Kitchen mounting',-.198,track+.016*q,z,.032,.025,.024,'ink')
 bundle()

 # Hood liner, grease filters, control strip, flue and the louvred wall terminal.
 device('HOME.HOOD','中厨抽油烟机',(-.82,5.438,1.834),'Home')
 B('Extractor',-.82,5.438,1.861,1.06,.704,.184,'ink',.024)
 B('Hood rim',-.82,5.432,1.786,1.067,.711,.041,'stainless')
 B('Grease filter',-.82,5.457,1.759,.929,.451,.018,'roof',.004)
 for i in range(20):
  B('Filter rib',-1.248+i*.045,5.457,1.745,.017,.431,.011,'stainless',.002)
 for x in (-1.18,-.46):
  C(x,5.154,1.759,.049,.014,'light','Hood task light')
 for j in range(3):
  C(-.718+.113*j,5.081,1.875,.019,.013,'brass','Hood switch').rotation_euler.x=pi/2
 B('Flue',-.82,5.598,2.376,.351,.394,.846,'stainless',.016)
 B('Outlet sleeve',-.82,5.909,2.65,.346,.228,.289,'stainless')
 B('Exhaust cap',-.82,6.063,2.651,.444,.08,.388,'ink')
 for i in range(6):
  B('Exhaust louvre',-.82,6.129,2.521+i*.052,.392,.078,.021,'stainless',.005).rotation_euler.x=-.31
 bundle()

hot_kitchen()
