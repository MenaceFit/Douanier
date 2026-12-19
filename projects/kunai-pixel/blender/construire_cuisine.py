# Kunai Pixel — cuisines 3D (Blender 5.3, module bpy, sans interface, sans téléchargement, modèles originaux).
# Produit dans public/assets/ :
#   fonds/cuisine_0.jpg  carrelage vert menthe, planche d'érable, tomates, basilic, citrons, petits couteaux, assiettes
#   fonds/cuisine_1.jpg  marbre blanc, planche de noyer, citrons, olives, romarin, ail, moulin à poivre
#   fonds/cuisine_2.jpg  table de bois chaud du soir, planche d'ardoise, poivrons, oignons, casserole de cuivre
#   ui/assiette.png      assiette vue de dessus (fond transparent) pour l'étagère du haut
#   ui/etagere.jpg       planche d'étagère (bandeau du haut)
#   3d/saliere.glb       salière (assaisonne la photo à la révélation)
# La caméra est EXACTEMENT celle de Three.js (scene.js : position (0, 31, 21), cible (0, 0, 0.2), champ vertical 34°,
# 1080×1920) : le fond rendu ici s'affiche derrière la scène temps réel et tout tombe pile (planche dessus = y 0).
# Repère : Three (x, y, z) -> Blender (x, -z, y).
# Usage :  python blender/construire_cuisine.py [--apercu] [--seul 0|1|2|ui|glb]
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

# ---------------------------------------------------------------- objets (taille en unités Three : la photo fait 7,4)
M = {}
def materiaux():
    M['tomate'] = bosse(mat('tomate', hexc('#e8291c'), 0.22, coat=0.6, sss=0.25), 0.03, 30)
    M['vert'] = mat('vert', hexc('#3f8f2a'), 0.45, coat=0.2, sss=0.2)
    M['basilic'] = mat('basilic', hexc('#2f8a2f'), 0.38, coat=0.35, sss=0.3)
    M['citron'] = bosse(mat('citron', hexc('#f6d32a'), 0.35, coat=0.3, sss=0.3), 0.12, 90)
    M['citron_chair'] = mat('citron_chair', hexc('#fbe98a'), 0.3, sss=0.6)
    M['blanc'] = mat('porcelaine', hexc('#f7f4ee'), 0.12, coat=0.8)
    M['bleu'] = mat('faience', hexc('#2e5f9e'), 0.15, coat=0.8)
    M['acier'] = mat('acier', hexc('#c9ced6'), 0.16, metal=1.0)
    M['manche'] = mat('manche', hexc('#1c1a1e'), 0.35, coat=0.4)
    M['manche_bois'] = bois('manche_bois', hexc('#8a5432'), hexc('#5b331c'), 10)
    M['ail'] = bosse(mat('ail', hexc('#efe6da'), 0.5, sss=0.3), 0.2, 12)
    M['olive'] = mat('olive', hexc('#4e5a1c'), 0.2, coat=0.7)
    M['olive_noire'] = mat('olive_noire', hexc('#24161f'), 0.18, coat=0.7)
    M['romarin'] = mat('romarin', hexc('#3e6b3a'), 0.55)
    M['poivre'] = bois('moulin', hexc('#6b3e24'), hexc('#3e2212'), 8, 0.35, 0.6)
    M['poivron_r'] = mat('poivron_r', hexc('#d81e1e'), 0.15, coat=0.8, sss=0.15)
    M['poivron_j'] = mat('poivron_j', hexc('#f4b51b'), 0.15, coat=0.8, sss=0.15)
    M['oignon'] = bosse(mat('oignon', hexc('#a35a2e'), 0.4, coat=0.3), 0.1, 6)
    M['cuivre'] = mat('cuivre', hexc('#d07a45'), 0.22, metal=1.0)
    M['sel'] = mat('sel', hexc('#ffffff'), 0.5, sss=0.4)
    M['verre'] = mat('verre', hexc('#ffffff'), 0.02, transmission=1.0, ior=1.5)

def tomate(k=1.0):
    t = sphere('tomate', 0.75 * k, M['tomate'], 1, 1, 0.82)
    bm = bmesh.new(); n = 5
    c = bm.verts.new((0, 0, 0)); pts = []
    for i in range(n * 2):
        a = 2 * math.pi * i / (n * 2); r = (0.55 if i % 2 == 0 else 0.12) * k
        pts.append(bm.verts.new((r * math.cos(a), r * math.sin(a), 0)))
    for i in range(n * 2): bm.faces.new((c, pts[i], pts[(i + 1) % (n * 2)]))
    cal = obj_mesh('calice', bm); cal.data.materials.append(M['vert']); cal.location.z = 0.6 * k
    s = cal.modifiers.new('e', 'SOLIDIFY'); s.thickness = 0.04 * k
    tige = cylindre('tige', 0.06 * k, 0.28 * k, M['vert'], 12); tige.location.z = 0.72 * k; tige.rotation_euler.x = 0.3
    return grouper('tomate', [t, cal, tige])

def feuille(m, l=0.9, w=0.42):
    f = sphere('feuille', 1, m, l / 2, w / 2, 0.05, 24)
    bm_mod = f.modifiers.new('pli', 'SIMPLE_DEFORM'); bm_mod.deform_method = 'BEND'; bm_mod.angle = 0.6; bm_mod.deform_axis = 'Y'
    return f

def basilic(n=6, graine=3):
    rnd = random.Random(graine); fs = []
    for i in range(n):
        f = feuille(M['basilic'], 0.8 + rnd.random() * 0.4, 0.42); a = 2 * math.pi * i / n + rnd.random() * 0.4
        f.location = (math.cos(a) * 0.38, math.sin(a) * 0.38, 0.05 + rnd.random() * 0.12); f.rotation_euler = (rnd.random() * 0.3, -0.25, a); fs.append(f)
    return grouper('basilic', fs)

def citron(k=1.0, moitie=False):
    c = sphere('citron', 0.62 * k, M['citron'], 1.25, 1, 0.95)
    bouts = []
    for s in (-1, 1):
        b = sphere('bout', 0.16 * k, M['citron'], 1, 1, 1, 16); b.location.x = s * 0.74 * k; bouts.append(b)
    objs = [c] + bouts
    if moitie:
        c.scale = (1, 1, 0.5); c.location.z = 0
        for b in bouts: bpy.data.objects.remove(b)
        ch = cylindre('chair', 0.6 * k, 0.03, M['citron_chair'], 48); ch.scale.x = 1.2; ch.location.z = 0.01; objs = [c, ch]
    return grouper('citron', objs)

def bol(r, h, m, contenu=None):
    prof = [(0.0, 0.0), (r * 0.55, 0.0), (r * 0.62, 0.05), (r * 0.95, h * 0.6), (r, h), (r * 0.93, h), (r * 0.88, h * 0.62), (r * 0.5, 0.1), (0.0, 0.1)]
    b = tour('bol', prof, m); lisse(b, 1); return b

def assiette(r=1.6, m=None):
    prof = [(0, 0), (r * 0.55, 0), (r * 0.6, 0.03), (r * 0.66, 0.08), (r * 0.98, 0.17), (r, 0.2), (r * 0.96, 0.2), (r * 0.65, 0.12), (r * 0.6, 0.1), (0, 0.1)]
    a = tour('assiette', prof, m or M['blanc']); lisse(a, 1); return a

def couteau(longueur=3.2, large=0.42, bois_manche=False):
    """petit couteau de cuisine : lame (profil extrudé fin) + manche + rivets"""
    bm = bmesh.new(); L = longueur * 0.6
    prof = [(0, 0), (L * 0.15, large * 0.5), (L * 0.75, large * 0.42), (L, 0.02), (L * 0.98, -0.02), (0, -large * 0.08)]
    vs = [bm.verts.new((x, y, 0)) for x, y in prof]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, 0.035), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    lame = obj_mesh('lame', bm); lame.data.materials.append(M['acier']); bv = lame.modifiers.new('b', 'BEVEL'); bv.width = 0.012; bv.segments = 2
    man = boite('manche', longueur * 0.4, large * 0.42, 0.18, M['manche_bois'] if bois_manche else M['manche'], 0.07); man.location = (-longueur * 0.2, large * 0.12, 0.06)
    rivets = []
    for i in (-1, 0, 1):
        rv = cylindre('rivet', 0.035, 0.2, M['acier'], 12); rv.location = (-longueur * 0.2 + i * longueur * 0.11, large * 0.12, 0.06); rivets.append(rv)
    return grouper('couteau', [lame, man] + rivets)

def ail():
    g = sphere('ail', 0.5, M['ail'], 1, 1, 0.85); bout = cylindre('pointe', 0.12, 0.35, M['ail'], 16, 0.02); bout.location.z = 0.5
    return grouper('ail', [g, bout])

def moulin():
    prof = [(0, 0), (0.42, 0), (0.45, 0.1), (0.36, 0.5), (0.3, 1.2), (0.38, 1.6), (0.42, 1.75), (0.3, 1.95), (0.12, 2.05), (0.0, 2.08)]
    o = tour('moulin', prof, M['poivre']); lisse(o, 1)
    bou = sphere('bouton', 0.12, M['acier'], 1, 1, 0.8, 16); bou.location.z = 2.08
    return grouper('moulin', [o, bou])

def olives(n=7, graine=5):
    rnd = random.Random(graine); os_ = []
    for i in range(n):
        o = sphere('olive', 0.22, M['olive'] if i % 3 else M['olive_noire'], 1.3, 1, 1, 24)
        a = rnd.random() * 6.28; d = rnd.random() * 0.35
        o.location = (math.cos(a) * d, math.sin(a) * d, 0.28 + rnd.random() * 0.12); o.rotation_euler.z = rnd.random() * 3; os_.append(o)
    return grouper('olives', os_)

def romarin(graine=7):
    rnd = random.Random(graine); objs = [cylindre('tige', 0.03, 2.4, M['manche_bois'], 8)]; objs[0].rotation_euler.y = math.pi / 2
    for i in range(34):
        a = cylindre('aiguille', 0.025, 0.32, M['romarin'], 6); x = -1.1 + i * 0.065
        a.location = (x, 0.12 * (1 if i % 2 else -1), 0.02); a.rotation_euler = (0, math.pi / 2, (0.7 if i % 2 else -0.7) + rnd.random() * 0.2); objs.append(a)
    return grouper('romarin', objs)

def poivron(m):
    corps = sphere('poivron', 0.75, m, 1, 1, 1.05)
    d = corps.modifiers.new('lobes', 'DISPLACE'); tx = bpy.data.textures.new('lobes', 'WOOD'); tx.wood_type = 'RINGS'; tx.noise_basis_2 = 'SIN'; tx.turbulence = 0; tx.noise_scale = 0.4
    d.texture = tx; d.strength = 0.08; d.texture_coords = 'OBJECT'
    tige = cylindre('tige', 0.08, 0.4, M['vert'], 12); tige.location.z = 0.85
    return grouper('poivron', [corps, tige])

def oignon():
    o = sphere('oignon', 0.65, M['oignon'], 1, 1, 0.9); p = cylindre('pointe', 0.14, 0.4, M['oignon'], 16, 0.02); p.location.z = 0.7
    return grouper('oignon', [o, p])

def casserole():
    prof = [(0, 0), (1.3, 0), (1.42, 0.08), (1.5, 0.9), (1.56, 0.95), (1.5, 0.98), (1.42, 0.92), (1.35, 0.12), (0, 0.12)]
    c = tour('casserole', prof, M['cuivre']); lisse(c, 1)
    q = boite('queue', 2.6, 0.34, 0.12, M['cuivre'], 0.06); q.location = (2.7, 0, 0.82); q.rotation_euler.y = -0.12
    return grouper('casserole', [c, q])

def saliere():
    prof = [(0, 0), (0.42, 0), (0.46, 0.06), (0.44, 0.9), (0.4, 1.05), (0.0, 1.06)]
    v = tour('verre', prof, M['verre']); lisse(v, 1)
    sel = tour('sel', [(0, 0.05), (0.38, 0.05), (0.38, 0.55), (0, 0.6)], M['sel'])
    capot = tour('capot', [(0, 1.45), (0.25, 1.42), (0.4, 1.3), (0.47, 1.05), (0.47, 0.92), (0.43, 0.9), (0, 0.9)], M['acier']); lisse(capot, 1)
    return grouper('saliere', [v, sel, capot])

def planche(type_):
    if type_ == 'erable': m = bois('planche', hexc('#e4b57c'), hexc('#b97c45'), 4.5)
    elif type_ == 'noyer': m = bois('planche', hexc('#8a5a39'), hexc('#4f2f1b'), 4.5)
    else: m = bosse(mat('ardoise', hexc('#474d53'), 0.7), 0.35, 14)
    p = boite('planche', 9.6, 9.6, 0.62, m, 0.24); p.location = T(0, -0.31, 0)
    # rigole à jus (anneau en creux)
    if type_ != 'ardoise':
        r = boite('rigole', 8.55, 8.55, 0.02, bois('rigole', hexc('#9c6a3c') if type_ == 'erable' else hexc('#3e2413'), hexc('#7a4e2a'), 4.5), 0.3)
        r.location = T(0, 0.003, 0)
        r2 = boite('rigole_int', 8.15, 8.15, 0.024, m, 0.25); r2.location = T(0, 0.004, 0)
    return p

def plan_de_travail(type_):
    bpy.ops.mesh.primitive_plane_add(size=80); o = bpy.context.object; o.name = 'plan'; o.location = T(0, SOL, 0)
    if type_ == 'carrelage':
        m = mat('carrelage', hexc('#5fb898'), 0.16, coat=0.7); nt, n, l, p = noeuds(m)
        co = n.new('ShaderNodeTexCoord'); br = n.new('ShaderNodeTexBrick')
        br.offset = 0.0; br.squash_frequency = 1
        br.inputs['Scale'].default_value = 1.0 / 3.4; br.inputs['Mortar Size'].default_value = 0.045; br.inputs['Brick Width'].default_value = 1.0; br.inputs['Row Height'].default_value = 1.0
        br.inputs['Color1'].default_value = (*hexc('#4fae8c'), 1); br.inputs['Color2'].default_value = (*hexc('#5cbb98'), 1); br.inputs['Mortar'].default_value = (*hexc('#e3ece4'), 1)
        l.new(co.outputs['Object'], br.inputs['Vector']); l.new(br.outputs['Color'], p.inputs['Base Color'])
        b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.5; b.invert = True; l.new(br.outputs['Fac'], b.inputs['Height']); l.new(b.outputs['Normal'], p.inputs['Normal'])
    elif type_ == 'marbre':
        m = mat('marbre', hexc('#f2f0ec'), 0.12, coat=0.9); nt, n, l, p = noeuds(m)
        co = n.new('ShaderNodeTexCoord'); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 0.18; no.inputs['Detail'].default_value = 12; no.inputs['Distortion'].default_value = 3
        w = n.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 0.35; w.inputs['Distortion'].default_value = 12; w.inputs['Detail'].default_value = 8
        l.new(co.outputs['Object'], no.inputs['Vector']); l.new(no.outputs['Color'], w.inputs['Vector'])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.0; r.color_ramp.elements[0].color = (*hexc('#7d7f8c'), 1)
        r.color_ramp.elements[1].position = 0.2; r.color_ramp.elements[1].color = (*hexc('#f4f2ee'), 1)
        l.new(w.outputs['Fac'], r.inputs['Fac']); l.new(r.outputs['Color'], p.inputs['Base Color'])
    else:
        m = bois('table', hexc('#a8703e'), hexc('#6d4222'), 2.2, 0.5, 0.3); nt, n, l, p = noeuds(m)
        # lames de bois : joints sombres tous les 3,2
        co = n.new('ShaderNodeTexCoord'); br = n.new('ShaderNodeTexBrick'); br.offset = 0.5; br.inputs['Scale'].default_value = 1 / 12.0
        br.inputs['Brick Width'].default_value = 0.27; br.inputs['Row Height'].default_value = 3.0; br.inputs['Mortar Size'].default_value = 0.004
        l.new(co.outputs['Object'], br.inputs['Vector'])
        mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['B'].default_value = (*hexc('#2a170b'), 1)
        l.new(br.outputs['Fac'], mix.inputs['Factor']); l.new(p.inputs['Base Color'].links[0].from_socket, mix.inputs['A']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    o.data.materials.append(m); return o

# ---------------------------------------------------------------- scène, caméra, lumière (alignées sur scene.js)
def camera():
    cd = bpy.data.cameras.new('cam'); cd.sensor_fit = 'VERTICAL'; cd.angle_y = math.radians(34); cd.clip_start = 0.1; cd.clip_end = 200
    c = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(c)
    c.location = T(0, 31, 21); d = T(0, 0, 0.2) - c.location; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = c; return c

def lumieres(ambiance):
    # même direction que le soleil de scene.js (-6, 16, 8) pour que les ombres temps réel collent
    sd = bpy.data.lights.new('soleil', 'SUN'); sd.angle = math.radians(9)
    sd.energy = {'jour': 6.5, 'marbre': 6.0, 'soir': 4.0}[ambiance]; sd.color = {'jour': (1, 0.96, 0.9), 'marbre': (1, 0.97, 0.93), 'soir': (1, 0.8, 0.58)}[ambiance]
    s = bpy.data.objects.new('soleil', sd); bpy.context.collection.objects.link(s)
    s.rotation_euler = (-T(-6, 16, 8)).to_track_quat('-Z', 'Y').to_euler()
    # grande fenêtre douce de face-gauche + contre-jour
    for nom, pos, e, col, taille in (('fenetre', T(-14, 22, 18), 2600, (0.92, 0.96, 1.0), 16), ('contre', T(10, 14, -16), 1400, (1, 0.9, 0.8), 12)):
        ld = bpy.data.lights.new(nom, 'AREA'); ld.energy = e * (0.55 if ambiance == 'soir' else 1); ld.size = taille; ld.color = col if ambiance != 'soir' else (1, 0.72, 0.48)
        o = bpy.data.objects.new(nom, ld); bpy.context.collection.objects.link(o); o.location = pos; o.rotation_euler = (Vector((0, 0, 0)) - pos).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('monde'); w.use_nodes = True; bpy.context.scene.world = w
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (*({'jour': hexc('#cfe6ff'), 'marbre': hexc('#f1ece4'), 'soir': hexc('#5a4a66')}[ambiance]), 1)
    bg.inputs['Strength'].default_value = {'jour': 0.35, 'marbre': 0.4, 'soir': 0.22}[ambiance]

def rendu(chemin, l=1080, h=1920, samples=96, transparent=False, fichier='JPEG'):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = 16 if APERCU else samples; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = (l // 2, h // 2) if APERCU else (l, h); sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
    sc.render.image_settings.file_format = fichier
    if fichier == 'JPEG': sc.render.image_settings.quality = 90
    else: sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = chemin; bpy.ops.render.render(write_still=True); print('  ->', chemin)

# ---------------------------------------------------------------- les trois cuisines
# Zone libre autour de la planche (9,6 × 9,6 centrée) : les objets vont sur les bords gauche / droite (x ±5,5 à ±7)
# et devant / derrière (z ±6 à ±10) ; le haut et le bas de l'écran sont couverts par l'interface.
def cuisine(i):
    vider(); materiaux(); camera()
    if i == 0:
        lumieres('jour'); plan_de_travail('carrelage'); planche('erable')
        poser(tomate(1.6), -5.2, SOL + 0.95, -6.0, 0.4); poser(tomate(1.3), -2.9, SOL + 0.78, -6.9, 1.1); poser(tomate(0.9), -6.5, SOL + 0.55, -3.9, 2)
        poser(basilic(7, 2), -6.6, SOL, -1.4, 0.3, 2.3); poser(basilic(6, 9), 6.4, SOL, 3.4, 1.0, 2.2); poser(basilic(5, 4), -6.2, SOL, 5.8, 2.2, 2.0)
        poser(bol(2.6, 1.4, M['bleu']), 6.4, SOL, -5.9); poser(citron(1.45), 5.9, SOL + 1.25, -6.1, 0.4); poser(citron(1.35), 7.2, SOL + 1.25, -5.3, 1.6); poser(citron(1.25), 6.3, SOL + 1.8, -5.0, 2.6)
        poser(couteau(4.6, 0.6), 5.75, SOL + 0.02, 0.6, 1.72); poser(couteau(3.9, 0.5, True), 6.6, SOL + 0.02, -0.8, 1.62)
        poser(assiette(2.3), -6.7, SOL, 2.6); poser(assiette(2.3), -6.7, SOL + 0.2, 2.6); poser(tomate(0.75), -6.3, SOL + 0.72, 2.3)
        poser(ail(), 5.6, SOL + 0.62, 6.2, 0, 1.5); poser(citron(1.3), 3.6, SOL + 0.78, 6.9, 0.8)
    elif i == 1:
        lumieres('marbre'); plan_de_travail('marbre'); planche('noyer')
        poser(citron(1.5), -5.4, SOL + 0.88, -6.2, 0.3); poser(citron(1.4, True), -2.9, SOL + 0.02, -7.0, 1.3); poser(citron(1.3, True), -6.6, SOL + 0.02, -3.6, 2.2)
        poser(bol(2.0, 1.0, M['blanc']), 6.3, SOL, -6.0); poser(olives(10), 6.3, SOL, -6.0, 0, 2.3)
        poser(romarin(), -6.5, SOL, 1.4, 1.2, 2.0); poser(romarin(9), 6.6, SOL + 0.05, 2.6, 1.9, 1.9)
        poser(ail(), -6.0, SOL + 0.62, 5.6, 0, 1.5); poser(ail(), -4.4, SOL + 0.55, 6.7, 1, 1.3); poser(moulin(), 6.5, SOL, 5.6, 0, 1.7)
        poser(couteau(4.4, 0.58, True), 6.4, SOL + 0.02, -1.8, 1.45); poser(assiette(2.2, M['bleu']), -6.9, SOL, -1.4)
    else:
        lumieres('soir'); plan_de_travail('bois'); planche('ardoise')
        poser(poivron(M['poivron_r']), -5.4, SOL + 1.15, -6.0, 0.4, 1.5); poser(poivron(M['poivron_j']), -2.8, SOL + 1.0, -7.0, 1.6, 1.3)
        poser(oignon(), -6.5, SOL + 0.85, 1.8, 0, 1.45); poser(oignon(), -6.0, SOL + 0.75, 4.0, 1, 1.25); poser(ail(), -6.6, SOL + 0.6, 6.2, 0, 1.45)
        poser(casserole(), 6.6, SOL, -5.8, 2.6, 1.45); poser(basilic(6, 5), 6.6, SOL, 1.6, 0.6, 2.1)
        poser(couteau(4.6, 0.6), 6.4, SOL + 0.02, 4.6, 1.9); poser(tomate(1.2), 4.6, SOL + 0.72, 6.7); poser(olives(7, 11), -3.6, SOL, 7.0, 0, 1.9)
    rendu(os.path.join(PUB, 'fonds', f'cuisine_{i}.jpg'))

def ui():
    vider(); materiaux()
    # assiette vue de dessus, fond transparent
    a = assiette(1.0); cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 2.12
    c = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(c); c.location = (0, 0, 10); bpy.context.scene.camera = c
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 3.2; sd.angle = math.radians(20); s = bpy.data.objects.new('s', sd); bpy.context.collection.objects.link(s); s.rotation_euler = (0.5, -0.35, 0)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    rendu(os.path.join(PUB, 'ui', 'assiette.png'), 256, 256, 64, True, 'PNG')
    # planche d'étagère (bandeau du haut), vue de face
    vider(); materiaux()
    p = boite('etagere', 20, 0.4, 4.2, bois('etagere', hexc('#d39a5c'), hexc('#8f5a2f'), 3.0, 0.5, 0.2, 'x'), 0.12)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 18; c = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(c)
    c.location = (0, -10, 0); c.rotation_euler = (math.pi / 2, 0, 0); bpy.context.scene.camera = c
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 4.5; s = bpy.data.objects.new('s', sd); bpy.context.collection.objects.link(s); s.rotation_euler = (1.25, 0.25, 0)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    rendu(os.path.join(PUB, 'ui', 'etagere.jpg'), 1080, 240, 48)

def glb():
    vider(); materiaux(); s = saliere()
    bpy.ops.object.select_all(action='DESELECT')
    for o in [s] + list(s.children): o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(PUB, '3d', 'saliere.glb'), export_format='GLB', use_selection=True, export_apply=True)
    print('  ->', os.path.join(PUB, '3d', 'saliere.glb'))

if __name__ == '__main__':
    for k in ('0', '1', '2'):
        if SEUL in (None, k): cuisine(int(k))
    if SEUL in (None, 'ui'): ui()
    if SEUL in (None, 'glb'): glb()
