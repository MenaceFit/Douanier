# Sabre Pixel — cinq décors 3D (Blender 5.3, module bpy, sans interface, sans téléchargement, modèles originaux).
# Produit public/assets/fonds/decor_{0..4}.jpg : dojo · sakura · néon · braise · glace
# La caméra est EXACTEMENT celle de Three.js (scene.js : position (0, 24.6, 11.2), cible (0, 0, 0), champ vertical 34°,
# 1080×1920), avec un champ élargi de MARGE = 1,25 (image 1350×2400) : la caméra de la page peut bouger sans montrer le bord.
# relief_{0..4}.bin : distance caméra → décor sur une grille 181×321 (uint16, / 1000), pour un vrai effet de profondeur.
# Repère : Three (x, y, z) -> Blender (x, -z, y).
# Usage :  python blender/construire_decors.py [--apercu] [--seul 0|1|2|3|4]
# Installation : pip install bpy==5.3.1
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(os.path.dirname(ICI), 'public', 'assets')
for d in ('fonds',): os.makedirs(os.path.join(PUB, d), exist_ok=True)
APERCU = '--apercu' in sys.argv
SEUL = sys.argv[sys.argv.index('--seul') + 1] if '--seul' in sys.argv else None

def T(x, y, z): return Vector((x, -z, y))          # point Three -> Blender
MARGE = 1.25; GX, GY = 181, 321                      # surcadrage et grille de relief (mêmes valeurs dans decor.js)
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


# ---------------------------------------------------------------- matières et objets
def plastique(nom, c, rough=0.18, coat=0.6): return mat(nom, hexc(c), rough, coat=coat)

def P(o, x, z, k=1.0, rz=0.0, y=None, rx=0.0, ry=0.0):
    """pose un objet sur la table : x, z en unités Three, k = échelle"""
    o.location = T(x, SOL if y is None else y, z); o.rotation_euler = (o.rotation_euler[0] + rx, o.rotation_euler[1] + ry, o.rotation_euler[2] + rz); o.scale = tuple(s * k for s in o.scale); return o

def marbre(nom, fond, veine, echelle=0.35, rough=0.1, metal_veine=0.0, larg=0.04):
    """marbre poli : veines = bruit très tordu"""
    m = mat(nom, hexc(fond), rough, coat=1.0); nt, n, l, p = noeuds(m); co = n.new('ShaderNodeTexCoord')
    a = n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = echelle; a.inputs['Detail'].default_value = 9; a.inputs['Distortion'].default_value = 1.4; l.new(co.outputs['Object'], a.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = 0.5 - larg; e[0].color = (0, 0, 0, 1); e[1].position = 0.5; e[1].color = (1, 1, 1, 1); x = e.new(0.5 + larg); x.color = (0, 0, 0, 1); l.new(a.outputs['Fac'], r.inputs['Fac'])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (*hexc(fond), 1); mix.inputs['B'].default_value = (*hexc(veine), 1); l.new(r.outputs['Color'], mix.inputs['Factor']); l.new(mix.outputs['Result'], p.inputs['Base Color'])
    if metal_veine: l.new(r.outputs['Color'], p.inputs['Metallic'])
    return m

def perle(r, m): o = sphere('perle', r, m, seg=48); o.location = (0, 0, r); return grouper('perle', [o])

def table(m):
    bpy.ops.mesh.primitive_plane_add(size=80); o = bpy.context.object; o.name = 'table'; o.location = T(0, SOL, 0); o.data.materials.append(m); return o

# ---------------------------------------------------------------- scène, caméra, lumière (alignées sur scene.js)
def camera():
    cd = bpy.data.cameras.new('cam'); cd.sensor_fit = 'VERTICAL'; cd.angle_y = 2 * math.atan(math.tan(math.radians(17)) * MARGE); cd.clip_start = 0.1; cd.clip_end = 200
    c = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(c)
    c.location = T(0, 24.6, 11.2); d = T(0, 0, 0) - c.location; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = c; return c

def lumieres(monde, force_monde, soleil, couleur, aires):
    # le soleil a la même direction que la lumière de la page (scene.js : L = (-0.42, 0.80, 0.43)) : les ombres s'accordent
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

def relief(chemin):
    import array
    dg = bpy.context.evaluated_depsgraph_get(); sc = bpy.context.scene; o = T(0, 24.6, 11.2); q = bpy.context.scene.camera.rotation_euler.to_quaternion(); ty = math.tan(math.radians(17)) * MARGE; tx = ty * 9 / 16; a = array.array('H')
    for j in range(GY):
        for i in range(GX):
            d = q @ Vector(((i / (GX - 1) * 2 - 1) * tx, (1 - j / (GY - 1) * 2) * ty, -1)); ok, p, *_ = sc.ray_cast(dg, o, d.normalized(), distance=150)
            a.append(min(65535, int((p - o).length / d.length * 1000)) if ok else 60000)      # profondeur le long de l'axe de la caméra
    open(chemin, 'wb').write(a.tobytes()); print('  ->', chemin)

def rendu(chemin, l=1350, h=2400, samples=96, transparent=False, fichier='JPEG'):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = 16 if APERCU else samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8; sc.cycles.transmission_bounces = 8
    sc.render.resolution_x, sc.render.resolution_y = (l // 2, h // 2) if APERCU else (l, h); sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'Khronos PBR Neutral'   # couleurs franches (AgX les grisait)
    sc.render.image_settings.file_format = fichier
    if fichier == 'JPEG': sc.render.image_settings.quality = 93
    else: sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = chemin; bpy.ops.render.render(write_still=True); print('  ->', chemin)


def lueur(nom, couleur, force):
    m = bpy.data.materials.new(nom); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*hexc(couleur), 1)
    p.inputs['Emission Color'].default_value = (*hexc(couleur), 1); p.inputs['Emission Strength'].default_value = force; return m

def billot(dessus, bord, rough=0.35):
    """socle de coupe : dalle carrée à coins francs, ceinture laquée ou métal, quatre clous dorés"""
    p = dessus.node_tree.nodes['Principled BSDF']   # dessus satiné : pas de reflet net des lampes sur la zone de coupe
    for k, v in (('Coat Weight', 0.0), ('Specular IOR Level', 0.12), ('Roughness', 0.7)):
        for l in list(p.inputs[k].links): dessus.node_tree.links.remove(l)
        p.inputs[k].default_value = v
    a = boite('billot', 8.35, 8.35, 0.5, dessus, 0.12); a.location = T(0, -0.25, 0)
    b = boite('ceinture', 8.75, 8.75, 0.3, bord, 0.1); b.location = T(0, -0.42, 0)
    o = mat('clou', hexc('#ffc24a'), 0.18, 1.0, 1.0)
    for x in (-1, 1):
        for z in (-1, 1): c = sphere('clou', 0.13, o, 1, 1, 0.5, 24); c.location = T(x * 3.95, 0.0, z * 3.95)

def planches(m, larg=1.7, n=16):
    for i in range(n):
        o = boite('planche', larg - 0.05, 40, 0.3, m, 0.03); o.location = T((i - n / 2 + 0.5) * larg, SOL - 0.15, (i * 7.3) % 5); 

def bambou(L=4.0, r=0.32, c='#7fb83a', noeud='#c9dd7a'):
    m = mat('bam' + c, hexc(c), 0.25, coat=0.6); q = mat('noe' + c, hexc(noeud), 0.35, coat=0.3); bosse(m, 0.03, 12); inte = mat('int', hexc('#f3e7b8'), 0.6); o = []; k = max(2, int(L / 1.25))
    for i in range(k):
        l = L / k; s = tour('seg', [(r * 1.07, 0.0), (r * 1.08, 0.05), (r, 0.12), (r * 0.985, l * 0.5), (r, l - 0.1), (r * 1.06, l)], m, 40); s.location = (0, 0, i * l); o.append(s)
        a = tour('noeud', [(r * 1.0, -0.05), (r * 1.13, -0.03), (r * 1.13, 0.03), (r * 1.0, 0.05)], q, 40); a.location = (0, 0, i * l); o.append(a)
    for z in (0.0, L): b = tour('bout', [(r * 0.72, -0.012), (r * 1.05, 0.0), (r * 0.72, 0.012)], inte, 40); b.location = (0, 0, z); o.append(b)
    e = grouper('bambou', o); e.rotation_euler = (math.pi / 2, 0, 0); return e

def couche(o, x, z, r, rz, k=1.0):   # objet long posé à plat sur le sol
    o.location = T(x, SOL + r * k, z); o.rotation_euler = (math.pi / 2, 0, rz); o.scale = (k, k, k); return o

def lanterne(c='#ff4a2a', force=5.0, r=0.95, h=1.7):
    """lanterne en papier : corps nervuré qui éclaire, deux bagues noires"""
    pts = []
    for i in range(61): u = i / 60; pts.append((r * (0.62 + 0.38 * math.sin(math.pi * u) ** 0.6) + 0.035 * math.cos(u * 11 * 2 * math.pi), u * h + 0.15))
    b = tour('papier', pts, lueur('lum' + c, c, force), 72); n = plastique('laque', '#140d10', 0.2, 1); o = [b]
    for z in (0.08, h + 0.22): a = cylindre('bague', r * 0.68, 0.2, n, 48); a.location = (0, 0, z); o.append(a)
    d = sphere('haut', 0.16, mat('orl', hexc('#ffc24a'), 0.15, 1, 1), 1, 1, 0.7, 24); d.location = (0, 0, h + 0.4); o.append(d); return grouper('lanterne', o)

def petale(k=0.2, m=None):
    bm = bmesh.new(); pts = [(0, 0, 0), (0.42, 0.45, 0.10), (0.46, 0.85, 0.16), (0.14, 1.08, 0.12), (0, 0.98, 0.08), (-0.14, 1.08, 0.12), (-0.46, 0.85, 0.16), (-0.42, 0.45, 0.10)]
    v = [bm.verts.new((x * k, y * k, z * k)) for x, y, z in pts]; c = bm.verts.new((0, 0.6 * k, 0.0))
    for i in range(8): bm.faces.new((v[i], v[(i + 1) % 8], c))
    o = obj_mesh('petale', bm); o.data.materials.append(m); s = o.modifiers.new('e', 'SOLIDIFY'); s.thickness = 0.012; lisse(o, 2); return o

def fleur(k=0.5, m=None, coeur=None):
    o = []
    for i in range(5): p = petale(k, m); p.rotation_euler = (0.25, 0, i * 2 * math.pi / 5); o.append(p)
    for i in range(7): a = i * 0.9; s = sphere('et', 0.05 * k * 2, coeur, seg=12); s.location = (math.cos(a) * 0.16 * k, math.sin(a) * 0.16 * k, 0.14 * k); o.append(s)
    return grouper('fleur', o)

def branche(pts, r, m):
    cu = bpy.data.curves.new('br', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True
    for i, (x, y, z) in enumerate(pts): v = T(x, y, z); s.points[i].co = (*v, 1); s.points[i].radius = 1 - 0.7 * i / len(pts)
    o = bpy.data.objects.new('br', cu); bpy.context.collection.objects.link(o); o.data.materials.append(m); return o

def roche(r, m, graine=1, plat=0.7, facettes=False):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2 if facettes else 5, radius=r); o = bpy.context.object; random.seed(graine)
    if facettes:
        for v in o.data.vertices: v.co *= 0.78 + random.random() * 0.42
    else:
        x = bpy.data.textures.new('r%d' % graine, 'CLOUDS'); x.noise_scale = r * 0.9; d = o.modifiers.new('d', 'DISPLACE'); d.texture = x; d.strength = r * 0.55; o.rotation_euler = (graine, graine * 2.1, 0); bpy.ops.object.shade_smooth()
    o.scale = (1, 1, plat); o.data.materials.append(m); e = grouper('roche', [o]); o.location = (0, 0, r * plat * 0.6); return e

def cristal(h, r, m, graine=1):
    random.seed(graine); o = []
    for i in range(5):
        k = 1 if i == 0 else 0.35 + random.random() * 0.4; c = tour('cr', [(0, 0), (r * k, 0), (r * k * 0.92, h * k * 0.72), (0, h * k)], m, 6)
        for f in c.data.polygons: f.use_smooth = False
        a = random.random() * 6.283; c.rotation_euler = (0 if i == 0 else 0.55 * math.cos(a), 0 if i == 0 else 0.55 * math.sin(a), a); c.location = (0 if i == 0 else -math.sin(a) * r * 0.5, 0 if i == 0 else math.cos(a) * r * 0.5, 0); b = c.modifiers.new('b', 'BEVEL'); b.width = 0.03; b.segments = 2; o.append(c)
    return grouper('cristal', o)

def verre(nom, c, rough=0.04): m = mat(nom, hexc(c), rough, coat=1.0, transmission=0.85, ior=1.32); return m

def daruma(r=0.9):
    """culbuto porte-bonheur traditionnel, dessin original : boule rouge laquée, visage clair, ventre doré"""
    ro = plastique('daru', '#e0202a', 0.16, 1); bl = plastique('visage', '#fff3e0', 0.35, 0.3); n = plastique('noir', '#141014', 0.2, 1); o_ = mat('ord', hexc('#ffc24a'), 0.2, 1, 1); o = []
    b = sphere('corps', r, ro, 1, 1, 0.98, 64); b.location = (0, 0, r * 0.95); o.append(b)
    v = sphere('vis', r * 0.66, bl, 1, 0.6, 0.72, 48); v.location = (0, -r * 0.62, r * 1.22); o.append(v)
    for s in (-1, 1):
        y = sphere('oeil', r * 0.12, n, 1, 0.6, 1.1, 24); y.location = (s * r * 0.26, -r * 1.0, r * 1.32); o.append(y)
        q = sphere('sourcil', r * 0.13, n, 1.7, 0.6, 0.42, 24); q.location = (s * r * 0.28, -r * 0.95, r * 1.54); q.rotation_euler = (0, s * 0.35, 0); o.append(q)
    for i in range(5): a = sphere('ligne', r * 0.07, o_, 2.4 - abs(i - 2) * 0.4, 0.6, 0.8, 20); a.location = ((i - 2) * r * 0.24, -r * (0.93 - abs(i - 2) * 0.05), r * (0.62 + 0.05 * abs(i - 2))); o.append(a)
    e = grouper('daruma', o); return e

def lave(nom, fond='#0f0a0c', chaud='#ff3c00', echelle=0.42, force=1.9, larg=0.03):
    """roche noire fendue de lave qui éclaire"""
    m = mat(nom, hexc(fond), 0.32, coat=0.35); nt, n, l, p = noeuds(m); co = n.new('ShaderNodeTexCoord'); w = n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 1.1; w.inputs['Detail'].default_value = 5; l.new(co.outputs['Object'], w.inputs['Vector'])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['Factor'].default_value = 0.32; l.new(co.outputs['Object'], mx.inputs['A']); l.new(w.outputs['Color'], mx.inputs['B'])
    v = n.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = echelle; l.new(mx.outputs['Result'], v.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = 0.0; e[0].color = (1, 1, 1, 1); e[1].position = larg; e[1].color = (0, 0, 0, 1); l.new(v.outputs['Distance'], r.inputs['Fac'])
    p.inputs['Emission Color'].default_value = (*hexc(chaud), 1); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = force; l.new(r.outputs['Color'], k.inputs[0]); l.new(k.outputs['Value'], p.inputs['Emission Strength'])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.35; l.new(w.outputs['Fac'], b.inputs['Height']); l.new(b.outputs['Normal'], p.inputs['Normal']); return m

# ---------------------------------------------------------------- les cinq décors
# Le bloc occupe x ±3,9 et z ±3,9 ; l'image montre x ±4,7 au centre. Les objets vivent derrière (z −8 à −5,2) et devant
# (z 5 à 8) ; la file (tout en haut) et le panneau du jeu (tout en bas) couvrent le reste.
def decor(i):
    vider(); camera(); S = SOL
    if i == 0:      # DOJO : parquet sombre, lanternes rouges, bambou, soleil bas
        lumieres('#ffd9b0', 0.4, 3.0, (1, 0.9, 0.76), JOUR(1.0)); planches(bois('sol', hexc('#7a3a1c'), hexc('#3c170b'), 5, 0.24, 0.7)); billot(bois('hinoki', hexc('#ffdfa8'), hexc('#e6b06a'), 7, 0.35, 0.4), plastique('laque', '#c4141f', 0.12, 1))
        P(lanterne('#ff2408', 1.25), -3.7, -6.4); P(lanterne('#ff9a1e', 1.2, 0.75, 1.35), 3.9, -6.3); P(daruma(0.95), 0.2, -6.4)
        couche(bambou(3.6, 0.3), -4.9, 5.9, 0.3, -1.25); couche(bambou(2.7, 0.26, '#8cc24a'), 1.5, 6.5, 0.26, -1.9); couche(bambou(1.5, 0.3, '#a3cc52'), -1.5, 5.5, 0.3, -0.7)
        o = mat('or', hexc('#ffb52e'), 0.12, 1, 1); P(perle(0.42, o), 3.9, 5.5); P(perle(0.28, o), 3.2, 6.0); P(perle(0.24, o), -1.4, -5.9); P(perle(0.3, o), 1.9, -5.8)
    elif i == 1:    # SAKURA : bassin vert d'eau, galets, branche en fleurs, pétales
        lumieres('#ffe6f0', 0.62, 3.1, (1, 0.96, 0.94), JOUR(1.0)); m = marbre('eau', '#0fa08e', '#8df0d4', 0.4, 0.05); bosse(m, 0.1, 1.3, 2); table(m); billot(plastique('blanc', '#fff6f2', 0.2, 1), plastique('rose', '#ff5f9a', 0.12, 1))
        pt = mat('pet', hexc('#ff9cc4'), 0.45, sss=0.4); p2 = mat('pet2', hexc('#ffd3e4'), 0.45, sss=0.4); co = mat('coeur', hexc('#ffd23c'), 0.4); br = bois('tronc', hexc('#5a2e22'), hexc('#2b120d'), 8, 0.6, 0.1); g = mat('galet', hexc('#5c6672'), 0.35, coat=0.6); g2 = mat('galet2', hexc('#e9e4dc'), 0.35, coat=0.5)
        branche([(-6.5, 0.3, -8.4), (-3.8, 0.6, -6.7), (-1.2, 0.5, -6.6), (1.2, 0.9, -5.7), (3.6, 0.7, -6.4)], 0.2, br); branche([(-3.4, 0.5, -6.7), (-2.4, 0.7, -5.6), (-1.6, 0.6, -5.1)], 0.1, br); branche([(6.6, 0.3, 5.4), (4.4, 0.5, 6.2), (2.2, 0.5, 5.7), (0.6, 0.4, 6.6)], 0.17, br)
        random.seed(5)
        for x, z in ((-4.0, -6.6), (-3.2, -7.1), (-2.6, -5.9), (-1.7, -5.2), (-1.4, -6.9), (-0.3, -6.3), (0.8, -6.2), (1.5, -5.5), (2.6, -6.3), (3.5, -6.0), (3.8, -6.9), (4.2, 6.4), (3.3, 5.8), (2.4, 6.1), (1.5, 5.8), (0.6, 6.4), (3.0, 6.7)):
            f = fleur(0.42 + random.random() * 0.2, random.choice((pt, pt, p2)), co); f.location = T(x, 0.75, z); f.rotation_euler = (random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), random.random() * 6)
        for x, z, r, m_, s in ((-3.7, 5.9, 0.85, g, 3), (-2.3, 6.5, 0.6, g2, 4), (-4.3, 6.9, 0.6, g2, 8), (4.3, -7.6, 0.7, g, 6)): P(roche(r, m_, s, 0.55), x, z)
        for _ in range(120):
            q = petale(0.17 + random.random() * 0.1, random.choice((pt, p2, pt))); q.location = T(random.uniform(-5.2, 5.2), S + 0.03, random.choice((-1, 1)) * random.uniform(4.7, 9)); q.rotation_euler = (random.uniform(-0.5, 0.5), random.uniform(-0.5, 0.5), random.random() * 6.28)
    elif i == 2:    # NÉON : ruelle mouillée la nuit, tubes en cadre
        lumieres('#1a2a6a', 0.3, 0.5, (0.7, 0.8, 1), (('rouge', T(-9, 7, -8), 1700, (1.0, 0.08, 0.16), 5), ('cyan', T(9, 7, -6), 1700, (0.03, 0.8, 1.0), 5), ('bas', T(0, 9, 14), 650, (0.3, 0.45, 1.0), 6)))
        m = mat('asphalte', hexc('#0a0d18'), 0.16, coat=1.0); bosse(m, 0.12, 3.0, 8); table(m); billot(plastique('noir', '#141826', 0.42, 0.25), mat('alu', hexc('#3a4568'), 0.2, 1, 1))
        for r, c in ((4.75, '#ff1f3d'), (5.15, '#12d8ff')):
            for a in range(4):
                t_ = cylindre('tube', 0.075, r * 2 - 0.7, lueur('n' + c, c, 2.6), 20); t_.rotation_euler = (math.pi / 2, 0, 0) if a % 2 else (0, math.pi / 2, 0); t_.location = T(*( ((a - 2) * r, S + 0.16, 0) if a % 2 else (0, S + 0.16, (a - 1) * r)))
        for x, z, c, k in ((-3.6, -6.8, '#ff1f3d', 1.5), (3.7, -6.7, '#12d8ff', 1.4), (0.2, -7.0, '#8a3dff', 1.1), (3.6, 6.4, '#ff1f3d', 1.1), (-3.8, 6.5, '#12d8ff', 1.3), (-0.4, 6.9, '#ffe22e', 0.7)):
            b = boite('cube', k, k, k, verre('v' + c, c, 0.05), 0.1); e = boite('ame', k * 0.45, k * 0.45, k * 0.45, lueur('a' + c, c, 2.4), 0.05); q = grouper('cube', [b, e]); b.location = e.location = (0, 0, k / 2); P(q, x, z, 1, x * 0.4 + 0.5)
        random.seed(3)
        for _ in range(26): k = 0.1 + random.random() * 0.2; b = boite('petit', k, k, k, random.choice((lueur('p1', '#ff1f3d', 2), lueur('p2', '#12d8ff', 2), plastique('p3', '#dfe8ff', 0.1, 1))), 0.02); b.location = T(random.uniform(-4.8, 4.8), S + k / 2, random.choice((-1, 1)) * random.uniform(5.4, 8.5)); b.rotation_euler = (0, 0, random.random() * 3)
    elif i == 3:    # BRAISE : roche noire fendue de lave
        lumieres('#ff9a6a', 0.22, 1.5, (1, 0.72, 0.5), (('four', T(-9, 8, -10), 1700, (1.0, 0.35, 0.1), 6), ('contre', T(10, 8, -8), 1100, (1.0, 0.6, 0.25), 6), ('bas', T(0, 9, 14), 500, (1.0, 0.5, 0.3), 6)))
        table(lave('sol')); billot(mat('pierre', hexc('#33292c'), 0.55, coat=0.15), mat('orb', hexc('#ffae2e'), 0.16, 1, 1)); r1 = lave('roc', '#171013', '#ff3400', 0.9, 2.0, 0.035); r2 = mat('obsi', hexc('#120c12'), 0.06, coat=1)
        for x, z, r, s, m_ in ((-3.7, -6.5, 1.35, 3, r1), (3.8, -6.4, 1.25, 5, r1), (-1.5, -6.8, 0.75, 7, r2), (0.4, -6.5, 0.9, 9, r2), (1.8, -6.9, 0.6, 11, r2), (-3.8, 6.2, 1.05, 13, r2), (3.7, 6.1, 1.15, 15, r1), (1.7, 6.8, 0.6, 17, r2), (-1.4, 6.6, 0.65, 19, r2)): P(roche(r, m_, s, 0.8, True), x, z)
        random.seed(6)
        for _ in range(70): q = perle(0.03 + random.random() * 0.07, lueur('br%d' % random.randint(0, 3), random.choice(('#ff4a00', '#ff9a1e')), 2.2)); P(q, random.uniform(-5, 5), random.choice((-1, 1)) * random.uniform(4.8, 8.8))
    else:           # GLACE : banquise bleue, cristaux, neige
        lumieres('#d6ecff', 0.6, 2.7, (0.95, 0.98, 1.0), JOUR(1.0)); m = marbre('glace', '#1f7fd0', '#d8f4ff', 0.3, 0.06, 0, 0.022); bosse(m, 0.06, 2.0, 4); table(m); billot(mat('gel', hexc('#dff0ff'), 0.35, coat=0.4, sss=0.3), mat('argent', hexc('#cfdcec'), 0.14, 1, 1))
        a = verre('cr1', '#5cc4ff', 0.05); b = verre('cr2', '#b08cff', 0.05); c = verre('cr3', '#d5f3ff', 0.08)
        for h, r, m_, g, x, z, rz in ((2.7, 0.5, a, 2, -3.9, -6.0, 0.35), (2.5, 0.48, b, 4, 3.9, -5.9, -0.35), (1.8, 0.34, c, 6, -1.6, -6.0, 0.1), (2.0, 0.38, a, 8, 1.0, -6.1, -0.15), (2.0, 0.42, b, 10, -3.9, 7.4, 0.4), (2.0, 0.42, a, 12, 3.8, 7.5, -0.4), (1.3, 0.3, c, 14, 1.3, 7.2, 0.1)):
            q = P(cristal(h, r, m_, g), x, z, 1, rz); q.rotation_euler = (-0.75, 0, rz)
        n = mat('neige', (0.95, 0.97, 1.0), 0.6, sss=0.6); random.seed(8)
        for x, z, r in ((-4.4, -6.2, 0.8), (-3.4, -6.4, 0.6), (4.5, -6.1, 0.8), (3.5, -6.4, 0.55), (-1.6, -6.4, 0.5), (1.0, -6.6, 0.6), (-4.5, 7.2, 0.8), (-3.4, 7.6, 0.6), (4.5, 7.3, 0.8), (3.4, 7.7, 0.6), (1.3, 7.4, 0.5)): P(roche(r, n, int(abs(x * 7 + z)) + 1, 0.4), x, z)
        for _ in range(200): r = 0.03 + random.random() ** 3 * 0.17; o = sphere('flocon', r, n, 1, 1, 0.6, 12); o.location = T(random.uniform(-5.4, 5.4), S + r * 0.3, random.choice((-1, 1)) * random.uniform(4.7, 9.2))
    relief(os.path.join(PUB, 'fonds', f'relief_{i}.bin'))
    if '--relief' not in sys.argv: rendu(os.path.join(PUB, 'fonds', f'decor_{i}.jpg'), samples=64)

if __name__ == '__main__':
    for k in '01234':
        if SEUL in (None, k): decor(int(k))
