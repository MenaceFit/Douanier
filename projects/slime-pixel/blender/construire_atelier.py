# Slime Pixel — cinq ateliers de slime 3D (Blender 5.3, module bpy, sans interface, sans téléchargement, modèles originaux).
# Produit dans public/assets/ :
#   fonds/atelier_{0..4}.jpg  bonbon · lagon · nuit fluo · or noir · noël
# La caméra est EXACTEMENT celle de Three.js (scene.js : position (0, 24.6, 11.2), cible (0, 0, 0), champ vertical 34°,
# 1080×1920) : le fond rendu ici s'affiche derrière la scène temps réel et tout tombe pile (plateau dessus = y 0).
# Repère : Three (x, y, z) -> Blender (x, -z, y).
# Usage :  python blender/construire_atelier.py [--apercu] [--seul 0|1|2|3|4]
# Installation : pip install bpy==5.3.1
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(os.path.dirname(ICI), 'public', 'assets')
for d in ('fonds',): os.makedirs(os.path.join(PUB, d), exist_ok=True)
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

def P(o, x, z, k=1.0, rz=0.0, y=None, rx=0.0, ry=0.0):
    """pose un objet sur la table : x, z en unités Three, k = échelle"""
    o.location = T(x, SOL if y is None else y, z); o.rotation_euler = (o.rotation_euler[0] + rx, o.rotation_euler[1] + ry, o.rotation_euler[2] + rz); o.scale = tuple(s * k for s in o.scale); return o

def plateau(c, bord, rough=0.12, metal=0.0):
    """plateau laqué (dessus à y 0) : coins très ronds, jonc brillant autour"""
    def dalle(nom, cote, h, y, m, r):
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = nom; o.scale = (cote, cote, h); bpy.ops.object.transform_apply(scale=True)
        bm = bmesh.new(); bm.from_mesh(o.data); ar = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h * 0.5]
        bmesh.ops.bevel(bm, geom=ar, offset=r, segments=16, affect='EDGES', profile=0.5); bm.to_mesh(o.data); bm.free()
        b = o.modifiers.new('b', 'BEVEL'); b.width = min(0.09, h * 0.4); b.segments = 5; b.limit_method = 'ANGLE'; o.data.materials.append(m)
        for f in o.data.polygons: f.use_smooth = True
        o.location = T(0, y, 0); return o
    dalle('plateau', 8.3, 0.5, -0.25, plastique('plateau', c, rough, 1.0) if not metal else mat('plateau', hexc(c), rough, metal, 1.0), 1.5)
    dalle('jonc', 8.62, 0.34, -0.36, mat('jonc', hexc(bord), 0.14, metal, 1.0), 1.65)

def marbre(nom, fond, veine, echelle=0.35, rough=0.1, metal_veine=0.0, larg=0.04):
    """marbre poli : veines = bruit très tordu"""
    m = mat(nom, hexc(fond), rough, coat=1.0); nt, n, l, p = noeuds(m); co = n.new('ShaderNodeTexCoord')
    a = n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = echelle; a.inputs['Detail'].default_value = 9; a.inputs['Distortion'].default_value = 1.4; l.new(co.outputs['Object'], a.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = 0.5 - larg; e[0].color = (0, 0, 0, 1); e[1].position = 0.5; e[1].color = (1, 1, 1, 1); x = e.new(0.5 + larg); x.color = (0, 0, 0, 1); l.new(a.outputs['Fac'], r.inputs['Fac'])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (*hexc(fond), 1); mix.inputs['B'].default_value = (*hexc(veine), 1); l.new(r.outputs['Color'], mix.inputs['Factor']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    if metal_veine: l.new(r.outputs['Color'], p.inputs['Metallic'])
    return m

def rayures(nom, c1, c2, n_=9.0, angle=0.6):
    m = plastique(nom, c1, 0.12, 1.0); nt, n, l, p = noeuds(m); co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, angle, 0); w = n.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = n_ / 6.2832 * 1.0
    l.new(co.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], w.inputs['Vector']); r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements; e[0].color = (*hexc(c1), 1); e[1].position = 0.5; e[1].color = (*hexc(c2), 1)
    l.new(w.outputs['Fac'], r.inputs['Fac']); l.new(r.outputs['Color'], p.inputs['Base Color']); return m

def spirale(nom, c1, c2, bras=4):
    """couleurs en tourbillon (sucette)"""
    m = plastique(nom, c1, 0.08, 1.0); nt, n, l, p = noeuds(m); co = n.new('ShaderNodeTexCoord'); g = n.new('ShaderNodeSeparateXYZ'); l.new(co.outputs['Object'], g.inputs['Vector'])
    at = n.new('ShaderNodeMath'); at.operation = 'ARCTAN2'; l.new(g.outputs['Y'], at.inputs[0]); l.new(g.outputs['X'], at.inputs[1]); lo = n.new('ShaderNodeVectorMath'); lo.operation = 'LENGTH'; l.new(co.outputs['Object'], lo.inputs[0])
    k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = bras; l.new(at.outputs['Value'], k.inputs[0]); s = n.new('ShaderNodeMath'); s.operation = 'MULTIPLY_ADD'; s.inputs[1].default_value = 7.0; l.new(lo.outputs['Value'], s.inputs[0]); l.new(k.outputs['Value'], s.inputs[2])
    si = n.new('ShaderNodeMath'); si.operation = 'SINE'; l.new(s.outputs['Value'], si.inputs[0]); r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements; e[0].color = (*hexc(c1), 1); e[1].position = 0.02; e[1].color = (*hexc(c2), 1)
    l.new(si.outputs['Value'], r.inputs['Fac']); l.new(r.outputs['Color'], p.inputs['Base Color']); return m

def sucette(c1, c2, r=1.0):
    d = sphere('sucette', r, spirale('spi' + c1 + c2, c1, c2), 1, 1, 0.28, 64); d.location = (0, 0, 0.3 * r)
    b = cylindre('baton', 0.09 * r, 3.2 * r, plastique('baton', '#ffffff', 0.3, 0.5), 24); b.rotation_euler = (math.pi / 2, 0, 0); b.location = (0, -2.3 * r, 0.2 * r); return grouper('sucette', [d, b])

def macaron(c, creme='#fff4e0', r=0.85):
    m = mat('mac' + c, hexc(c), 0.5, sss=0.3, coat=0.15); cr = mat('creme' + c, hexc(creme), 0.4, sss=0.3); o = []
    o.append(cylindre('creme', r * 0.92, r * 0.3, cr, 48)); o[0].location = (0, 0, r * 0.55)
    for z, s in ((r * 0.34, -1), (r * 0.74, 1)): q = sphere('coque', r, m, 1, 1, 0.42, 48); q.location = (0, 0, z); o.append(q)
    bosse(m, 0.05, 30); return grouper('macaron', o)

def pot_plein(c, c2, corps='#ffffff', r=1.25, h=1.5):
    """pot en plastique brillant plein de slime bombé qui déborde un peu"""
    v = tour('pot', [(0, 0), (r * 0.92, 0), (r, 0.12), (r, h), (r * 1.06, h + 0.05), (r * 1.06, h + 0.2), (r * 0.9, h + 0.22), (r * 0.88, h * 0.5), (0, h * 0.5)], plastique('corps' + corps, corps, 0.14, 1)); lisse(v, 1)
    g = sphere('gel', r * 0.95, slime('gel' + c, c, c2, 0.06), 1, 1, 0.5, 64); g.location = (0, 0, h + 0.1); b = g.modifiers.new('o', 'DISPLACE'); x = bpy.data.textures.new('ox' + c, 'CLOUDS'); x.noise_scale = 0.9; b.texture = x; b.strength = 0.22; return grouper('pot', [v, g])

def perle(r, m): o = sphere('perle', r, m, seg=48); o.location = (0, 0, r); return grouper('perle', [o])

def cadeau(l, c, ruban):
    b = boite('boite', l, l, l * 0.7, plastique('pap' + c, c, 0.22, 0.8), 0.06); b.location = (0, 0, l * 0.35); o = [b]; m = plastique('rub' + ruban, ruban, 0.18, 1)
    for sx, sy in ((1.02, 0.2), (0.2, 1.02)): q = boite('ruban', l * sx, l * sy, l * 0.72, m, 0.03); q.location = (0, 0, l * 0.355); o.append(q)
    for s in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=l * 0.2, minor_radius=l * 0.065, major_segments=40, minor_segments=14); q = bpy.context.object; q.scale = (1, 0.62, 1); q.rotation_euler = (0.9, 0, s * 0.8); q.location = (s * l * 0.19, 0, l * 0.8); q.data.materials.append(m); lisse(q, 0); o.append(q)
    n = sphere('noeud', l * 0.1, m, seg=24); n.location = (0, 0, l * 0.78); o.append(n); return grouper('cadeau', o)

def canne(h=3.0, r=0.2):
    cu = bpy.data.curves.new('canne', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True; s = cu.splines.new('POLY'); pts = [(0, i * h / 16) for i in range(17)] + [(0.55 - 0.55 * math.cos(a), h + 0.55 * math.sin(a)) for a in [i * math.pi / 14 for i in range(1, 16)]]
    s.points.add(len(pts) - 1)
    for i, (x, y) in enumerate(pts): s.points[i].co = (x, y, r, 1)
    o = bpy.data.objects.new('canne', cu); bpy.context.collection.objects.link(o); o.data.materials.append(rayures('canne', '#ffffff', '#e8112d', 26, 0.9)); return o

def sapin(n=120, L=3.4, graine=5):
    """branche de sapin : aiguilles autour d'une tige"""
    random.seed(graine); m = mat('sapin', hexc('#0f7a3a'), 0.45, coat=0.3); o = []; bm = bmesh.new()
    for i in range(n * 5):
        u = random.random(); a = random.random() * 6.283; lg = 0.62 * (1 - u * 0.5); d = Vector((1.0, math.cos(a) * 1.1, abs(math.sin(a)) * 0.9 + 0.1)).normalized(); b = Vector((u * L, 0, 0.18)); t = d.cross(Vector((0, 0, 1))).normalized() * 0.028; h = d.cross(t).normalized() * 0.028; e = b + d * lg
        v = [bm.verts.new(b + t), bm.verts.new(b - t), bm.verts.new(b + h), bm.verts.new(e)]
        for f in ((0, 1, 3), (1, 2, 3), (2, 0, 3)): bm.faces.new([v[k] for k in f])
    q = obj_mesh('aiguilles', bm); q.data.materials.append(m); return grouper('sapin', [q])

def flocon_neige(n, x0, x1, z0, z1, graine=2):
    random.seed(graine); m = mat('neige', (0.95, 0.97, 1.0), 0.6, sss=0.6)
    for i in range(n): r = 0.05 + random.random() ** 3 * 0.22; o = sphere('neige', r, m, 1, 1, 0.6, 16); o.location = T(x0 + random.random() * (x1 - x0), SOL + r * 0.3, z0 + random.random() * (z1 - z0))

def table(m):
    bpy.ops.mesh.primitive_plane_add(size=80); o = bpy.context.object; o.name = 'table'; o.location = T(0, SOL, 0); o.data.materials.append(m); return o

# ---------------------------------------------------------------- scène, caméra, lumière (alignées sur scene.js)
def camera():
    cd = bpy.data.cameras.new('cam'); cd.sensor_fit = 'VERTICAL'; cd.angle_y = math.radians(34); cd.clip_start = 0.1; cd.clip_end = 200
    c = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(c)
    c.location = T(0, 24.6, 11.2); d = T(0, 0, 0) - c.location; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = c; return c

def lumieres(monde, force_monde, soleil, couleur, aires):
    # le soleil a la même direction que la lumière du slime (gelee.js : L = (-0.42, 0.80, 0.43)) : les ombres s'accordent
    sd = bpy.data.lights.new('soleil', 'SUN'); sd.angle = math.radians(7); sd.energy = soleil; sd.color = couleur
    s = bpy.data.objects.new('soleil', sd); bpy.context.collection.objects.link(s); s.rotation_euler = (-T(-0.42, 0.80, 0.43)).to_track_quat('-Z', 'Y').to_euler()
    for nom, pos, e, col, taille in aires:
        ld = bpy.data.lights.new(nom, 'AREA'); ld.energy = e; ld.size = taille; ld.color = col
        o = bpy.data.objects.new(nom, ld); bpy.context.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 0)) - pos).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('monde'); w.use_nodes = True; bpy.context.scene.world = w; bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*hexc(monde), 1); bg.inputs['Strength'].default_value = force_monde

JOUR = lambda a=1.0: (('fenetre', T(-12, 14, -14), 1500 * a, (1.0, 0.96, 0.94), 7), ('contre', T(12, 9, -10), 700 * a, (0.85, 0.93, 1.0), 6))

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
    sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'Khronos PBR Neutral'   # couleurs franches (AgX les grisait)
    sc.render.image_settings.file_format = fichier
    if fichier == 'JPEG': sc.render.image_settings.quality = 93
    else: sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = chemin; bpy.ops.render.render(write_still=True); print('  ->', chemin)

# ---------------------------------------------------------------- les cinq ateliers
# Le slime occupe x ±4,1 et z ±4,1 ; l'image montre x ±4,7 au centre. Les objets vivent derrière (z −8 à −5,2) et devant
# (z 5 à 8) ; l'étagère (tout en haut) et le panneau du jeu (tout en bas) couvrent le reste.
def atelier(i):
    vider(); materiaux(); camera(); S = SOL
    if i == 0:      # BONBON
        lumieres('#ffd9ec', 0.62, 3.3, (1, 0.96, 0.95), JOUR()); table(marbre('table', '#ff7dbb', '#ffc4e2', 0.22)); plateau('#fff3fa', '#ff3f98')
        P(pot_plein('#ff2f8e', '#ffb3d9'), -3.6, -6.3); P(pot_plein('#7a4bff', '#c9b2ff', '#ffe3f2'), 3.9, -6.2, 0.95); P(macaron('#8ff0cf'), -1.3, -6.2, 0.95); P(macaron('#ffd35c', '#ff7dbb'), 0.6, -6.9, 1.0); P(macaron('#c9a0ff'), 1.7, -5.7, 0.7)
        P(sucette('#ff2f8e', '#ffffff'), -3.3, 5.9, 1.0, 0.5); P(sucette('#22c9ff', '#fff27a'), 3.7, 5.7, 0.95, -0.5); P(macaron('#ff9fce'), 1.0, 6.0, 0.8); P(macaron('#8fd6ff'), -0.6, 6.7, 0.85)
        vermicelles(70, -5.5, 5.5, 4.7, 9.5, 4); vermicelles(50, -5.5, 5.5, -9.5, -4.8, 8)
    elif i == 1:    # LAGON
        lumieres('#d5f6ff', 0.6, 3.3, (1, 0.98, 0.93), JOUR()); m = marbre('table', '#08b7c4', '#7ff2ea', 0.5, 0.05); bosse(m, 0.12, 1.6, 2); table(m); plateau('#f2ffff', '#ffb52e')
        nac = plastique('nacre', '#fff6f4', 0.08, 1); ros = plastique('perle_rose', '#ffb3cf', 0.08, 1); P(pot_plein('#00c2d6', '#b6fff4'), 3.7, -6.2); P(pot_plein('#ff7a59', '#ffd1b8', '#e3fbff'), -3.9, -6.1, 0.92)
        P(etoile(2.6, plastique('em', '#ff6f4d', 0.35, 0.4)), -0.9, -6.3, 1, 0.3); P(perle(0.5, nac), 1.2, -5.8); P(perle(0.34, ros), 0.6, -5.2); P(perle(0.62, ros), 1.7, -7.2)
        P(etoile(2.2, plastique('em2', '#ffc93c', 0.35, 0.4)), 3.6, 5.8, 1, 0.8); P(perle(0.55, nac), -3.2, 5.4); P(perle(0.4, ros), -2.3, 6.0); P(perle(0.3, nac), -3.9, 6.3); P(flaque('fl', 1.3, 0.9, 0.25, slime('flv', '#8a5bff', '#d9c8ff'), 3), 0.4, 6.3)
        random.seed(9); v = M['verre']
        for _ in range(26): r = 0.06 + random.random() * 0.16; z = random.choice((-1, 1)) * (4.8 + random.random() * 3); P(perle(r, random.choice((nac, ros, v))), random.uniform(-4.8, 4.8), z)
    elif i == 2:    # NUIT FLUO
        lumieres('#3a1a7a', 0.35, 0.6, (0.9, 0.7, 1), (('rose', T(-9, 7, -8), 1700, (1.0, 0.12, 0.55), 5), ('cyan', T(9, 7, -6), 1600, (0.05, 0.75, 1.0), 5), ('bas', T(0, 9, 14), 700, (0.6, 0.3, 1.0), 6)))
        table(marbre('table', '#160a38', '#3c1c86', 0.3, 0.08)); plateau('#1c0f3c', '#ff2fa8')
        for r, c in ((5.05, '#ff2fa8'), (5.45, '#1fd8ff')): n = neon('neon' + c, c, r, 0.07, 16); n.location = T(0, S + 0.12, 0)
        P(pot_plein('#2bff8f', '#c8ffe0', '#2a1650'), -3.7, -6.4); P(pot_plein('#ff2fa8', '#ffb3e0', '#2a1650'), 3.8, -6.4, 0.95); g = plastique('boule', '#6a2fff', 0.05, 1); P(perle(0.7, g), 0.3, -6.6); P(perle(0.45, plastique('b2', '#1fd8ff', 0.05, 1)), 1.4, -6.3); P(perle(0.4, plastique('b3', '#ffe52e', 0.05, 1)), -1.0, -6.1)
        P(etoile(2.0, plastique('ef', '#ffe52e', 0.2, 1)), -3.5, 6.3, 1, 0.3); P(perle(0.65, plastique('b4', '#ff2fa8', 0.05, 1)), 3.4, 6.2); P(perle(0.4, g), 2.3, 6.6); vermicelles(50, -5.5, 5.5, 5.4, 9, 21); vermicelles(34, -5.5, 5.5, -9, -5.6, 23)
    elif i == 3:    # OR NOIR
        lumieres('#ffe9c9', 0.42, 2.6, (1, 0.93, 0.82), JOUR(1.1)); table(marbre('table', '#0d0b10', '#ffc24a', 0.24, 0.06, 1, 0.014)); plateau('#17131c', '#ffb52e', 0.1)
        o = mat('or', hexc('#ffb52e'), 0.12, 1.0, 1.0); P(pot_plein('#ffb000', '#fff0b0', '#17131c'), -3.7, -6.2); P(pot_plein('#e01050', '#ff9cc0', '#17131c'), 3.8, -6.3, 0.95)
        for x, z, r in ((-1.3, -6.0, 0.55), (0.0, -6.8, 0.8), (1.3, -5.9, 0.42), (1.9, -7.0, 0.5), (3.6, 5.6, 0.75), (2.4, 6.2, 0.45), (-2.2, 6.1, 0.4), (4.3, 6.8, 0.4)): P(perle(r, o), x, z)
        P(etoile(2.4, o), -3.6, 5.9, 1, 0.4); P(perle(0.5, plastique('pb', '#fff6ea', 0.06, 1)), 0.2, 6.2)
        random.seed(4)
        for _ in range(60): q = perle(0.05 + random.random() * 0.07, o); P(q, random.uniform(-5, 5), random.choice((-1, 1)) * (4.8 + random.random() * 3.6))
    else:           # NOËL
        lumieres('#fff0e0', 0.55, 3.0, (1, 0.95, 0.88), JOUR()); table(marbre('table', '#c3112c', '#ff5a5a', 0.25, 0.12)); plateau('#fffaf2', '#0f8a43')
        P(cadeau(1.9, '#0f9a4b', '#ffd23c'), -3.6, -6.3, 1, 0.35); P(cadeau(1.6, '#ffffff', '#e8112d'), 3.7, -6.2, 1, -0.4); P(sapin(130, 3.2, 3), -2.4, -5.9, 1, 0.25); P(sapin(130, 3.0, 6), 3.0, -6.8, 1, 2.7)
        rg = plastique('br', '#f01838', 0.04, 1); do = mat('bo', hexc('#ffb52e'), 0.1, 1.0, 1.0); P(perle(0.65, rg), 0.1, -6.0); P(perle(0.5, do), 1.2, -6.4); P(perle(0.45, plastique('bv', '#12b45a', 0.04, 1)), -0.9, -6.6)
        P(canne(2.3), -3.8, 7.6, 1, -0.35); P(canne(2.0), 3.6, 7.4, 1, 0.3); P(sapin(130, 3.0, 9), -1.8, 6.2, 1, 0.1); P(perle(0.6, do), 1.7, 5.8); P(perle(0.45, rg), 0.9, 6.7); flocon_neige(150, -5.5, 5.5, 4.7, 9.5, 3); flocon_neige(110, -5.5, 5.5, -9, -4.8, 7)
    rendu(os.path.join(PUB, 'fonds', f'atelier_{i}.jpg'), samples=64)

if __name__ == '__main__':
    for k in '01234':
        if SEUL in (None, k): atelier(int(k))
