"""Children's room, called by build.py in Blender metres. North is +Y."""


def furnish_children():
    group('A7 Children')

    # Heights in this room are given at the supporting face.
    def box(name, x, y, base, w, d, h, c, bevel=0):
        return B('Child ' + name, x, y, base+h/2, w, d, h, c, bevel)

    def disc(name, x, y, base, r, h, c, top=None):
        return C(x, y, base+h/2, r, h, c, 'Child ' + name, top)

    # A thin relief facing south, fixed to the solid wall shared with the guest room.
    def relief(name, x, y, z, outline, depth, c):
        n = len(outline)
        verts = [(u, v, h) for v in (0, depth) for u, h in outline]
        faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
        for i in range(n):
            j = (i+1) % n
            faces.append((j, i, i+n, j+n))
        mesh('Child ' + name, (x, y, z), verts, faces, c)

    def medallion(x, z, r, c):
        o = C(x, -1.098, z, r, .012, c, 'Child planet')
        o.rotation_euler.x = pi/2

    bed_x = -11.28
    for radius, y, depth, color in [(1.35,-1.083,.023,'oak'), (1.302,-1.092,.009,'indigo')]:
        curve = [(radius*cos(i*pi/40), radius*sin(i*pi/40)) for i in range(41)]
        relief('sky', bed_x, y, 1.61, [(-radius,-1.61), (radius,-1.61)] + curve, depth, color)
    medallion(bed_x, 1.99, .332, 'sun')
    medallion(bed_x-.83, 1.54, .104, 'mist')
    medallion(bed_x+.68, 2.32, .128, 'rust')
    # The foreshortened orbit sits flush on the large planet.
    verts = []
    for offset in (-.005, 0):
        for a, b in ((.635, .135), (.601, .105)):
            for i in range(52):
                x, z = a*cos(i*pi/26), b*sin(i*pi/26)
                verts.append((x*cos(.3)-z*sin(.3), offset, z*cos(.3)+x*sin(.3)))
    faces = []
    for i in range(52):
        j = (i+1)%52
        faces.extend([(i,j,j+52,i+52), (j+104,i+104,i+156,j+156),
                      (j,i,i+104,j+104), (i+52,j+52,j+156,i+156)])
    mesh('Child orbit', (bed_x,-1.104,1.99), verts, faces, 'cream')
    for u, z, r in [(-.58,2.46,.088),(-.22,2.62,.052),(.24,2.48,.07),
                    (-.95,2.13,.064),(.52,1.58,.09),(.94,1.94,.06),(-.35,1.40,.047)]:
        star = [(r*cos(i*pi/4)*a, r*1.4*sin(i*pi/4)*a) for i, a in enumerate([1,.34]*4)]
        relief('star', bed_x+u, -1.1, z, star, .008, 'white')

    # A low bed with a drawer at the foot, a reading light and a washable throw.
    box('headboard', bed_x,-1.172,0,1.68,.16,1.07,'oak',.048)
    box('bolster', bed_x,-1.294,.46,1.38,.084,.548,'linen',.039)
    box('bed', bed_x,-2.332,0,1.48,2.16,.275,'oak',.028)
    # A rounded side panel screens the mattress from the dining seats.
    # Pad the inward face above the duvet and keep the foot end open.
    edge = bed_x+.74
    box('bed guard',edge+.023,-2.06,0,.046,1.60,.95,'oak',.022)
    box('guard cushion',edge-.019,-2.06,.664,.038,1.506,.259,'mist',.018)
    box('drawer', bed_x,-3.422,.044,1.343,.02,.185,'cream',.009)
    box('pull', bed_x,-3.445,.142,.31,.026,.024,'teak',.01)
    box('mattress', bed_x,-2.365,.275,1.39,2.058,.197,'white',.071)
    box('pillow', bed_x,-1.606,.472,.89,.51,.188,'cream',.09)
    box('quilt', bed_x,-2.627,.472,1.463,1.522,.14,'mist',.064)
    box('fold', bed_x,-1.99,.612,1.435,.216,.035,'white',.017)
    box('throw', bed_x,-3.048,.612,1.454,.454,.027,'blue',.013)
    for y in (-3.216,-3.174,-2.922,-2.88):
        box('stripe', bed_x,y,.639,1.431,.018,.002,'linen')
    box('side table', -12.417,-1.53,0,.478,.488,.46,'oak',.025)
    box('drawer', -12.417,-1.783,.16,.432,.018,.255,'cream',.008)
    box('pull', -12.417,-1.806,.298,.124,.028,.02,'teak',.008)
    disc('light base', -12.417,-1.53,.46,.106,.081,'teak',.084)
    ball(-12.417,-1.53,.651,.133,.133,.133,'light','Child bedside lamp',3)

    # A stuffed bear rests at the lower edge of the pillow.
    def plush(dx, dy, z, w, d, h, c='grain'):
        ball(bed_x+.31+dx,-1.86+dy,z,w,d,h,c,'Child teddy')
    plush(0,0,.786,.132,.104,.159)
    plush(0,-.012,.979,.167,.133,.144)
    plush(0,-.133,.945,.085,.037,.049,'cream')
    plush(0,-.17,.959,.023,.012,.014,'nut')
    for side in (-1,1):
        plush(side*.129,0,1.077,.056,.041,.055)
        plush(side*.062,-.133,1.001,.013,.012,.014,'ink')
        plush(side*.129,-.04,.801,.054,.057,.094)
        plush(side*.096,-.093,.698,.071,.082,.058)

    # The back sits against the new partition. Two tracks and flush pulls
    # face the bed so the wardrobe can open without swinging into the aisle.
    box('wardrobe',-9.108,-3.49,0,.696,2.20,2.36,'oak',.014)
    for z in (.055,2.284):
        box('sliding track',-9.506,-3.49,z,.10,2.20,.045,'teak')
    for i,y in enumerate((-2.778,-3.49,-4.202)):
        x = -9.532 if i==1 else -9.479
        box('wardrobe door',x,y,.10,.04,.768,2.184,'mist' if i==1 else 'cream',.008)
        box('handle',x-.022,y+(.283 if i==2 else -.283),.83,.004,.044,.39,'teak')

    # West-wall library between the shortened side window and the south
    # corner. Three bays span 2.40 m, with a double-height central niche.
    covers = ('jade','mist','cream','rust','sun','ink','linen','sage','indigo','coral')
    sy = -6.52
    levels, pitch = 5, .396
    top = .044 + levels*pitch
    box('bookcase',-12.785,sy,0,.03,2.40,top,'blue')
    for j in range(4):
        box('bookcase',-12.59,sy+(j-1.5)*.788,0,.36,.036,top,'oak',.005)
    box('bookcase cap',-12.598,sy,top,.404,2.44,.045,'oak',.012)
    for bay in range(3):
        y = sy+(bay-1)*.788
        for row in range(levels):
            if bay==1 and row==2:
                continue
            base = .08+row*pitch
            box('shelf',-12.59,y,base-.036,.36,.752,.036,'oak')
            if row==0:
                box('toy bin',-12.58,y,base,.326,.707,.308,('rust','mist','indigo')[bay],.014)
                box('bin tab',-12.411,y,base+.213,.012,.136,.041,'cream')
            elif bay==1 and row==levels-1:
                # Upper storage for occasional use, above the display niche.
                box('archive box',-12.59,y,base,.311,.609,.254,'linen',.012)
                box('archive lid',-12.59,y,base+.254,.324,.622,.036,'mist',.006)
                box('archive label',-12.431,y,base+.114,.007,.146,.052,'teak',.003)
                box('archive pull',-12.424,y,base+.130,.007,.109,.020,'brass',.003)
            elif bay!=1 or row>=3:
                # Wider albums on the top shelf, smaller books within reach.
                count = 8 if row==levels-1 else 9
                stride = .738/count
                for i in range(count):
                    u = y+(i-(count-1)/2)*stride
                    h = .21+.019*((5*i+3*row+bay)%7)
                    box('book',-12.59,u,base,.234,stride-.002,h,covers[(i+4*row+bay)%10])
                    box('spine',-12.472,u,base+h-.055,.002,.054,.018,'white')

    # A small wooden rocket ties the display niche to the bed's planet mural.
    rx = -12.59
    lathe('Child rocket stand',rx,sy,.476,[(.143,.143,0),(.143,.143,.033)],'oak',12)
    lathe('Child nozzle',rx,sy,.509,[(.067,.067,0),(.05,.05,.09)],'indigo',12)
    lathe('Child rocket',rx,sy,.599,[(.097,.097,0),(.097,.097,.297)],'cream',16)
    lathe('Child nose cone',rx,sy,.896,[(.097,.097,0),(.01,.01,.188)],'rust',16)
    for side in (-1,1):
        box('fin',rx,sy+side*.128,.578,.049,.062,.119,'rust')
    for x,r,c in [(rx+.096,.063,'teak'),(rx+.109,.048,'mist')]:
        o = C(x,sy,.781,r,.013,c,'Child porthole')
        o.rotation_euler.y = pi/2

    # Study facing the east wall, lit from the south. Pedestals stop short of
    # the front edge and provide clear knee space between them.
    desk_y = -6.46
    box('desk',-6.51,desk_y,.69,.82,2.34,.046,'oak',.02)
    for sign in (-1,1):
        y = desk_y+sign*.92
        box('pedestal',-6.469,y,0,.726,.439,.69,'oak',.015)
        for z in (.069,.271,.473):
            box('desk drawer',-6.845,y,z,.026,.401,.191,'cream',.007)
            box('drawer pull',-6.871,y,z+.12,.026,.155,.025,'teak',.006)
    for x in (-7.453,-7.105):
        for y in (desk_y-.183,desk_y+.183):
            disc('chair leg',x,y,0,.024,.392,'teak',.029)
    box('chair',-7.272,desk_y,.392,.491,.488,.073,'blue',.035)
    box('chair back',-7.541,desk_y,.394,.072,.481,.476,'oak',.034)
    box('back cushion',-7.469,desk_y,.557,.072,.433,.281,'mist',.035)
    box('desk pad',-6.611,desk_y,.736,.527,.892,.006,'blue')
    for sign in (-1,1):
        y = desk_y+sign*.119
        box('notebook',-6.601,y,.742,.311,.237,.022,'cream')
        for i in range(4):
            box('writing',-6.50-i*.039,y,.764,.005,.18,.001,'mist')
    # Reading light, pencils and pin board.
    lamp_y = desk_y+.739
    disc('desk lamp base',-6.347,lamp_y,.736,.106,.027,'indigo')
    disc('desk lamp post',-6.347,lamp_y,.763,.015,.423,'brass')
    box('desk lamp arm',-6.482,lamp_y,1.177,.302,.028,.03,'brass',.008)
    disc('desk lamp shade',-6.633,lamp_y,1.049,.128,.135,'indigo',.069)
    disc('desk lamp',-6.633,lamp_y,1.042,.102,.007,'light')
    disc('pencil cup',-6.37,desk_y-.63,.736,.061,.131,'rust')
    for i in range(5):
        x = -6.37+.035*cos(tau*i/5)
        y = desk_y-.63+.035*sin(tau*i/5)
        disc('pencil',x,y,.867,.007,.042+.012*i,covers[i])
    box('pin board',-6.125,desk_y,1.002,.05,1.872,.844,'oak',.016)
    box('pin board felt',-6.157,desk_y,1.037,.014,1.799,.774,'mist')
    for i,offset_y in enumerate((-.66,-.28,.13,.59)):
        y = desk_y+offset_y
        z = 1.19+.184*(i%2)
        box('drawing',-6.166,y,z,.004,.279,.332,'cream' if i%2 else 'white')
        for offset, h, r, c in [(-.038,.20,.065,covers[i]),(.064,.115,.037,'sun'),(0,.306,.013,'rust')]:
            o = C(-6.171,y+offset,z+h,r,.006,c,'Child collage')
            o.rotation_euler.y = pi/2
    box('upper shelf',-6.268,desk_y,1.92,.336,2.165,.04,'oak',.011)
    for j in range(3):
        for i in range(5+j):
            y = desk_y-.947+.7*j+.077*i
            box('folio',-6.264,y,1.96,.229,.076,.241+.026*((i+2*j)%4),covers[(4*j+i)%10])

    # Low play rug leaves a level route between the door, study and bed.
    for i, (r, c) in enumerate([(1.35,'blue'),(1.268,'linen'),(1.234,'mist'),(1.198,'cream')]):
        lathe('Child rug',-10.50,-6.07,.004*i,[(r,r,0),(r,r,.004)],c,56)
    for i in range(16):
        a = tau*i/16
        disc('rug dots',-10.50+.997*cos(a),-6.07+.997*sin(a),.016,.042,.002,'rust' if i%4==0 else 'blue')
    # Flush drum fixtures with separate diffusers for the web light atlas.
    for x,y,r in [(-11.24,-3.28,.26),(-8.31,-5.67,.295),(-11.78,-6.52,.151)]:
        disc('shade',x,y,3.29,r,.11,'oak')
        disc('ceiling lamp',x,y,3.277,r-.028,.013,'light')


furnish_children()
del furnish_children
