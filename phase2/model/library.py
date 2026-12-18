"""West family study. Metres above the upper slab, south positive in plan."""

def family_study():
    group('C Roof')
    # Match the central roof's north edge. The eave protects the garden slider.
    frame(-9.93,2.415,7.2,6.84,8.71)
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

    # Align the enclosure with the first floor at x=-13 and z=-6.
    # The existing upper hall double door opens straight into the study.
    wall(-13,-12.43,-6,-5.8)
    windows(-12.43,-6.65,-5.9,4,1.08)
    wall(-6.65,-6,-6,-5.8)
    wall(-13,-12.8,-5.8,-5.62)
    windows(-5.62,-4.19,-12.9,2,1.08,True)
    wall(-13,-12.8,-4.19,1.19)
    wall(-13,-12.6,1.19,1.39)
    windows(-12.6,-8.35,1.29,2,.78,top=2.78)
    wall(-6.8,-6.1,1.19,1.39)
    wall(-8.35,-6.8,1.19,1.39,2.78)
    # Close against the existing atrium mullion at the change of room.
    block('frame',-6.08125,1.29,.2,.0375,.06,3.02,'dark')
    block('track',-8.375,1.171,2.706,3.32,.172,.074,'dark')
    block('threshold',-7.575,1.29,0,1.55,.197,.005,'brass',.001)
    for x in (-8.324,-6.826):block('frame',x,1.29,.005,.052,.143,2.701,'dark')
    # Surface-hung leaf on the inside, clear of the fixed light and jambs.
    leaf=[block('glazing',-7.575,1.131,.076,1.468,.021,2.554,'glass')]
    for sign in (-1,1):
        leaf.append(block('stile',-7.575+sign*.766,1.131,.012,.064,.059,2.682,'dark'))
        leaf.append(block('stile',-7.575,1.131,1.321+sign*1.309,1.468,.059,.064,'dark'))
        leaf.append(block('pull',-6.882,1.131+sign*.046,.867,.029,.063,.46,'brass'))
    device('DOOR.13','书房通花园移门',(-7.575,-1.131,3.812),'Access')
    for piece in leaf:link(piece)
    group('B9 Library')

    # Built-in shelves, tall side bays and a central display for prints.
    rng=random.Random(121)
    covers=('ink','indigo','cream','teak','rust','mist','sand','jade','wine')
    block('bookcase',-12.78,-1.91,0,.04,4.24,2.835,'nut')
    for j in range(6):
        block('bookcase',-12.577,-4.01+j*.84,0,.366,.04,2.835,'oak')
    block('bookcase',-12.59,-1.91,2.835,.42,4.24,.065,'teak')
    for bay in range(5):
        z=-3.59+bay*.84
        block('cabinet',-12.578,z,0,.364,.8,.63,'nut')
        for side in (-1,1):
            block('panel',-12.38,z+side*.2,.036,.032,.394,.58,'grain')
            block('knob',-12.347,z+side*.046,.43,.034,.019,.126,'brass')
        for j in range(5):
            base=.675+j*.44
            if bay==2 and j==2:continue
            block('shelf',-12.571,z,base-.045,.378,.8,.045,'oak')
            if j in (0,3,4):
                block('strip',-12.441,z,base+.379,.018,.764,.014,'light')
            if bay==2 and j==1:
                block('picture',-12.731,z,base+.075,.058,.667,.678,'brass')
                block('print',-12.696,z,base+.098,.012,.621,.632,'mist')
                for h,r,c in [(.538,.111,'sun'),(.285,.158,'jade')]:
                    disc=C(-12.684,-z,3.8+base+h,r,.012,c,'Library motif')
                    disc.rotation_euler.y=pi/2
            elif (bay+j)%5==0:
                for side in (-1,1):
                    block('file box',-12.567,z+side*.189,base,.306,.359,.298,'linen',.006)
                    block('tab',-12.408,z+side*.189,base+.18,.012,.083,.039,'teak')
            else:
                for k in range(10):
                    u=z+(k-4.5)*.077
                    h=rng.uniform(.235,.364)
                    block('book',-12.573,u,base,.244,.074,h,rng.choice(covers),0)
                    if k%3!=0:block('spine',-12.45,u,base+h-.078,.002,.044,.009,'gold',0)

    # Four places around the shared reading table.
    tx,tz=-9.8,-1.88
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
    for x in (-11.72,-7.3):
        for z in (-4.59,-1.98,.42):
            C(x,-z,7.188,.085,.024,'light','Library light')

    # Keep the window seat to the west of the open door leaf and handle.
    block('bench',-11.35,.793,0,2.40,.724,.375,'nut',.023)
    for k in (-1,0,1):
        block('seat',-11.35+k*.79,.793,.375,.785,.719,.129,'linen',.045)
        block('drawer',-11.35+k*.79,.428,.05,.761,.035,.274,'oak')
        block('tab',-11.35+k*.79,.398,.188,.157,.025,.02,'brass')
        block('pillow',-11.35+k*.79,1.018,.504,.668,.263,.434,('rust','mist','jade')[k+1],.093)
    group('B6 Reading corner')
    sofa(-11.26,5.20,0,2.28)
    table(-9.475,5.197,.421,.42)
    vase(-9.475,5.197,.485)
    shift(dz=3.8)


family_study()
del family_study
