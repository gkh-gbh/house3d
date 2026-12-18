"""West family study. Metres above the upper slab, south positive in plan."""

def family_study():
    group('C Roof')
    # Meet the existing centre roof along its west and south edges.
    frame(-10.115,-5.045,7.2,7.21,8.37)
    frame(-6.13,-8,7.2,.76,2.46)
    group('B9 Library')

    def block(name,x,z,base,w,d,h,mat,r=0):
        return B('Library '+name,x,-z,3.8+base+h/2,w,d,h,mat,r)

    def wall(x0,x1,z0,z1,b=0,t=3.4):
        block('wall',(x0+x1)/2,(z0+z1)/2,b,x1-x0,z1-z0,t-b,'cream')

    def windows(start,end,axis,n,base,vertical=False,top=2.97):
        def panel(name,pos,y,width,thick,h,mat):
            if vertical:
                return block(name,axis,pos,y,thick,width,h,mat)
            return block(name,pos,axis,y,width,thick,h,mat)
        for h,t in ((0,base),(top,3.4)):
            if t>h:panel('wall',(start+end)/2,h,end-start,.2,t-h,'cream')
        for h in (base,top-.052):
            panel('frame',(start+end)/2,h,end-start,.128,.052,'dark')
        span=(end-start-.052)/n
        for i in range(n+1):
            u=start+.026+i*span
            panel('frame',u,base+.052,.052,.112,top-base-.104,'dark')
            if i<n:panel('glazing',u+span/2,base+.052,span-.052,.022,top-base-.104,'glass')

    # East glazing is shared with the atrium. Meet its existing mullion.
    wall(-6.34,-6.14,4.84,8.6)
    wall(-6.14,-6.06,4.84,4.92)
    wall(-13.35,-13.15,1.39,5.91)
    windows(5.91,8.26,-13.25,2,.78,True)
    wall(-13.35,-13.15,8.26,8.6)
    wall(-13.35,-12.88,8.6,8.8)
    windows(-12.88,-6.76,8.7,4,.81)
    wall(-6.76,-6.14,8.6,8.8)
    wall(-13.35,-11.77,1.19,1.39)
    windows(-11.77,-8.35,1.29,2,.26,top=2.78)
    wall(-6.8,-6.1,1.19,1.39)
    wall(-8.35,-6.8,1.19,1.39,2.78)
    block('track',-8.375,1.409,2.706,3.32,.172,.074,'dark')
    block('threshold',-7.575,1.29,0,1.55,.197,.005,'brass',.001)
    for x in (-8.324,-6.826):block('frame',x,1.29,.005,.052,.143,2.701,'dark')
    # Surface-hung leaf on the inside, clear of the fixed light and jambs.
    leaf=[block('glazing',-7.575,1.449,.076,1.468,.021,2.554,'glass')]
    for sign in (-1,1):
        leaf.append(block('stile',-7.575+sign*.766,1.449,.012,.064,.059,2.682,'dark'))
        leaf.append(block('stile',-7.575,1.449,1.321+sign*1.309,1.468,.059,.064,'dark'))
        leaf.append(block('pull',-6.882,1.449+sign*.046,.867,.029,.063,.46,'brass'))
    device('DOOR.13','家庭书房移门',(-7.575,-1.449,3.812),'Access')
    for piece in leaf:link(piece)
    group('B9 Library')

    # Built-in shelves, tall side bays and a central display for prints.
    rng=random.Random(121)
    covers=('ink','indigo','cream','teak','rust','mist','sand','jade','wine')
    block('bookcase',-13.13,3.65,0,.04,4.24,2.835,'nut')
    for j in range(6):
        block('bookcase',-12.927,1.55+j*.84,0,.366,.04,2.835,'oak')
    block('bookcase',-12.94,3.65,2.835,.42,4.24,.065,'teak')
    for bay in range(5):
        z=1.97+bay*.84
        block('cabinet',-12.928,z,0,.364,.8,.63,'nut')
        for side in (-1,1):
            block('panel',-12.73,z+side*.2,.036,.032,.394,.58,'grain')
            block('knob',-12.697,z+side*.046,.43,.034,.019,.126,'brass')
        for j in range(5):
            base=.675+j*.44
            if bay==2 and j==2:continue
            block('shelf',-12.921,z,base-.045,.378,.8,.045,'oak')
            if j in (0,3,4):
                block('strip',-12.791,z,base+.379,.018,.764,.014,'light')
            if bay==2 and j==1:
                block('picture',-13.081,z,base+.075,.058,.667,.678,'brass')
                block('print',-13.046,z,base+.098,.012,.621,.632,'mist')
                for h,r,c in [(.538,.111,'sun'),(.285,.158,'jade')]:
                    disc=C(-13.034,-z,3.8+base+h,r,.012,c,'Library motif')
                    disc.rotation_euler.y=pi/2
            elif (bay+j)%5==0:
                for side in (-1,1):
                    block('file box',-12.917,z+side*.189,base,.306,.359,.298,'linen',.006)
                    block('tab',-12.758,z+side*.189,base+.18,.012,.083,.039,'teak')
            else:
                for k in range(10):
                    u=z+(k-4.5)*.077
                    h=rng.uniform(.235,.364)
                    block('book',-12.923,u,base,.244,.074,h,rng.choice(covers),0)
                    if k%3!=0:block('spine',-12.8,u,base+h-.078,.002,.044,.009,'gold',0)

    # Four places around the shared reading table.
    tx,tz=-10.264,4.22
    block('rug',tx,tz,0,3.64,3.56,.009,'sand',.004)
    for side in (-1,1):
        block('trestle',tx+side*1.12,tz,.05,.118,.919,.646,'nut',.013)
        block('foot',tx+side*1.12,tz,.009,.23,1.04,.041,'teak',.009)
    block('table',tx,tz,.696,2.86,1.135,.067,'oak',.022)
    for side in (-1,1):
        for k in (-1,1):
            x,z=tx+k*.657,tz+side*.943
            for a in (-1,1):
                for d in (-1,1):
                    block('chair leg',x+a*.19,z+d*.196,.009,.046,.046,.403,'nut')
            block('chair',x,z,.412,.523,.514,.092,'jade',.034)
            block('chair back',x,z+side*.248,.42,.495,.072,.462,'teak',.028)
            block('cushion',x,z+side*.204,.612,.432,.062,.226,'mist',.024)
            block('writing pad',x,tz+side*.31,.763,.836,.428,.007,'blue')
            for a in (-1,1):
                block('page',x+.105*a,tz+side*.305,.77,.208,.298,.021,'cream')
                for d in range(4):
                    block('text',x+.105*a,tz+side*(.24+.031*d),.791,.139,.004,.001,'mist',0)
            block('pencil',x+.304*side,tz+side*.31,.77,.018,.176,.018,'sun')
    for k in range(4):
        block('folio',tx+.15,tz,.763+k*.036,.337,.166,.036,covers[k])
    for s in (-1,1):
        block('cord',tx+s*.884,tz,2.195,.012,.012,1.205,'brass')
    block('pendant',tx,tz,2.103,2.39,.124,.092,'nut',.018)
    block('diffuser',tx,tz,2.088,2.304,.099,.015,'light')
    for x in (-12.15,-7.3):
        for z in (2.38,4.667,7.42):
            C(x,-z,7.188,.085,.024,'light','Library light')

    # South window seat and low reading corner. The flowers and coffee
    # table move indoors together, preserving contact at both interfaces.
    block('bench',-11.28,8.203,0,3.01,.724,.375,'nut',.023)
    for k in (-1,0,1):
        block('seat',-11.28+k*.99,8.203,.375,.985,.719,.129,'linen',.045)
        block('drawer',-11.28+k*.99,7.838,.05,.961,.035,.274,'oak')
        block('tab',-11.28+k*.99,7.808,.188,.157,.025,.02,'brass')
        block('pillow',-11.28+k*.99,8.428,.504,.768,.263,.434,('rust','mist','jade')[k+1],.093)
    group('B6 Reading corner')
    sofa(-6.878,-6.75,-pi/2,2.20)
    table(-8.247,-6.75,.421,.497)
    vase(-8.247,-6.75,.485)
    shift(dz=3.8)


family_study()
del family_study
