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
    box('bolster', bed_x,-1.294,.46,1.55,.084,.548,'linen',.039)
    box('bed', bed_x,-2.332,0,1.48,2.16,.275,'oak',.028)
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

    # Full-depth storage shields the bed from the entrance. Only the east face
    # opens; the unobstructed aisle between the bed and cabinet is 0.93 m.
    box('wardrobe',-9.31,-2.26,0,.60,2.4,2.34,'oak',.014)
    for i in range(4):
        y = -1.36-i*.6
        box('wardrobe door',-8.995,y,.08,.03,.591,2.22,'mist' if i<2 else 'cream',.009)
        box('handle',-8.962,y+(.238 if i%2 else -.238),.82,.036,.044,.38,'teak',.013)

    # South-facing, child-height bookcase anchored to the wardrobe end.
    sx = -9.03
    box('bookcase',sx,-3.475,0,1.16,.03,1.55,'teak')
    for side in (-1,1):
        box('bookcase',sx+.56*side,-3.656,0,.04,.332,1.55,'oak',.006)
    for i in range(5):
        box('shelf',sx,-3.656,.035+.365*i,1.08,.332,.036,'oak',.004)
    for i in range(2):
        x = sx+(-.267 if i==0 else .267)
        box('toy bin',x,-3.657,.071,.50,.307,.267,'blue' if i else 'rust',.021)
        box('bin tab',x,-3.816,.235,.104,.011,.038,'cream')
    covers = ('jade','mist','cream','rust','sun','ink','linen','sage','indigo','coral')
    for j in range(3):
        base = .436+.365*j
        for i in range(11):
            x = sx-.442+i*.084
            h = .204+.02*((7*i+3*j)%6)
            box('book',x,-3.66,base,.082,.223,h,covers[(i+4*j)%10])
            box('spine',x,-3.773,base+h-.058,.056,.003,.02,'white')
    box('bookcase cap',sx,-3.641,1.55,1.182,.362,.046,'oak',.014)

    # Study facing the east wall, lit from the south. Pedestals stop short of
    # the front edge and provide clear knee space between them.
    desk_y = -5.52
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
    disc('desk lamp base',-6.347,-4.781,.736,.106,.027,'indigo')
    disc('desk lamp post',-6.347,-4.781,.763,.015,.423,'brass')
    box('desk lamp arm',-6.482,-4.781,1.177,.302,.028,.03,'brass',.008)
    disc('desk lamp shade',-6.633,-4.781,1.049,.128,.135,'indigo',.069)
    disc('desk lamp',-6.633,-4.781,1.042,.102,.007,'light')
    disc('pencil cup',-6.37,-6.15,.736,.061,.131,'rust')
    for i in range(5):
        x = -6.37+.035*cos(tau*i/5)
        y = -6.15+.035*sin(tau*i/5)
        disc('pencil',x,y,.867,.007,.042+.012*i,covers[i])
    box('pin board',-6.125,desk_y,1.002,.05,1.872,.844,'oak',.016)
    box('pin board felt',-6.157,desk_y,1.037,.014,1.799,.774,'mist')
    for i,y in enumerate((-6.18,-5.8,-5.39,-4.93)):
        z = 1.19+.184*(i%2)
        box('drawing',-6.166,y,z,.004,.279,.332,'cream' if i%2 else 'white')
        for offset, h, r, c in [(-.038,.20,.065,covers[i]),(.064,.115,.037,'sun'),(0,.306,.013,'rust')]:
            o = C(-6.171,y+offset,z+h,r,.006,c,'Child collage')
            o.rotation_euler.y = pi/2
    box('upper shelf',-6.268,desk_y,1.92,.336,2.165,.04,'oak',.011)
    for j in range(3):
        for i in range(5+j):
            y = -6.467+.7*j+.077*i
            box('folio',-6.264,y,1.96,.229,.076,.241+.026*((i+2*j)%4),covers[(4*j+i)%10])

    # Low play rug leaves a level route between the door, study and bed.
    for i, (r, c) in enumerate([(1.35,'blue'),(1.268,'linen'),(1.234,'mist'),(1.198,'cream')]):
        lathe('Child rug',-10.14,-5.56,.004*i,[(r,r,0),(r,r,.004)],c,56)
    for i in range(16):
        a = tau*i/16
        disc('rug dots',-10.14+.997*cos(a),-5.56+.997*sin(a),.016,.042,.002,'rust' if i%4==0 else 'blue')
    # Flush drum fixtures with separate diffusers for the web light atlas.
    for x,y,r in [(-11.24,-3.28,.26),(-8.31,-5.18,.295),(-7.79,-2.24,.151)]:
        disc('shade',x,y,3.29,r,.11,'oak')
        disc('ceiling lamp',x,y,3.277,r-.028,.013,'light')


furnish_children()
del furnish_children
