# Slime Pixel — ateliers de slime 3D (Blender 5.3, module bpy, sans interface, sans téléchargement, modèles originaux).
# Produit dans public/assets/ :
#   fonds/atelier_0.jpg  « bonbon » : table terrazzo rose, plateau lilas, pots de slime, billes de mousse, paillettes
#   fonds/atelier_1.jpg  « menthe » : table terrazzo menthe, plateau blanc, flacons d'activateur, flaques de slime
#   fonds/atelier_2.jpg  « nuit fluo » : table violet nuit, plateau noir laqué, néons rose et cyan, slimes fluo
#   ui/pot.png           pot de slime vu de dessus (fond transparent) pour l'étagère du haut
#   ui/etagere.jpg       étagère acrylique rose (bandeau du haut)
#   3d/saupoudreuse.glb  saupoudreuse à paillettes (à la révélation)
# La caméra est EXACTEMENT celle de Three.js (scene.js : position (0, 31, 21), cible (0, 0, 0.2), champ vertical 34°,
# 1080×1920) : le fond rendu ici s'affiche derrière la scène temps réel et tout tombe pile (plateau dessus = y 0).
# Repère : Three (x, y, z) -> Blender (x, -z, y).
# Usage :  python blender/construire_atelier.py [--apercu] [--seul 0|1|2|ui|glb]
# Installation : pip install bpy==5.3.1
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(os.path.dirname(ICI), 'public', 'assets')
for d in ('fonds', 'ui', '3d'): os.makedirs(os.path.join(PUB, d), exist_ok=True)
APERCU = '--apercu' in sys.argv
SEUL = sys.argv[sys.argv.index('--seul') + 1] if '--seul' in sys.argv else None

def T(x, y, z): return Vector((x, -z, y))          # point Three -> Blender
SOL = -0.62                                          # dessus du plan de travail (Three y)

# ---------------------------------------------------------------- outils
def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.objects, bpy.data.lights, bpy.data.cameras, bpy.data.worlds): pass

def mat(nom, couleur, rough=0.5, metal=0.0, coat=0.0, sss=0.0, transmission=0.0, ior=1.45):
    m = bpy.data.materials.new(nom); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*couleur, 1)
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (0.4, 0.15, 0.08)
    if transmission: p.inputs['Transmission Weight'].default_value = transmission; p.inputs['IOR'].default_value = ior
    return m

def hexc(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)   # sRGB -> linéaire

def noeuds(m):
    nt = m.node_tree; return nt, nt.nodes, nt.links, nt.nodes['Principled BSDF']

def bosse(m, force=0.15, echelle=40.0, detail=6.0):
    nt, n, l, p = noeuds(m)
    tx = n.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = echelle; tx.inputs['Detail'].default_value = detail
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = force
    l.new(tx.outputs['Fac'], b.inputs['Height']); l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m

def bois(nom, clair, fonce, echelle=6.0, rough=0.45, coat=0.25, axe='y'):
    """bois : fibres = bruit très étiré dans l'axe Y, plus de grandes nuances ; `echelle` règle la finesse des fibres"""
    m = mat(nom, clair, rough, coat=coat); nt, n, l, p = noeuds(m)
    co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (echelle * 0.5, echelle * 0.025, echelle * 0.5) if axe == 'y' else (echelle * 0.025, echelle * 0.5, echelle * 0.5)
    fib = n.new('ShaderNodeTexNoise'); fib.inputs['Scale'].default_value = 3.0; fib.inputs['Detail'].default_value = 10; fib.inputs['Roughness'].default_value = 0.62
    l.new(co.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], fib.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.35; r.color_ramp.elements[0].color = (*fonce, 1)
    r.color_ramp.elements[1].position = 0.68; r.color_ramp.elements[1].color = (*clair, 1)
    l.new(fib.outputs['Fac'], r.inputs['Fac'])
    gros = n.new('ShaderNodeTexNoise'); gros.inputs['Scale'].default_value = 0.25; gros.inputs['Detail'].default_value = 2
    l.new(co.outputs['Object'], gros.inputs['Vector'])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 0.35
    l.new(r.outputs['Color'], mix.inputs['A']); l.new(gros.outputs['Color'], mix.inputs['B']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.06; l.new(fib.outputs['Fac'], b.inputs['Height']); l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m

def lisse(o, niv=2):
    for f in o.data.polygons: f.use_smooth = True
    if niv: s = o.modifiers.new('sub', 'SUBSURF'); s.levels = niv; s.render_levels = niv
    return o

def poser(o, x, y, z, rz=0.0, k=1.0):
    k *= 1.3; x = x * 0.93 if abs(x) > 5 else x
    o.location = T(x, y, z); o.rotation_euler[2] += rz; o.scale = (o.scale[0] * k, o.scale[1] * k, o.scale[2] * k); return o

def obj_mesh(nom, bm):
    me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(nom, me); bpy.context.collection.objects.link(o); return o

def sphere(nom, r, m, sx=1, sy=1, sz=1, seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r); o = bpy.context.object; o.name = nom
    o.scale = (sx, sy, sz); o.data.materials.append(m); lisse(o, 0); return o

def cylindre(nom, r, h, m, seg=48, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=h)
    else: bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r2, depth=h)
    o = bpy.context.object; o.name = nom; o.data.materials.append(m); return o

def boite(nom, sx, sy, sz, m, biseau=0.05):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = nom; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(m)
    if biseau: b = o.modifiers.new('b', 'BEVEL'); b.width = biseau; b.segments = 4; b.limit_method = 'NONE'
    for f in o.data.polygons: f.use_smooth = True
    return o

def tour(nom, profil, m, seg=64):
    """objet de révolution autour de Z à partir d'un profil [(rayon, hauteur), ...]"""
    bm = bmesh.new(); anneaux = []
    for i in range(seg):
        a = 2 * math.pi * i / seg; anneaux.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profil])
    for i in range(seg):
        A, B = anneaux[i], anneaux[(i + 1) % seg]
        for j in range(len(profil) - 1):
            try: bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    o = obj_mesh(nom, bm); o.data.materials.append(m); bpy.context.view_layer.objects.active = o
    for f in o.data.polygons: f.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return o

def grouper(nom, objets):
    e = bpy.data.objects.new(nom, None); bpy.context.collection.objects.link(e)
    for o in objets: o.parent = e
    return e


# ---------------------------------------------------------------- matières
M = {}
def slime(nom, c1, c2=None, rough=0.12):
    """gelée brillante translucide ; avec c2 : marbrée (deux couleurs tournées l'une dans l'autre)"""
    m = mat(nom, hexc(c1), rough, coat=1.0, sss=0.6, transmission=0.25, ior=1.36); nt, n, l, p = noeuds(m)
    p.inputs['Subsurface Radius'].default_value = (0.6, 0.5, 0.5); p.inputs['Coat Roughness'].default_value = 0.04
    if c2:
        co = n.new('ShaderNodeTexCoord'); w = n.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.inputs['Scale'].default_value = 1.1; w.inputs['Distortion'].default_value = 3.2; w.inputs['Detail'].default_value = 1.5; w.inputs['Detail Roughness'].default_value = 0.4
        l.new(co.outputs['Object'], w.inputs['Vector'])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.32; r.color_ramp.elements[0].color = (*hexc(c1), 1)
        r.color_ramp.elements[1].position = 0.7; r.color_ramp.elements[1].color = (*hexc(c2), 1)
        l.new(w.outputs['Fac'], r.inputs['Fac']); l.new(r.outputs['Color'], p.inputs['Base Color']); l.new(r.outputs['Color'], p.inputs['Subsurface Radius'])
        p.inputs['Subsurface Radius'].default_value = (0.6, 0.5, 0.5)
    return m

def plastique(nom, c, rough=0.18, coat=0.6): return mat(nom, hexc(c), rough, coat=coat)

def paillettes_mat(nom, c, echelle=260.0):
    """paillettes : métal coloré, facettes (Voronoi) qui accrochent la lumière une à une"""
    m = mat(nom, hexc(c), 0.22, metal=1.0); nt, n, l, p = noeuds(m)
    v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = echelle
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.9
    l.new(v.outputs['Color'], b.inputs['Height']); l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m

def terrazzo(nom, fond, eclats, echelle=1.3):
    """table terrazzo : fond pastel semé d'éclats de couleur (Voronoi), vernie"""
    m = mat(nom, hexc(fond), 0.25, coat=0.7); nt, n, l, p = noeuds(m)
    co = n.new('ShaderNodeTexCoord'); v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = echelle; v.inputs['Randomness'].default_value = 1.0
    l.new(co.outputs['Object'], v.inputs['Vector'])
    # éclat si la distance au germe est petite ; sa couleur dépend du germe
    seuil = n.new('ShaderNodeMath'); seuil.operation = 'LESS_THAN'; seuil.inputs[1].default_value = 0.16; l.new(v.outputs['Distance'], seuil.inputs[0])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; els = r.color_ramp.elements
    els[0].color = (*hexc(eclats[0]), 1)
    for k, c in enumerate(eclats[1:], 1):
        e = els.new(k / len(eclats)) if k > 1 else els[1]; e.position = k / len(eclats); e.color = (*hexc(c), 1)
    sep = n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'], sep.inputs['Color']); l.new(sep.outputs['Red'], r.inputs['Fac'])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (*hexc(fond), 1)
    l.new(seuil.outputs['Value'], mix.inputs['Factor']); l.new(r.outputs['Color'], mix.inputs['B']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    return m

def materiaux():
    M['verre'] = mat('verre', hexc('#ffffff'), 0.02, transmission=1.0, ior=1.5)
    M['blanc'] = plastique('blanc', '#f7f3fb', 0.25, 0.4)
    M['etoile'] = plastique('etoile', '#ffd84f', 0.12, 1.0)
    M['mousse'] = [mat('mousse_' + c, hexc(c), 0.45, sss=0.2) for c in ('#ff7eb6', '#7fd6ff', '#9dffb0', '#ffe37a', '#c69bff', '#ffffff')]
    M['vermicelles'] = [plastique('verm_' + c, c, 0.2, 0.8) for c in ('#ff5fa2', '#4fe3c1', '#ffd84f', '#6fc8ff', '#b36bff', '#ffffff')]
    M['paillettes_rose'] = paillettes_mat('paillettes_rose', '#ff6fb8'); M['paillettes_or'] = paillettes_mat('paillettes_or', '#ffcc55')
    M['paillettes_bleu'] = paillettes_mat('paillettes_bleu', '#7cc7ff')

# ---------------------------------------------------------------- objets (taille en unités Three : la photo fait 7,4)
def pot(r, h, couleur, couleur2=None, couvercle='#ff8cc6', ouvert=True):
    """pot de slime en verre épais, rempli d'une gelée bombée ; le couvercle est posé à côté"""
    verre = tour('pot', [(0, 0), (r * 0.94, 0), (r, 0.08), (r, h), (r * 0.9, h), (r * 0.9, 0.12), (0, 0.12)], M['verre']); lisse(verre, 1)
    gel = tour('gelee', [(0, 0.12), (r * 0.89, 0.12), (r * 0.89, h * 0.78), (r * 0.7, h * 0.9), (r * 0.35, h * 0.97), (0, h * 0.99)], slime('slime_' + couleur, couleur, couleur2)); lisse(gel, 1)
    obj = [verre, gel]
    if not ouvert:
        cv = tour('couvercle', [(0, h), (r * 1.04, h), (r * 1.06, h + 0.06), (r * 1.06, h + 0.36), (r * 0.98, h + 0.42), (0, h + 0.42)], plastique('couv_' + couvercle, couvercle, 0.2, 0.8)); lisse(cv, 1); obj.append(cv)
    return grouper('pot', obj)

def couvercle(r, c):
    cv = tour('couvercle', [(0, 0), (r * 1.06, 0), (r * 1.06, 0.36), (r * 0.98, 0.42), (0, 0.42)], plastique('couv_' + c, c, 0.2, 0.8)); lisse(cv, 1); return cv

def flaque(nom, rx, rz, h, m, graine=1):
    """flaque de slime : sphère aplatie, bord ondulé (Displace), très lisse"""
    o = sphere(nom, 1.0, m, rx, rz, h, 64)
    tx = bpy.data.textures.new('ondes' + str(graine), 'CLOUDS'); tx.noise_scale = 0.55; tx.noise_depth = 1
    d = o.modifiers.new('ondes', 'DISPLACE'); d.texture = tx; d.strength = 0.18; d.mid_level = 0.5
    o.data.materials.clear(); o.data.materials.append(m); lisse(o, 1); return o

def billes_mousse(n=70, r=1.7, graine=3):
    """bol de billes de mousse multicolores"""
    random.seed(graine); b = tour('bol', [(0, 0), (r * 0.55, 0), (r * 0.62, 0.05), (r * 0.95, 0.85), (r, 1.05), (r * 0.93, 1.05), (r * 0.88, 0.88), (r * 0.5, 0.1), (0, 0.1)], plastique('bol', '#ffffff', 0.12, 1)); lisse(b, 1)
    obj = [b]
    for i in range(n):
        a = random.random() * 6.283; d = math.sqrt(random.random()) * r * 0.78; z = 0.55 + random.random() * 0.55 + (1 - d / r) * 0.15
        s = sphere('bille', 0.13 + random.random() * 0.05, random.choice(M['mousse']), seg=14); s.location = (math.cos(a) * d, math.sin(a) * d, z); obj.append(s)
    return grouper('billes', obj)

def flacon(c_etiquette='#7fd6ff'):
    """flacon d'activateur : corps blanc, bande colorée, bec verseur"""
    corps = tour('flacon', [(0, 0), (0.55, 0), (0.6, 0.06), (0.6, 2.0), (0.5, 2.25), (0.22, 2.4), (0.22, 2.55), (0, 2.55)], M['blanc']); lisse(corps, 1)
    bande = cylindre('etiquette', 0.612, 0.9, plastique('etiq_' + c_etiquette, c_etiquette, 0.3, 0.3)); bande.location = (0, 0, 1.05)
    bec = cylindre('bec', 0.2, 0.5, plastique('bec', '#ff5fa2', 0.2, 0.8), 32, 0.05); bec.location = (0, 0, 2.8)
    return grouper('flacon', [corps, bande, bec])

def tube_paillettes(m, h=1.3):
    v = tour('tube', [(0, 0), (0.36, 0), (0.38, 0.05), (0.38, h), (0, h)], M['verre']); lisse(v, 1)
    p = cylindre('paillettes', 0.33, h * 0.75, m, 32); p.location = (0, 0, h * 0.4)
    bouchon = cylindre('bouchon', 0.4, 0.3, plastique('bouchon', '#ffffff', 0.2, 0.8), 32); bouchon.location = (0, 0, h + 0.15)
    return grouper('tube', [v, p, bouchon])

def etoile(k=1.0, m=None):
    bm = bmesh.new(); pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5; r = 0.5 if i % 2 == 0 else 0.22
        pts.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)))
    f = bm.faces.new(pts); ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, 0.16))
    o = obj_mesh('etoile', bm); o.data.materials.append(m or M['etoile'])
    bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.05; bv.segments = 3; bv.limit_method = 'NONE'
    for p in o.data.polygons: p.use_smooth = True
    o.scale = (k, k, k); return o

def vermicelles(n, x0, x1, z0, z1, graine=4):
    """petits bâtonnets de sucre colorés éparpillés sur la table"""
    random.seed(graine)
    for i in range(n):
        o = cylindre('verm', 0.055, 0.32, random.choice(M['vermicelles']), 12)
        b = o.modifiers.new('b', 'BEVEL'); b.width = 0.05; b.segments = 3; b.limit_method = 'NONE'
        for p in o.data.polygons: p.use_smooth = True
        o.rotation_euler = (math.pi / 2, 0, random.random() * 6.283)
        o.location = T(x0 + random.random() * (x1 - x0), SOL + 0.055, z0 + random.random() * (z1 - z0))

def plateau(c, speck=None):
    """plateau de travail en plastique (dessus à y 0, comme dans scene.js) : coins très arrondis, petit rebord"""
    m = terrazzo('plateau', c, speck, 2.6) if speck else plastique('plateau', c, 0.2, 0.9)
    p = boite('plateau', 9.6, 9.6, 0.62, m, 0.3); p.location = T(0, -0.31, 0)
    rebord = boite('rebord', 9.7, 9.7, 0.14, plastique('rebord', c, 0.18, 1), 0.07); rebord.location = T(0, -0.06, 0)
    trou = boite('creux', 9.2, 9.2, 0.16, m, 0.06); trou.location = T(0, -0.045, 0)
    return p

def table(type_):
    bpy.ops.mesh.primitive_plane_add(size=80); o = bpy.context.object; o.name = 'table'; o.location = T(0, SOL, 0)
    if type_ == 'bonbon': m = terrazzo('table', '#ff9cc8', ['#ff4f9a', '#ffffff', '#9b6bff', '#ffd84f', '#57c7ff'], 2.2)
    elif type_ == 'menthe': m = terrazzo('table', '#7fe0c0', ['#1fae84', '#ffffff', '#ff6fb0', '#ffd84f', '#4fa8ff'], 2.2)
    else: m = terrazzo('table', '#21123d', ['#ff4fae', '#41e2ff', '#8a5cff', '#3a2460', '#ffffff'], 2.4)
    o.data.materials.append(m); return o

# ---------------------------------------------------------------- scène, caméra, lumière (alignées sur scene.js)
def camera():
    cd = bpy.data.cameras.new('cam'); cd.sensor_fit = 'VERTICAL'; cd.angle_y = math.radians(34); cd.clip_start = 0.1; cd.clip_end = 200
    c = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(c)
    c.location = T(0, 31, 21); d = T(0, 0, 0.2) - c.location; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = c; return c

def lumieres(ambiance):
    # même direction que le soleil de scene.js (-6, 16, 8) pour que les ombres temps réel collent
    nuit = ambiance == 'nuit'
    sd = bpy.data.lights.new('soleil', 'SUN'); sd.angle = math.radians(10)
    sd.energy = {'bonbon': 4.2, 'menthe': 4.2, 'nuit': 2.4}[ambiance]; sd.color = {'bonbon': (1, 0.95, 0.97), 'menthe': (0.97, 1, 0.98), 'nuit': (1, 0.85, 0.95)}[ambiance]
    s = bpy.data.objects.new('soleil', sd); bpy.context.collection.objects.link(s)
    s.rotation_euler = (-T(-6, 16, 8)).to_track_quat('-Z', 'Y').to_euler()
    lum = (('fenetre', T(-14, 22, 18), 1500, (1.0, 0.94, 0.98), 16), ('contre', T(10, 14, -16), 1100, (0.9, 0.95, 1.0), 12))
    if nuit: lum = (('rose', T(-13, 9, -6), 2400, (1.0, 0.3, 0.7), 8), ('cyan', T(13, 9, -4), 2200, (0.25, 0.85, 1.0), 8), ('face', T(0, 26, 20), 900, (0.85, 0.75, 1.0), 14))
    for nom, pos, e, col, taille in lum:
        ld = bpy.data.lights.new(nom, 'AREA'); ld.energy = e; ld.size = taille; ld.color = col
        o = bpy.data.objects.new(nom, ld); bpy.context.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 0)) - pos).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('monde'); w.use_nodes = True; bpy.context.scene.world = w
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (*({'bonbon': hexc('#ffe3f1'), 'menthe': hexc('#e3fff4'), 'nuit': hexc('#3a2466')}[ambiance]), 1)
    bg.inputs['Strength'].default_value = {'bonbon': 0.28, 'menthe': 0.28, 'nuit': 0.2}[ambiance]

def neon(nom, couleur, rayon, epais, force=12):
    bpy.ops.mesh.primitive_torus_add(major_radius=rayon, minor_radius=epais, major_segments=96, minor_segments=16); o = bpy.context.object; o.name = nom
    m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*hexc(couleur), 1); em.inputs['Strength'].default_value = force
    nt.links.new(em.outputs['Emission'], nt.nodes['Material Output'].inputs['Surface']); o.data.materials.append(m); return o

def rendu(chemin, l=1080, h=1920, samples=96, transparent=False, fichier='JPEG'):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = 16 if APERCU else samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8; sc.cycles.transmission_bounces = 8
    sc.render.resolution_x, sc.render.resolution_y = (l // 2, h // 2) if APERCU else (l, h); sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
    sc.render.image_settings.file_format = fichier
    if fichier == 'JPEG': sc.render.image_settings.quality = 90
    else: sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = chemin; bpy.ops.render.render(write_still=True); print('  ->', chemin)

# ---------------------------------------------------------------- les trois ateliers
# Zone libre autour du plateau (9,6 × 9,6 centré) : les objets vont sur les bords gauche / droite (x ±5,5 à ±7,5)
# et devant / derrière (z ±6 à ±10) ; le haut et le bas de l'écran sont couverts par l'interface.
def atelier(i):
    vider(); materiaux(); camera()
    if i == 0:
        lumieres('bonbon'); table('bonbon'); plateau('#a47cff')
        poser(pot(1.35, 1.9, '#ff5fa2', '#ffd0e8'), -5.6, SOL, -6.2); poser(couvercle(1.35, '#ff8cc6'), -3.0, SOL, -7.3)
        poser(pot(1.1, 1.5, '#8f6bff', '#d7c6ff'), -6.6, SOL, -2.8)
        poser(billes_mousse(80, 1.8, 3), 6.2, SOL, -6.0)
        poser(flaque('flaque', 1.5, 1.1, 0.28, slime('flaque_bleu', '#57c7ff', '#c9efff'), 1), 6.6, SOL + 0.05, -1.4, 0.4)
        poser(tube_paillettes(M['paillettes_rose']), 6.4, SOL, 2.6, 0, 1.2); poser(tube_paillettes(M['paillettes_or']), 7.3, SOL, 1.4, 0, 1.0)
        poser(etoile(1.1), -6.4, SOL + 0.02, 1.8, 0.3); poser(etoile(0.8), -5.7, SOL + 0.02, 4.0, 1.2); poser(etoile(0.9), 5.6, SOL + 0.02, 6.6, 2.0)
        poser(pot(1.2, 1.6, '#4fe3c1', '#e8fff8'), -6.0, SOL, 6.4); poser(flacon('#ff9ccb'), 6.9, SOL, 5.0, 0.6, 1.1)
        vermicelles(46, -7.8, 7.8, 5.4, 9.5, 4); vermicelles(30, -7.8, 7.8, -9.5, -5.2, 8)
    elif i == 1:
        lumieres('menthe'); table('menthe'); plateau('#ffffff', ['#ff6fb0', '#1fae84', '#ffd84f', '#4fa8ff'])
        poser(flacon('#7fd6ff'), -5.6, SOL, -6.4, 0.3, 1.25); poser(flacon('#ffe37a'), -3.6, SOL, -7.4, 1.0, 1.05)
        poser(pot(1.3, 1.8, '#ffe37a', '#fff6cc'), 6.0, SOL, -6.1); poser(couvercle(1.3, '#4fd1a8'), 3.4, SOL, -7.4)
        poser(flaque('flaque', 1.6, 1.2, 0.3, slime('flaque_rose', '#ff6fb0', '#ffd6ea'), 2), -6.6, SOL + 0.05, -1.6, 1.1)
        poser(billes_mousse(70, 1.6, 7), -6.2, SOL, 3.6)
        poser(pot(1.15, 1.5, '#ff7eb6', '#ffe0ef'), 6.6, SOL, 0.4); poser(tube_paillettes(M['paillettes_bleu']), 6.2, SOL, 3.4, 0, 1.2)
        poser(flaque('flaque2', 1.2, 0.9, 0.25, slime('flaque_violet', '#a77bff', '#e6dbff'), 3), 5.4, SOL + 0.05, 6.6, 0.3)
        poser(etoile(1.0), -5.4, SOL + 0.02, 6.6, 0.8); poser(etoile(0.75), 7.2, SOL + 0.02, -3.2, 2.5)
        vermicelles(40, -7.8, 7.8, 5.6, 9.5, 12); vermicelles(26, -7.8, 7.8, -9.5, -5.2, 15)
    else:
        lumieres('nuit'); table('nuit'); plateau('#140b24')
        n1 = neon('neon_rose', '#ff3fa6', 6.75, 0.07, 14); n1.location = T(0, SOL + 0.07, 0); n1.scale = (1.0, 1.0, 1.0)
        poser(pot(1.35, 1.9, '#39ff9e', '#c8ffe4'), -5.6, SOL, -6.2); poser(pot(1.1, 1.5, '#ff3fa6', '#ffc4e6'), -6.7, SOL, -2.8)
        poser(billes_mousse(70, 1.7, 11), 6.2, SOL, -6.0)
        poser(flaque('flaque', 1.5, 1.1, 0.28, slime('flaque_cyan', '#36e0ff', '#c6f7ff'), 4), 6.6, SOL + 0.05, -1.4, 0.7)
        poser(tube_paillettes(M['paillettes_rose']), 6.5, SOL, 2.6, 0, 1.2); poser(tube_paillettes(M['paillettes_bleu']), 7.3, SOL, 1.3, 0, 1.0)
        poser(pot(1.2, 1.6, '#ffe14f', '#fff6c2'), -6.0, SOL, 6.4); poser(flacon('#a77bff'), 6.9, SOL, 5.0, 0.6, 1.1)
        poser(etoile(1.0), -6.4, SOL + 0.02, 1.8, 0.3); poser(etoile(0.8), 5.6, SOL + 0.02, 6.8, 2.0)
        vermicelles(40, -7.8, 7.8, 5.4, 9.5, 21); vermicelles(26, -7.8, 7.8, -9.5, -5.2, 23)
    rendu(os.path.join(PUB, 'fonds', f'atelier_{i}.jpg'), samples=64)

def ui():
    # pot de slime vu de dessus (fond transparent) : bague rose, gelée marbrée (la photo se pose au centre)
    vider(); materiaux()
    p = pot(1.0, 1.0, '#ff8cc6', '#ffd6ea')
    bague = tour('bague', [(0.86, 0.98), (1.06, 0.98), (1.08, 1.12), (0.86, 1.12)], plastique('bague', '#ff5fa2', 0.15, 1)); lisse(bague, 1)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 2.3
    c = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(c); c.location = (0, 0, 10); bpy.context.scene.camera = c
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 3.4; sd.angle = math.radians(20); s = bpy.data.objects.new('s', sd); bpy.context.collection.objects.link(s); s.rotation_euler = (0.5, -0.35, 0)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    rendu(os.path.join(PUB, 'ui', 'pot.png'), 256, 256, 64, True, 'PNG')
    # étagère acrylique rose pailletée (bandeau du haut), vue de face
    vider(); materiaux()
    m = terrazzo('etagere', '#ff9ccb', ['#ffffff', '#ffd84f', '#b98cff', '#7fd6ff'], 3.5)
    p = boite('etagere', 20, 0.4, 4.2, m, 0.14)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 18; c = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(c)
    c.location = (0, -10, 0); c.rotation_euler = (math.pi / 2, 0, 0); bpy.context.scene.camera = c
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 4.2; s = bpy.data.objects.new('s', sd); bpy.context.collection.objects.link(s); s.rotation_euler = (1.25, 0.25, 0)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7
    rendu(os.path.join(PUB, 'ui', 'etagere.jpg'), 1080, 240, 48)

def saupoudreuse():
    v = tour('verre', [(0, 0), (0.42, 0), (0.46, 0.06), (0.44, 0.9), (0.4, 1.05), (0.0, 1.06)], M['verre']); lisse(v, 1)
    pm = mat('paillettes', hexc('#ff6fb8'), 0.25, metal=0.8)
    p = tour('paillettes', [(0, 0.05), (0.38, 0.05), (0.38, 0.6), (0, 0.65)], pm)
    capot = tour('capot', [(0, 1.45), (0.25, 1.42), (0.4, 1.3), (0.47, 1.05), (0.47, 0.92), (0.43, 0.9), (0, 0.9)], plastique('capot', '#ff8cc6', 0.2, 0.9)); lisse(capot, 1)
    return grouper('saupoudreuse', [v, p, capot])

def glb():
    vider(); materiaux(); s = saupoudreuse()
    bpy.ops.object.select_all(action='DESELECT')
    for o in [s] + list(s.children): o.select_set(True)
    chemin = os.path.join(PUB, '3d', 'saupoudreuse.glb')
    bpy.ops.export_scene.gltf(filepath=chemin, export_format='GLB', use_selection=True, export_apply=True); print('  ->', chemin)

if __name__ == '__main__':
    for k in ('0', '1', '2'):
        if SEUL in (None, k): atelier(int(k))
    if SEUL in (None, 'ui'): ui()
    if SEUL in (None, 'glb'): glb()
