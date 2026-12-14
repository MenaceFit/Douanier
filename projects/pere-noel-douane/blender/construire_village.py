# Le Poste-Frontière du Père Noël — construction du village 3D (Blender 5.2, module bpy, sans interface, sans téléchargement).
# Style : figurines de bois peint, low-poly cubique et chaleureux (arêtes arrondies 2 à 4 cm, une seule palette).
# Produit dans public/assets/3d/ :
#   guerite.glb, pere_noel.glb, barriere.glb, vehicule_voiturette.glb, vehicule_traineau.glb, vehicule_motoneige.glb,
#   decor.glb, renne.glb, scene.json (caméra + repères, en coordonnées glTF), ciel.jpg, ciel_aurore.jpg
# et dans public/assets/ui/ : icônes 2D rendues en 3D (meilleur lutin, bonhomme de neige, charbon, 5 icônes de cadeaux).
# Usage :  python blender/construire_village.py            (tout)
#          python blender/construire_village.py --apercu   (en plus : rendu Cycles de contrôle avec les repères de mise en page)
# Reproductible : graine fixe, aucune ressource externe. Installation : pip install bpy==5.2.3
import bpy, bmesh, math, os, sys, json, random
from mathutils import Vector, Matrix, Euler

ICI = os.path.dirname(os.path.abspath(__file__))
PROJET = os.path.dirname(ICI)
SORTIE_3D = os.path.join(PROJET, 'public', 'assets', '3d')
SORTIE_UI = os.path.join(PROJET, 'public', 'assets', 'ui')
os.makedirs(SORTIE_3D, exist_ok=True); os.makedirs(SORTIE_UI, exist_ok=True)
random.seed(1225)

# ---------------------------------------------------------------- caméra et repères de mise en page (écran 1080×1920)
L, H = 1080, 1920
FOV_V = 45.0                                   # champ vertical (degrés), le même dans Three.js
HAUTEUR_CAM = 3.0                              # mètres
F = (H / 2) / math.tan(math.radians(FOV_V / 2))   # focale en pixels
TANGAGE = math.atan((960 - 880) / F)           # la ligne d'horizon tombe à y = 880 (point de fuite de la route)
CAM = Vector((0.0, 0.0, HAUTEUR_CAM))          # repère Blender : X à droite, Y vers le fond, Z vers le haut
AVANT = Vector((0.0, math.cos(TANGAGE), -math.sin(TANGAGE)))
DROITE = Vector((1.0, 0.0, 0.0))
HAUT = DROITE.cross(AVANT) * -1                # vers le haut de l'image
HAUT = Vector((0.0, math.sin(TANGAGE), math.cos(TANGAGE)))


def projeter(p):
    d = Vector(p) - CAM
    z = d.dot(AVANT)
    return (L / 2 + F * d.dot(DROITE) / z, H / 2 - F * d.dot(HAUT) / z)


def rayon(px, py):
    return (AVANT + DROITE * ((px - L / 2) / F) + HAUT * (-(py - H / 2) / F)).normalized()


def sur_plan_z(px, py, z):          # point du sol (ou d'une hauteur z) vu au pixel (px, py)
    r = rayon(px, py); t = (z - CAM.z) / r.z
    return CAM + r * t


def sur_plan_y(px, py, y):
    r = rayon(px, py); t = (y - CAM.y) / r.y
    return CAM + r * t


# repères (PROMPT.md section 7)
ROUTE_DIR = rayon(400, 880); ROUTE_DIR.z = 0; ROUTE_DIR.normalize()        # la route fuit vers (400, 880)
ARRET = sur_plan_z(440, 1180, 0.85); ARRET.z = 0                            # centre du véhicule à l'arrêt
COIN_GUERITE = sur_plan_z(640, 1330, 0.0)                                   # bas gauche de la façade de la guérite
FACADE_Y = COIN_GUERITE.y
TOIT_Z = sur_plan_y(640, 925, FACADE_Y).z                                   # guirlande sous le toit (relevée : la grande fenêtre montre le visage)
ENSEIGNE_Z = sur_plan_y(860, 1250, FACADE_Y).z
PIVOT = sur_plan_z(690, 1240, 1.02)                                         # pivot de la barrière
BOUT_BARRIERE = sur_plan_y(300, 1240, PIVOT.y)
TETE_PN = sur_plan_y(862, 1028, FACADE_Y + 0.55)                            # tête du Père Noël, derrière la vitre, AU-DESSUS du sous-titre (y 1125)
ECHELLE_PN = TETE_PN.z / 1.61                                               # le Père Noël est agrandi pour que sa tête tombe là


def route_x(y):                     # abscisse du milieu de la route à la profondeur y
    return ARRET.x + ROUTE_DIR.x / ROUTE_DIR.y * (y - ARRET.y)


# ---------------------------------------------------------------- scène vide, matériaux de la palette
def vider():
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for d in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights, bpy.data.worlds):
        for x in list(d): d.remove(x)


def hexa(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]   # sRGB -> linéaire


PALETTE = {
    'neige': '#f3f6fc', 'neige_bleue': '#d9e4f3', 'marine': '#2c3c70', 'marine_fonce': '#1f2b52', 'creme': '#f6f0e2',
    'rouge': '#d23c36', 'rouge_fonce': '#a32b2a', 'vert': '#2f7a52', 'vert_sapin': '#2b6748', 'vert_fonce': '#1f4d36',
    'jaune': '#f3c12f', 'noir': '#26242c', 'bois': '#a8744a', 'bois_fonce': '#76502f', 'pave': '#8f95a3', 'pave_fonce': '#6c7180',
    'peau': '#f1c39b', 'nez': '#e5826f', 'joue': '#f2a59a', 'or': '#e8b23a', 'beige': '#e3d4b4', 'ecran': '#173426',
    'chalet_rouge': '#b4513c', 'chalet_brun': '#8a5a3b', 'chalet_vert': '#4e7a5c', 'chalet_bleu': '#4b6a9b', 'chalet_creme': '#e6d4b0',
    'montagne': '#9aaecb', 'montagne_fonce': '#7488ad', 'blanc': '#fbfbf8', 'gris': '#5b5f6b', 'carotte': '#f08a2c', 'brun_renne': '#8b5a36',
    'brun_clair': '#c9a27a', 'charbon': '#2b2a30', 'bouche': '#5a1c1e', 'bleu_glace': '#8fc7f2', 'violet': '#9b7be0', 'gant': '#f4f4f0',
}
EMISSIFS = {'fenetre': ('#ffcd78', 2.2), 'lanterne': ('#ffd98f', 3.0), 'ecran_texte': ('#63ffa2', 2.0), 'phare': ('#fff3c4', 2.5),
            'boule_rouge': ('#ff4b4b', 1.6), 'boule_or': ('#ffcf4a', 1.6), 'boule_bleue': ('#5fb7ff', 1.6),
            'guirlande_0': ('#ff4d5a', 3.0), 'guirlande_1': ('#ffd23f', 3.0), 'guirlande_2': ('#3ddc84', 3.0), 'guirlande_3': ('#4cb2ff', 3.0),
            'nez_renne': ('#ff3b30', 1.5)}
MATS = {}


def mat(nom, couleur=None, rugosite=0.78):
    if nom in MATS: return MATS[nom]
    m = bpy.data.materials.new(nom); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if nom in EMISSIFS:
        c, force = EMISSIFS[nom]
        b.inputs['Base Color'].default_value = hexa(c)
        b.inputs['Emission Color'].default_value = hexa(c); b.inputs['Emission Strength'].default_value = force
    else:
        b.inputs['Base Color'].default_value = hexa(couleur or PALETTE.get(nom, '#ff00ff'))
    b.inputs['Roughness'].default_value = rugosite
    MATS[nom] = m; return m


COL = None


def collection(nom):
    global COL
    c = bpy.data.collections.new(nom); bpy.context.scene.collection.children.link(c); COL = c; return c


def objet(nom, bm, materiau, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), lisse=False):
    me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free()
    if lisse is not None:
        for p in me.polygons: p.use_smooth = lisse
    if isinstance(materiau, str): materiau = mat(materiau)
    me.materials.append(materiau)
    ob = bpy.data.objects.new(nom, me); COL.objects.link(ob)
    ob.parent = parent; ob.location = loc; ob.rotation_euler = rot
    return ob


def vide(nom, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    ob = bpy.data.objects.new(nom, None); COL.objects.link(ob)
    ob.parent = parent; ob.location = loc; ob.rotation_euler = rot; ob.empty_display_size = 0.2
    return ob


# ---------------------------------------------------------------- formes de base (bmesh)
def bm_boite(sx, sy, sz, biseau=0.03, dz=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz + dz))
    b = min(biseau, min(sx, sy, sz) * 0.45)
    if b > 0.001: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=2, profile=0.5, affect='EDGES')
    return bm


def bm_cylindre(r, h, n=12, r2=None, dz=0.0, biseau=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    for v in bm.verts: v.co.z += dz
    if biseau > 0:
        bord = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5]
        bmesh.ops.bevel(bm, geom=bord, offset=biseau, segments=2, profile=0.5, affect='EDGES')
    return bm


def bm_sphere(r, seg=12, anneaux=8, sz=1.0, sx=1.0, sy=1.0):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=anneaux, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    return bm


def bm_tore(R, r, n=16, m=8, arc=2 * math.pi):
    bm = bmesh.new(); anneaux = []
    pas = n if arc >= 2 * math.pi - 1e-6 else n + 1
    for i in range(pas):
        a = arc * i / n; c = Vector((math.cos(a) * R, math.sin(a) * R, 0))
        anneau = []
        for j in range(m):
            b = 2 * math.pi * j / m
            p = c + Vector((math.cos(a), math.sin(a), 0)) * (r * math.cos(b)) + Vector((0, 0, r * math.sin(b)))
            anneau.append(bm.verts.new(p))
        anneaux.append(anneau)
    lim = n if pas == n else n
    for i in range(lim):
        a1, a2 = anneaux[i], anneaux[(i + 1) % pas] if pas == n else anneaux[i + 1]
        for j in range(m):
            bm.faces.new((a1[j], a1[(j + 1) % m], a2[(j + 1) % m], a2[j]))
    return bm


def transformer(bm, loc=(0, 0, 0), rot=(0, 0, 0), echelle=None):
    M = Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4()
    if echelle: M = M @ Matrix.Diagonal(Vector((*echelle, 1)))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return bm


def boite(nom, taille, loc, materiau, biseau=0.03, parent=None, rot=(0, 0, 0)):
    return objet(nom, bm_boite(*taille, biseau=biseau), materiau, parent, loc, rot)


def cylindre(nom, r, h, loc, materiau, n=12, parent=None, rot=(0, 0, 0), r2=None, lisse=True, biseau=0.0):
    return objet(nom, bm_cylindre(r, h, n, r2, biseau=biseau), materiau, parent, loc, rot, lisse=lisse)


def sphere(nom, r, loc, materiau, parent=None, seg=12, anneaux=8, ech=(1, 1, 1), lisse=True):
    return objet(nom, bm_sphere(r, seg, anneaux, sx=ech[0], sy=ech[1], sz=ech[2]), materiau, parent, loc, lisse=lisse)


# ---------------------------------------------------------------- fusion par matériau (moins d'appels de dessin dans Three.js)
def fusionner(col, nom_base, garder=()):
    bpy.context.view_layer.update()
    par_mat = {}
    for ob in list(col.objects):
        if ob.type != 'MESH' or ob.name in garder or ob.children or any(ob.name.startswith(g) for g in garder): continue
        par_mat.setdefault(ob.data.materials[0].name, []).append(ob)
    for nom_mat, obs in par_mat.items():
        if len(obs) < 2: continue
        bm = bmesh.new()
        for ob in obs:
            me = ob.data.copy(); me.transform(ob.matrix_world)
            for p in me.polygons: p.material_index = 0
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        for ob in obs: bpy.data.objects.remove(ob, do_unlink=True)
        objet(f'{nom_base}_{nom_mat}', bm, MATS.get(nom_mat) or bpy.data.materials[nom_mat], lisse=None)   # lissage d'origine gardé
    for ob in list(col.objects):   # nœuds vides devenus inutiles
        if ob.type == 'EMPTY' and not ob.children: bpy.data.objects.remove(ob, do_unlink=True)
    return col


def supprimer(col):
    for o in list(col.all_objects): bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(col)
    for m in list(bpy.data.meshes):
        if m.users == 0: bpy.data.meshes.remove(m)


def lisser_auto(col, angle=40):
    for ob in col.objects:
        if ob.type != 'MESH': continue
        me = ob.data
        for p in me.polygons: p.use_smooth = True
        try: me.set_sharp_from_angle(angle=math.radians(angle))
        except Exception: pass


# ---------------------------------------------------------------- textures (images générées, embarquées dans les GLB)
def srgb(h):
    h = h.lstrip('#'); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def image_pave(taille=512):
    """pavés irréguliers (cellules de Voronoï, motif raccordable), joints gris et neige par plaques"""
    import numpy as np
    rng = np.random.default_rng(7)
    n = 52; pts = rng.random((n, 2))
    pts9 = np.concatenate([pts + np.array([dx, dy]) for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    teinte = np.tile(rng.uniform(-0.1, 0.1, n), 9); chaud = np.tile(rng.uniform(-0.05, 0.05, n), 9)
    yy, xx = (np.mgrid[0:taille, 0:taille] + 0.5) / taille
    p = np.stack([xx.ravel(), yy.ravel()], 1)
    d1 = np.full(len(p), 9.0); d2 = np.full(len(p), 9.0); k = np.zeros(len(p), int)
    for i, q in enumerate(pts9):
        d = np.hypot(p[:, 0] - q[0], p[:, 1] - q[1])
        plus_pres = d < d1
        d2 = np.where(plus_pres, d1, np.minimum(d2, d)); k = np.where(plus_pres, i, k); d1 = np.where(plus_pres, d, d1)
    joint = np.clip(((d2 - d1) - 0.006) / 0.018, 0, 1)            # 0 dans le joint, 1 au milieu du pavé
    base = np.array(srgb(PALETTE['pave']))
    pierre = base[None, :] * (1 + teinte[k])[:, None] + np.array([1, 0.5, -0.4])[None, :] * chaud[k][:, None] * 0.35
    pierre *= (0.82 + 0.18 * np.sqrt(joint))[:, None]
    jt = np.array(srgb('#5d6170'))
    coul = jt * (1 - joint[:, None]) + pierre * joint[:, None]
    # neige : dans les joints et par plaques (bruit lissé)
    g = rng.random((9, 9)); g = np.concatenate([g, g[:1]], 0); g = np.concatenate([g, g[:, :1]], 1)
    from PIL import Image
    bruit = np.asarray(Image.fromarray((g * 255).astype('uint8')).resize((taille + taille // 8, taille + taille // 8), Image.BICUBIC), float)[:taille, :taille].ravel() / 255
    neige = np.clip((bruit - 0.55) * 4, 0, 1) * 0.85 + (1 - joint) * 0.45 * (bruit > 0.4)
    coul = coul * (1 - neige[:, None]) + np.array(srgb('#eef3fb'))[None, :] * neige[:, None]
    px = coul.reshape(taille, taille, 3)
    img = bpy.data.images.new('pave', taille, taille, alpha=False)
    rgba = np.concatenate([np.clip(px, 0, 1), np.ones((taille, taille, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba[::-1].reshape(-1))
    img.file_format = 'PNG'; img.pack()
    return img


def mat_texture(nom, img):
    if nom in MATS: return MATS[nom]
    m = bpy.data.materials.new(nom); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.9
    MATS[nom] = m; return m


# ---------------------------------------------------------------- personnages : figurines de bois peint
def yeux_et_nez(parent, face_y, z, ecart=0.085, r_oeil=0.038, r_nez=0.05, nom='', joues=True):
    ye = vide(f'yeux{nom}', parent, (0, face_y, z))
    for s in (-1, 1): sphere(f'oeil{nom}_{"g" if s < 0 else "d"}', r_oeil, (s * ecart, 0, 0.0), 'noir', ye, seg=10, anneaux=6, ech=(1, 0.6, 1.15))
    sphere(f'nez{nom}', r_nez, (0, face_y - 0.015, z - 0.075), 'nez', parent, seg=10, anneaux=7)
    if joues:
        for s in (-1, 1): sphere(f'joue{nom}_{s}', 0.04, (s * 0.13, face_y + 0.012, z - 0.085), 'joue', parent, seg=8, anneaux=5, ech=(1, 0.35, 0.7))
    return ye


def pere_noel():
    c = collection('pere_noel')
    racine = vide('pere_noel', None, (TETE_PN.x, TETE_PN.y, 0), (0, 0, math.radians(-12)))
    racine.scale = (ECHELLE_PN,) * 3
    buste = vide('buste', racine, (0, 0, 0.95))
    boite('bas_manteau', (0.64, 0.4, 0.42), (0, 0.02, -0.2), 'rouge_fonce', 0.05, buste)   # assis : le bas reste rouge derrière le comptoir
    boite('manteau', (0.66, 0.42, 0.62), (0, 0, 0.3), 'rouge', 0.06, buste)
    boite('fourrure_bas', (0.7, 0.46, 0.1), (0, 0, 0.0), 'creme', 0.04, buste)
    boite('fourrure_milieu', (0.1, 0.03, 0.56), (0, -0.21, 0.32), 'creme', 0.02, buste)
    boite('ceinture', (0.68, 0.44, 0.08), (0, 0, 0.16), 'noir', 0.02, buste)
    boite('boucle', (0.14, 0.03, 0.1), (0, -0.225, 0.16), 'or', 0.015, buste)
    boite('col', (0.5, 0.36, 0.08), (0, 0, 0.62), 'creme', 0.035, buste)
    tete = vide('tete', buste, (0, 0, 0.66))
    tz = 0.0   # centre de la tête sur le cou (l'échelle de la racine place la tête au bon pixel)
    boite('visage', (0.46, 0.42, 0.44), (0, 0, tz), 'peau', 0.11, tete)
    boite('barbe_haut', (0.5, 0.2, 0.14), (0, -0.14, tz - 0.06), 'blanc', 0.06, tete)
    machoire = vide('machoire', tete, (0, 0, tz - 0.12))           # s'abaisse quand il parle (volume de la voix, en JS)
    boite('barbe', (0.5, 0.2, 0.28), (0, -0.14, -0.1), 'blanc', 0.1, machoire)
    bouche = vide('bouche', tete, (0, -0.245, tz - 0.115))          # s'ouvre (échelle verticale) quand il parle
    boite('bouche_creux', (0.17, 0.03, 0.12), (0, 0, 0), 'bouche', 0.03, bouche)
    boite('langue', (0.1, 0.02, 0.035), (0, -0.006, -0.025), 'nez', 0.012, bouche)
    boite('moustache', (0.3, 0.07, 0.08), (0, -0.25, tz - 0.07), 'blanc', 0.035, tete)
    yeux_et_nez(tete, -0.212, tz + 0.04)
    sourcils = vide('sourcils', tete, (0, -0.215, tz + 0.115))
    for s in (-1, 1):   # chaque sourcil a son pivot (expressions : soupçonneux, fâché, content)
        sv = vide('sourcil_g' if s < 0 else 'sourcil_d', sourcils, (s * 0.09, 0, 0))
        boite(f'sourcil_{s}', (0.13, 0.04, 0.05), (0, 0, 0), 'blanc', 0.018, sv)
    boite('bonnet_bord', (0.52, 0.48, 0.1), (0, 0, tz + 0.23), 'creme', 0.045, tete)
    objet('bonnet', transformer(bm_cylindre(0.22, 0.36, 10, r2=0.06, biseau=0.0), (0, 0.03, tz + 0.43), (math.radians(14), 0, 0)), 'rouge', tete, lisse=True)
    sphere('pompon', 0.075, (0, 0.13, tz + 0.6), 'creme', tete, seg=10, anneaux=7)
    # bras : pivots aux épaules (z du buste + 0.5), bras droit articulé au coude, avec le tampon
    for cote, nom in ((-1, 'bras_g'), (1, 'bras_d')):
        b = vide(nom, buste, (cote * 0.36, 0, 0.5))
        boite(f'{nom}_manche', (0.18, 0.2, 0.34), (cote * 0.05, 0, -0.15), 'rouge', 0.05, b)
        if nom == 'bras_g':
            boite('bras_g_avant', (0.17, 0.19, 0.28), (cote * 0.07, 0, -0.42), 'rouge', 0.05, b)
            boite('poignet_g', (0.19, 0.21, 0.06), (cote * 0.07, 0, -0.56), 'creme', 0.025, b)
            sphere('main_g', 0.085, (cote * 0.07, 0, -0.63), 'gant', b, seg=10, anneaux=7)
        else:
            ab = vide('avant_bras_d', b, (cote * 0.05, 0, -0.3))
            boite('bras_d_avant', (0.17, 0.19, 0.28), (0, 0, -0.12), 'rouge', 0.05, ab)
            boite('poignet_d', (0.19, 0.21, 0.06), (0, 0, -0.26), 'creme', 0.025, ab)
            sphere('main_d', 0.085, (0, 0, -0.33), 'gant', ab, seg=10, anneaux=7)
            tampon = vide('tampon', ab, (0, -0.02, -0.36))
            cylindre('tampon_manche', 0.035, 0.16, (0, 0, 0.0), 'bois', 8, tampon, (0, 0, 0))
            boite('tampon_semelle', (0.16, 0.1, 0.05), (0, 0, -0.1), 'rouge_fonce', 0.015, tampon)
    lisser_auto(c)
    return c


def visiteur(parent, loc, echelle=1.0):
    """figurine assise du visiteur (face à la caméra) ; matériaux teintés par le JS : peau_visiteur, pull, bonnet, echarpe"""
    v = vide('visiteur', parent, loc)
    v.scale = (echelle, echelle, echelle)
    boite('corps', (0.46, 0.34, 0.46), (0, 0, 0.23), mat('pull', '#3f7fd0'), 0.08, v)
    tete = vide('tete_visiteur', v, (0, 0, 0.5))
    boite('visage_visiteur', (0.42, 0.38, 0.4), (0, 0, 0.2), mat('peau_visiteur', PALETTE['peau']), 0.1, tete)
    yeux_et_nez(tete, -0.192, 0.24, ecart=0.08, r_oeil=0.035, r_nez=0.045, nom='_v')
    boite('sourire', (0.1, 0.02, 0.025), (0, -0.19, 0.1), 'rouge_fonce', 0.01, tete)
    # bonnets (un seul visible, choisi par le JS selon le pseudo)
    b0 = vide('bonnet_0', tete, (0, 0, 0.36))
    objet('b0_calotte', bm_sphere(0.23, 12, 8, sz=0.75), mat('bonnet', '#d9443b'), b0, (0, 0.01, 0.0), lisse=True)
    boite('b0_revers', (0.46, 0.42, 0.08), (0, 0, -0.03), mat('bonnet'), 0.035, b0)
    sphere('b0_pompon', 0.07, (0, 0.02, 0.2), 'creme', b0)
    b1 = vide('bonnet_1', tete, (0, 0, 0.36))
    objet('b1_cone', transformer(bm_cylindre(0.21, 0.42, 10, r2=0.04), (0, 0.06, 0.18), (math.radians(18), 0, 0)), mat('bonnet'), b1, lisse=True)
    boite('b1_bord', (0.46, 0.42, 0.08), (0, 0, -0.02), 'creme', 0.035, b1)
    sphere('b1_grelot', 0.05, (0, 0.13, 0.4), 'or', b1)
    b2 = vide('bonnet_2', tete, (0, 0, 0.2))
    objet('b2_arceau', transformer(bm_tore(0.22, 0.025, 16, 6, math.pi), (0, 0, 0.0), (math.radians(90), 0, 0)), mat('bonnet'), b2, lisse=True)
    for s in (-1, 1): objet(f'b2_cache_{s}', transformer(bm_sphere(0.08, 10, 7, sx=0.55), (s * 0.23, 0, -0.02)), 'blanc', b2, lisse=True)
    b3 = vide('bonnet_3', tete, (0, 0, 0.36))
    objet('b3_calotte', bm_sphere(0.225, 12, 8, sz=0.6), mat('bonnet'), b3, lisse=True)
    boite('b3_bandeau', (0.47, 0.43, 0.1), (0, 0, -0.04), 'creme', 0.04, b3)
    for s in (-1, 1): sphere(f'b3_oreille_{s}', 0.07, (s * 0.24, 0, -0.1), mat('bonnet'), b3, ech=(0.6, 1, 1.2))
    # écharpes
    e0 = vide('echarpe_0', v, (0, 0, 0.46))
    boite('e0_tour', (0.5, 0.38, 0.09), (0, 0, 0), mat('echarpe', '#f3c12f'), 0.04, e0)
    boite('e0_pan', (0.1, 0.05, 0.26), (0.12, -0.19, -0.13), mat('echarpe'), 0.025, e0, (0, 0, 0))
    e1 = vide('echarpe_1', v, (0, 0, 0.46))
    boite('e1_tour', (0.52, 0.4, 0.11), (0, 0, 0), mat('echarpe'), 0.05, e1)
    boite('e1_pan_a', (0.11, 0.05, 0.3), (-0.1, -0.2, -0.15), mat('echarpe'), 0.025, e1)
    boite('e1_pan_b', (0.11, 0.05, 0.22), (0.03, -0.205, -0.12), mat('echarpe'), 0.025, e1)
    # bras : le droit (côté droit de l'écran) se lève quand le visiteur est admis
    ba = vide('bras_visiteur', v, (0.27, 0, 0.38))
    boite('bras_v_manche', (0.14, 0.15, 0.34), (0.02, 0, -0.15), mat('pull'), 0.045, ba)
    sphere('main_v', 0.075, (0.02, 0, -0.34), 'gant', ba)
    boite('bras_v_g', (0.14, 0.15, 0.3), (-0.29, -0.04, 0.24), mat('pull'), 0.045, v)
    sphere('main_v_g', 0.072, (-0.29, -0.06, 0.08), 'gant', v)
    return v


# ---------------------------------------------------------------- véhicules (origine au sol, avant vers -Y = vers la caméra)
def roue(nom, parent, x, y, r=0.3):
    cylindre(nom, r, 0.2, (x, y, r), 'noir', 14, parent, (0, math.radians(90), 0), biseau=0.04)
    cylindre(nom + '_jante', r * 0.5, 0.21, (x, y, r), 'creme', 10, parent, (0, math.radians(90), 0))


def voiturette():
    c = collection('vehicule_voiturette'); v = vide('vehicule', None, (0, 0, 0))
    carro = mat('carrosserie', '#d94a3f', 0.55)
    boite('caisse', (1.7, 2.3, 0.55), (0, 0, 0.55), carro, 0.14, v)
    boite('capot', (1.6, 0.7, 0.2), (0, -0.75, 0.9), carro, 0.09, v)
    boite('coffre', (1.6, 0.55, 0.28), (0, 0.85, 0.93), carro, 0.09, v)
    boite('pare_brise', (1.45, 0.08, 0.3), (0, -0.38, 1.12), 'bleu_glace', 0.03, v)
    boite('siege', (1.0, 0.4, 0.55), (0, 0.45, 1.0), 'bois_fonce', 0.07, v)
    boite('pare_choc', (1.76, 0.16, 0.16), (0, -1.16, 0.4), 'creme', 0.06, v)
    for s in (-1, 1):
        sphere(f'phare_{s}', 0.11, (s * 0.55, -1.15, 0.72), 'phare', v, ech=(1, 0.5, 1))
        for yy in (-0.72, 0.72): roue(f'roue_{s}_{yy}', v, s * 0.82, yy)
    boite('neige_coffre', (1.2, 0.45, 0.1), (0, 0.88, 1.1), 'neige', 0.05, v)
    visiteur(v, (0, 0.3, 0.9), 1.2)     # plus grand : son visage tombe entre sa pastille (y 1006) et le sous-titre (y 1150)
    lisser_auto(c); return c


def traineau():
    c = collection('vehicule_traineau'); v = vide('vehicule', None, (0, 0, 0))
    carro = mat('carrosserie', '#2f7a52', 0.55)
    for s in (-1, 1):
        boite(f'patin_{s}', (0.09, 2.5, 0.08), (s * 0.72, 0.05, 0.08), 'or', 0.035, v)
        objet(f'patin_courbe_{s}', transformer(bm_tore(0.24, 0.045, 12, 6, math.pi), (s * 0.72, -1.2, 0.32), (0, math.radians(90), math.radians(90))), 'or', v, lisse=True)
        for yy in (-0.6, 0.55): boite(f'montant_{s}_{yy}', (0.07, 0.07, 0.36), (s * 0.72, yy, 0.28), 'or', 0.025, v)
    boite('caisse', (1.6, 2.1, 0.5), (0, 0.15, 0.68), carro, 0.12, v)
    boite('proue', (1.5, 0.5, 0.7), (0, -0.85, 0.85), carro, 0.18, v)
    boite('dossier', (1.6, 0.3, 0.75), (0, 1.1, 1.15), carro, 0.12, v)
    boite('liseré', (1.66, 2.16, 0.07), (0, 0.15, 0.95), 'or', 0.03, v)
    boite('coussin', (1.2, 0.8, 0.14), (0, 0.55, 0.98), 'rouge', 0.06, v)
    boite('paquet_1', (0.4, 0.4, 0.38), (0.45, 0.95, 1.2), 'rouge', 0.05, v)
    boite('ruban_1', (0.42, 0.08, 0.4), (0.45, 0.95, 1.21), 'or', 0.02, v)
    boite('paquet_2', (0.32, 0.32, 0.3), (-0.5, 0.95, 1.15), 'bleu_glace', 0.05, v)
    sphere('grelot', 0.08, (0, -1.12, 1.25), 'or', v)
    visiteur(v, (0, 0.4, 0.9), 1.2)
    lisser_auto(c); return c


def motoneige():
    c = collection('vehicule_motoneige'); v = vide('vehicule', None, (0, 0, 0))
    carro = mat('carrosserie', '#f3c12f', 0.5)
    boite('chenille', (0.8, 1.5, 0.36), (0, 0.45, 0.3), 'noir', 0.14, v)
    boite('carene', (1.15, 1.3, 0.5), (0, -0.55, 0.62), carro, 0.18, v)
    boite('nez', (0.95, 0.5, 0.35), (0, -1.15, 0.5), carro, 0.14, v)
    boite('selle', (0.7, 1.3, 0.25), (0, 0.45, 0.85), 'noir', 0.1, v)
    boite('flanc', (1.25, 1.5, 0.3), (0, 0.4, 0.55), carro, 0.12, v)
    boite('bulle', (0.8, 0.08, 0.32), (0, -0.62, 1.05), 'bleu_glace', 0.035, v)
    boite('guidon', (1.05, 0.07, 0.07), (0, -0.4, 1.05), 'noir', 0.03, v)
    for s in (-1, 1):
        boite(f'ski_{s}', (0.16, 1.1, 0.06), (s * 0.5, -1.0, 0.06), 'noir', 0.03, v)
        boite(f'bras_ski_{s}', (0.07, 0.07, 0.4), (s * 0.48, -1.0, 0.27), 'gris', 0.025, v)
        sphere(f'phare_{s}', 0.09, (s * 0.25, -1.4, 0.6), 'phare', v, ech=(1, 0.5, 1))
    visiteur(v, (0, 0.45, 0.9), 1.2)
    lisser_auto(c); return c


# ---------------------------------------------------------------- guérite (poste du Pôle Nord)
def guerite():
    c = collection('guerite')
    x0 = COIN_GUERITE.x + 0.12; larg = 2.9; prof = 1.9; haut = TOIT_Z - 0.12
    x1 = x0 + larg; cx = (x0 + x1) / 2; y0 = FACADE_Y; cy = y0 + prof / 2
    g = vide('guerite', None, (0, 0, 0))
    boite('socle', (larg + 0.16, prof + 0.16, 0.14), (cx, cy, 0.07), 'creme', 0.04, g)
    bas_f, haut_f = 1.02, haut - 0.1                # grande fenêtre de façade : le visage du Père Noël est visible en entier
    fx0, fx1 = x0 + 0.38, x1 - 0.32
    boite('mur_bas', (larg, 0.14, bas_f), (cx, y0 + 0.07, bas_f / 2), 'marine', 0.03, g)
    boite('mur_haut', (larg, 0.14, haut - haut_f), (cx, y0 + 0.07, (haut + haut_f) / 2), 'marine', 0.03, g)
    boite('montant_g', (fx0 - x0, 0.14, haut_f - bas_f), (x0 + (fx0 - x0) / 2, y0 + 0.07, (bas_f + haut_f) / 2), 'marine', 0.03, g)
    boite('montant_d', (x1 - fx1, 0.14, haut_f - bas_f), (fx1 + (x1 - fx1) / 2, y0 + 0.07, (bas_f + haut_f) / 2), 'marine', 0.03, g)
    for nom, xx in (('mur_gauche', x0 + 0.07), ('mur_droit', x1 - 0.07)): boite(nom, (0.14, prof, haut), (xx, cy, haut / 2), 'marine', 0.03, g)
    boite('mur_fond', (larg, 0.14, haut), (cx, y0 + prof - 0.07, haut / 2), 'marine_fonce', 0.03, g)
    boite('interieur_sol', (larg - 0.2, prof - 0.2, 0.05), (cx, cy, bas_f - 0.6), 'bois_fonce', 0.0, g)
    # cadres blancs, comptoir
    for nom, (sx, sz, x, z) in {'cadre_bas': (fx1 - fx0 + 0.16, 0.08, (fx0 + fx1) / 2, bas_f), 'cadre_haut': (fx1 - fx0 + 0.16, 0.08, (fx0 + fx1) / 2, haut_f),
                                'cadre_g': (0.08, haut_f - bas_f, fx0, (bas_f + haut_f) / 2), 'cadre_d': (0.08, haut_f - bas_f, fx1, (bas_f + haut_f) / 2),
                                'coin_g': (0.1, haut, x0, haut / 2), 'coin_d': (0.1, haut, x1, haut / 2)}.items():
        boite(nom, (sx, 0.18, sz), (x, y0 + 0.06, z), 'creme', 0.03, g)
    boite('comptoir', (fx1 - fx0 + 0.1, 0.42, 0.07), ((fx0 + fx1) / 2, y0 - 0.06, bas_f + 0.02), 'creme', 0.03, g)
    # enseigne (texte dessiné par la page : matériau « enseigne »), cadre jaune
    ens_l, ens_h = larg - 0.5, 0.36
    boite('enseigne_cadre', (ens_l + 0.1, 0.06, ens_h + 0.1), (cx, y0 - 0.02, ENSEIGNE_Z), 'jaune', 0.03, g)
    pl = bmesh.new(); bmesh.ops.create_grid(pl, x_segments=1, y_segments=1, size=0.5)
    for v in pl.verts: v.co = Vector((v.co.x * ens_l, 0, v.co.y * ens_h))
    uv = pl.loops.layers.uv.new('UVMap')
    for f in pl.faces:
        for lp in f.loops: lp[uv].uv = (lp.vert.co.x / ens_l + 0.5, lp.vert.co.z / ens_h + 0.5)
    for f in pl.faces: f.normal_update()
    if list(pl.faces)[0].normal.y > 0: bmesh.ops.reverse_faces(pl, faces=list(pl.faces))
    objet('enseigne', pl, mat('enseigne', '#2a4fb5', 0.6), g, (cx, y0 - 0.055, ENSEIGNE_Z))
    # toit enneigé, débordant
    boite('toit', (larg + 0.5, prof + 0.5, 0.16), (cx, cy - 0.05, haut + 0.08), 'marine_fonce', 0.04, g)
    boite('neige_toit', (larg + 0.6, prof + 0.55, 0.2), (cx, cy - 0.05, haut + 0.25), 'neige', 0.09, g)
    for i in range(7):   # bourrelets et stalactites
        xx = x0 - 0.2 + (larg + 0.4) * i / 6
        sphere(f'bourrelet_{i}', 0.16, (xx, y0 - 0.28, haut + 0.24), 'neige', g, ech=(1.3, 0.9, 0.7))
        if i % 2: objet(f'glacon_{i}', transformer(bm_cylindre(0.03, 0.16, 6, r2=0.003), (xx + 0.1, y0 - 0.27, haut - 0.03), (math.pi, 0, 0)), 'bleu_glace', g)
    # guirlande d'ampoules sous le bord du toit : 4 couleurs, une matière par couleur (clignotement en JS)
    n = 18
    for i in range(n):
        t = i / (n - 1); xx = x0 - 0.15 + (larg + 0.3) * t; zz = haut - 0.02 - 0.09 * math.sin(math.pi * ((t * 3) % 1))
        sphere(f'ampoule_{i:02d}', 0.05, (xx, y0 - 0.25, zz), f'guirlande_{i % 4}', g, seg=8, anneaux=6, ech=(1, 1, 1.3))
    for i in range(n - 1):
        t = (i + 0.5) / (n - 1); xx = x0 - 0.15 + (larg + 0.3) * t
        boite(f'fil_{i}', ((larg + 0.3) / (n - 1), 0.015, 0.015), (xx, y0 - 0.25, haut + 0.02 - 0.09 * math.sin(math.pi * ((t * 3) % 1))), 'vert_fonce', 0.0, g)
    # intérieur : ordinateur rétro, levier rouge, mini sapin
    boite('ordi_boitier', (0.42, 0.36, 0.32), (fx0 + 0.32, y0 + 0.3, bas_f + 0.2), 'beige', 0.05, g, (0, 0, math.radians(20)))
    boite('ordi_ecran', (0.32, 0.02, 0.22), (fx0 + 0.27, y0 + 0.13, bas_f + 0.22), 'ecran_texte', 0.01, g, (0, 0, math.radians(20)))
    boite('ordi_clavier', (0.4, 0.16, 0.04), (fx0 + 0.36, y0 + 0.02, bas_f + 0.07), 'beige', 0.015, g, (0, 0, math.radians(20)))
    levier = vide('levier', g, (fx1 - 0.18, y0 - 0.1, bas_f + 0.06))
    boite('levier_socle', (0.18, 0.14, 0.06), (0, 0, 0), 'noir', 0.02, levier)
    cylindre('levier_tige', 0.02, 0.26, (0, 0, 0.13), 'gris', 8, levier, (math.radians(-18), 0, 0))
    sphere('levier_boule', 0.055, (0, 0.04, 0.26), 'rouge', levier)
    sapin(g, (fx1 - 0.48, y0 - 0.1, bas_f + 0.05), 0.42, 'mini_sapin', boules=6)
    lisser_auto(c); return c


def sapin(parent, loc, h, nom='sapin', boules=10, neige=True):
    s = vide(nom, parent, loc)
    cylindre(f'{nom}_tronc', h * 0.06, h * 0.16, (0, 0, h * 0.08), 'bois_fonce', 8, s, lisse=False)
    for i, (r, z, hh) in enumerate(((0.36, 0.14, 0.42), (0.28, 0.38, 0.36), (0.19, 0.6, 0.32))):
        objet(f'{nom}_etage_{i}', bm_cylindre(r * h, hh * h, 8, r2=0.02 * h, dz=(z + hh / 2) * h), 'vert_sapin', s)
        if neige: objet(f'{nom}_neige_{i}', bm_cylindre(r * h * 0.55, hh * h * 0.35, 8, r2=0.01 * h, dz=(z + hh * 0.82) * h), 'neige', s)
    sphere(f'{nom}_etoile', 0.045 * h, (0, 0, 0.96 * h), 'boule_or', s, seg=8, anneaux=6)
    rng = random.Random(hash(nom) & 0xffff)
    for i in range(boules):
        a = rng.uniform(0, 2 * math.pi); zz = rng.uniform(0.2, 0.75); rr = (0.38 - zz * 0.36) * h
        sphere(f'{nom}_boule_{i}', 0.035 * h, (math.cos(a) * rr, math.sin(a) * rr, zz * h), ('boule_rouge', 'boule_or', 'boule_bleue')[i % 3], s, seg=8, anneaux=5)
    return s


# ---------------------------------------------------------------- barrière : poteau jaune et noir, bras en sucre d'orge
def barriere():
    c = collection('barriere')
    b = vide('barriere', None, (0, 0, 0))
    px, py, pz = PIVOT
    for i in range(5): boite(f'poteau_{i}', (0.24, 0.24, pz / 5 + 0.002), (px, py, pz / 10 + i * pz / 5), 'jaune' if i % 2 == 0 else 'noir', 0.015, b)
    boite('poteau_socle', (0.4, 0.4, 0.1), (px, py, 0.05), 'noir', 0.03, b)
    boite('boitier', (0.36, 0.32, 0.3), (px + 0.05, py, pz), 'jaune', 0.06, b)
    piv = vide('pivot_barriere', b, (px, py, pz))
    longueur = px - BOUT_BARRIERE.x
    n = 11
    for i in range(n):   # bandes rouges et blanches
        cylindre(f'bras_{i:02d}', 0.06, longueur / n + 0.002, (-(i + 0.5) * longueur / n - 0.05, 0, 0), 'rouge' if i % 2 == 0 else 'blanc', 10, piv, (0, math.radians(90), 0))
    objet('crosse', transformer(bm_tore(0.13, 0.06, 12, 8, math.pi * 1.15), (-longueur - 0.05, 0, -0.13), (math.radians(90), 0, math.radians(90))), 'rouge', piv, lisse=True)
    boite('contrepoids', (0.4, 0.2, 0.2), (0.32, 0, 0), 'noir', 0.05, piv)
    boite('contrepoids_bande', (0.12, 0.21, 0.21), (0.32, 0, 0), 'jaune', 0.03, piv)
    lisser_auto(c); return c


# ---------------------------------------------------------------- décor : route pavée enneigée, talus, bornes, sapins, chalets, montagnes
def chalet(nom, loc, l, p, h, mur, rot=0.0):
    ch = vide(nom, None, loc, (0, 0, rot))
    boite(f'{nom}_murs', (l, p, h), (0, 0, h / 2), mur, 0.06, ch)
    toit = bmesh.new()
    a = [toit.verts.new(v) for v in ((-l / 2 - 0.4, -p / 2 - 0.4, h), (l / 2 + 0.4, -p / 2 - 0.4, h), (0, -p / 2 - 0.4, h + l * 0.45),
                                     (-l / 2 - 0.4, p / 2 + 0.4, h), (l / 2 + 0.4, p / 2 + 0.4, h), (0, p / 2 + 0.4, h + l * 0.45))]
    for f in ((0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)): toit.faces.new([a[i] for i in f])
    bmesh.ops.recalc_face_normals(toit, faces=toit.faces)
    objet(f'{nom}_toit', toit, 'neige', ch)
    for i, fx in enumerate((-l * 0.25, l * 0.25)):
        boite(f'{nom}_fenetre_{i}', (l * 0.2, 0.06, h * 0.3), (fx, -p / 2 - 0.02, h * 0.5), 'fenetre', 0.02, ch)
    boite(f'{nom}_porte', (l * 0.16, 0.06, h * 0.5), (0, -p / 2 - 0.02, h * 0.25), 'bois_fonce', 0.02, ch)
    boite(f'{nom}_cheminee', (0.5, 0.5, 1.2), (l * 0.22, 0.3, h + l * 0.3), 'chalet_rouge', 0.05, ch)
    return ch


def decor():
    c = collection('decor')
    # sol enneigé
    sol = bmesh.new(); bmesh.ops.create_grid(sol, x_segments=1, y_segments=1, size=1)
    transformer(sol, (0, 200, 0), echelle=(400, 400, 1))
    objet('sol_neige', sol, 'neige_bleue')
    # route pavée (texture), de la caméra jusqu'au fond, vers le point de fuite
    img = image_pave(); m = mat_texture('pave_neige', img)
    rt = bmesh.new(); uv = rt.loops.layers.uv.new('UVMap'); larg = 3.6
    pas = [4 + i * 2 for i in range(0, 50)] + [104 + i * 8 for i in range(0, 25)]
    rangs = []
    for y in pas:
        xc = route_x(y); rangs.append((rt.verts.new((xc - larg / 2, y, 0.012)), rt.verts.new((xc + larg / 2, y, 0.012)), y))
    for (a, b, y1), (c2, d, y2) in zip(rangs, rangs[1:]):
        f = rt.faces.new((a, b, d, c2))
        for lp, (u, v) in zip(f.loops, ((0, y1 / larg), (1, y1 / larg), (1, y2 / larg), (0, y2 / larg))): lp[uv].uv = (u * 1.0, v * 1.0)
    objet('route', rt, m)
    # bordures de neige le long de la route, bornes jaunes et noires
    rng = random.Random(3)
    for cote in (-1, 1):
        y = 5.0
        while y < 95:
            if not (cote > 0 and 12.0 < y < 18.4):
                xc = route_x(y) + cote * (larg / 2 + 0.55 + rng.uniform(0, 0.25))
                sphere(f'talus_{cote}_{y:.1f}', 0.75, (xc, y, 0.0), 'neige', None, seg=10, anneaux=6, ech=(1.1, rng.uniform(1.2, 1.8), rng.uniform(0.38, 0.55)))
            y += rng.uniform(1.2, 1.8) * (1 + y / 40)
        for i, y in enumerate((8.0, 10.5, 21.0, 25.5, 31.0, 38.0)):
            if cote > 0 and y < 20: continue
            xc = route_x(y) + cote * (larg / 2 + 0.15)
            for k in range(3): cylindre(f'borne_{cote}_{i}_{k}', 0.11, 0.24, (xc, y, 0.12 + k * 0.24), 'jaune' if k % 2 == 0 else 'noir', 10)
            sphere(f'borne_neige_{cote}_{i}', 0.12, (xc, y, 0.74), 'neige', None, seg=10, anneaux=6, ech=(1, 1, 0.5))
    # pilier d'entrée rayé rouge et jaune, à gauche, avec son étoile
    px, py = route_x(13.6) - larg / 2 - 0.9, 13.6
    for k in range(8): boite(f'pilier_{k}', (0.46, 0.46, 0.34), (px, py, 0.17 + k * 0.34), 'rouge' if k % 2 == 0 else 'jaune', 0.03)
    boite('pilier_chapeau', (0.6, 0.6, 0.14), (px, py, 2.79), 'neige', 0.05)
    sphere('pilier_etoile', 0.2, (px, py, 3.05), 'boule_or', None, seg=10, anneaux=7)
    # bonhomme de neige, lampadaires
    bonhomme(None, (route_x(22) - 3.3, 22.5, 0), 1.0)
    for i, y in enumerate((19.0, 30.0, 44.0, 62.0)):
        xl = route_x(y) - larg / 2 - 1.1
        cylindre(f'lampe_mat_{i}', 0.07, 2.8, (xl, y, 1.4), 'vert_fonce', 8)
        boite(f'lampe_tete_{i}', (0.34, 0.34, 0.42), (xl, y, 3.0), 'vert_fonce', 0.05)
        boite(f'lampe_verre_{i}', (0.26, 0.36, 0.3), (xl, y, 3.0), 'lanterne', 0.03)
        boite(f'lampe_neige_{i}', (0.42, 0.42, 0.08), (xl, y, 3.25), 'neige', 0.035)
    # sapins décorés
    for i, (x, y, h) in enumerate(((-5.5, 18, 3.6), (-4.2, 27, 4.2), (-7.5, 33, 5.0), (-3.6, 40, 3.8), (-9, 48, 5.5), (-5, 56, 4.5),
                                   (5.6, 21, 3.8), (7.6, 27, 4.8), (5.0, 33, 4.0), (9.5, 40, 5.5), (4.6, 48, 4.2), (8, 60, 5))):
        sapin(None, (route_x(y) + x, y, 0), h, f'sapin_{i:02d}', boules=8)
    for i in range(26):   # forêt du fond (sans boules)
        x = rng.uniform(-45, 45); y = rng.uniform(64, 115)
        if abs(x - route_x(y)) < 6: continue
        sapin(None, (x, y, 0), rng.uniform(4.5, 8), f'foret_{i:02d}', boules=0)
    # chalets enneigés aux fenêtres allumées
    murs = ['chalet_rouge', 'chalet_brun', 'chalet_vert', 'chalet_bleu', 'chalet_creme']
    for i, (x, y, l) in enumerate(((-26, 92, 7), (-14, 100, 8), (-4, 112, 6.5), (12, 104, 7.5), (24, 94, 8.5), (36, 110, 7), (-38, 106, 9), (2, 92, 5.5))):
        chalet(f'chalet_{i}', (x, y, 0), l, l * 0.8, l * 0.62, murs[i % 5], rng.uniform(-0.25, 0.25))
    # montagnes au loin
    for i, (x, y, r, h) in enumerate(((-170, 360, 120, 42), (-70, 410, 140, 52), (40, 380, 130, 44), (150, 400, 140, 50), (250, 350, 110, 36),
                                       (-20, 330, 90, 30), (95, 320, 80, 26), (-120, 310, 85, 28))):
        rz = rng.uniform(0, 1)
        objet(f'montagne_{i}', bm_cylindre(r, h, 7, r2=r * 0.06, dz=h / 2), 'montagne', None, (x, y, -1), (0, 0, rz))
        objet(f'montagne_neige_{i}', bm_cylindre(r * 0.4, h * 0.4, 7, r2=r * 0.05, dz=h * 0.8), 'neige', None, (x, y, -0.95), (0, 0, rz))
    lisser_auto(c, 35)
    fusionner(c, 'decor', garder=('route', 'sol_neige'))
    return c


def bonhomme(parent, loc, h=1.0, nom='bonhomme'):
    b = vide(nom, parent, loc)
    sphere(f'{nom}_bas', 0.42 * h, (0, 0, 0.36 * h), 'neige', b, seg=14, anneaux=9)
    sphere(f'{nom}_milieu', 0.32 * h, (0, 0, 0.92 * h), 'neige', b, seg=14, anneaux=9)
    sphere(f'{nom}_tete', 0.24 * h, (0, 0, 1.36 * h), 'neige', b, seg=14, anneaux=9)
    for s in (-1, 1): sphere(f'{nom}_oeil_{s}', 0.035 * h, (s * 0.08 * h, -0.21 * h, 1.42 * h), 'charbon', b, seg=8, anneaux=5)
    objet(f'{nom}_nez', transformer(bm_cylindre(0.045 * h, 0.22 * h, 8, r2=0.004), (0, -0.32 * h, 1.36 * h), (math.radians(90), 0, 0)), 'carotte', b)
    for k in range(3): sphere(f'{nom}_bouton_{k}', 0.035 * h, (0, -0.31 * h, (0.8 + k * 0.13) * h), 'charbon', b, seg=8, anneaux=5)
    boite(f'{nom}_echarpe', (0.5 * h, 0.5 * h, 0.09 * h), (0, 0, 1.16 * h), 'rouge', 0.04 * h, b)
    boite(f'{nom}_pan', (0.1 * h, 0.05 * h, 0.3 * h), (0.12 * h, -0.24 * h, 1.02 * h), 'rouge', 0.02 * h, b)
    cylindre(f'{nom}_chapeau', 0.18 * h, 0.26 * h, (0, 0, 1.68 * h), 'noir', 12, b)
    cylindre(f'{nom}_bord', 0.27 * h, 0.03 * h, (0, 0, 1.56 * h), 'noir', 12, b)
    for s in (-1, 1): cylindre(f'{nom}_bras_{s}', 0.02 * h, 0.5 * h, (s * 0.42 * h, 0, 1.0 * h), 'bois_fonce', 6, b, (0, math.radians(s * 60), 0), lisse=False)
    return b


def renne():
    c = collection('renne'); r = vide('renne', None, (0, 0, 0))
    boite('renne_corps', (0.5, 1.2, 0.55), (0, 0, 1.05), 'brun_renne', 0.16, r)
    boite('renne_ventre', (0.42, 0.9, 0.2), (0, 0, 0.86), 'brun_clair', 0.08, r)
    for i, (x, y) in enumerate(((-0.16, -0.42), (0.16, -0.42), (-0.16, 0.42), (0.16, 0.42))):
        p = vide(f'patte_{i}', r, (x, y, 0.9))
        boite(f'patte_{i}_os', (0.12, 0.12, 0.8), (0, 0, -0.4), 'brun_renne', 0.04, p)
        boite(f'sabot_{i}', (0.14, 0.15, 0.1), (0, 0, -0.84), 'noir', 0.03, p)
    cou = vide('cou', r, (0, -0.5, 1.2))
    boite('renne_cou', (0.24, 0.24, 0.5), (0, -0.05, 0.2), 'brun_renne', 0.08, cou, (math.radians(-25), 0, 0))
    boite('renne_tete', (0.32, 0.46, 0.3), (0, -0.2, 0.5), 'brun_renne', 0.1, cou)
    sphere('renne_nez', 0.07, (0, -0.44, 0.5), 'nez_renne', cou)
    for s in (-1, 1):
        sphere(f'renne_oeil_{s}', 0.03, (s * 0.15, -0.3, 0.58), 'noir', cou, seg=8, anneaux=5)
        bois = vide(f'bois_{s}', cou, (s * 0.1, -0.12, 0.64), (0, math.radians(s * 25), 0))
        cylindre(f'bois_{s}_a', 0.025, 0.42, (0, 0, 0.21), 'brun_clair', 6, bois)
        cylindre(f'bois_{s}_b', 0.02, 0.2, (s * 0.06, -0.05, 0.3), 'brun_clair', 6, bois, (math.radians(30), math.radians(s * 50), 0))
        cylindre(f'bois_{s}_c', 0.02, 0.18, (s * 0.04, 0.06, 0.38), 'brun_clair', 6, bois, (math.radians(-35), math.radians(s * 35), 0))
    sphere('renne_queue', 0.08, (0, 0.62, 1.18), 'creme', r)
    boite('renne_collier', (0.28, 0.28, 0.07), (0, -0.55, 1.28), 'rouge', 0.03, r)
    sphere('renne_grelot', 0.05, (0, -0.68, 1.22), 'or', r)
    lisser_auto(c); return c


# ---------------------------------------------------------------- export glTF
def exporter(col, nom):
    bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o: o.select_set(False)
    obs = [o for o in col.all_objects]
    for o in obs: o.select_set(True)
    f = os.path.join(SORTIE_3D, nom + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_extras=False, export_animations=False,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT')
    print(f'  {nom}.glb : {len(obs)} objets, {os.path.getsize(f) // 1024} Ko')


def gltf(v):   # Blender (x, y, z) -> glTF (x, z, -y)
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def ecrire_scene():
    cible = CAM + AVANT * 100
    stop = ARRET
    rep = {
        'camera': {'fov': FOV_V, 'position': gltf(CAM), 'cible': gltf(cible), 'pres': 0.3, 'loin': 900},
        'route': {'direction': gltf(ROUTE_DIR), 'arret': gltf(stop), 'depart': gltf(Vector((route_x(stop.y + 70), stop.y + 70, 0))),
                  'sortie_admis': gltf(Vector((route_x(stop.y - 9.5), stop.y - 9.5, 0))), 'demi_tour_retour': gltf(Vector((route_x(stop.y + 40), stop.y + 40, 0)))},
        'barriere': {'pivot': gltf(PIVOT), 'bout': gltf(BOUT_BARRIERE)},
        'pere_noel': {'tete': gltf(TETE_PN)},
        'renne': {'depart': gltf(Vector((route_x(34) - 16, 34, 0))), 'arrivee': gltf(Vector((route_x(34) + 16, 34, 0)))},
        'reperes_pixels': {'point_de_fuite': [round(c) for c in projeter(CAM + ROUTE_DIR * 1e5)], 'arret_vehicule': [round(c) for c in projeter(ARRET + Vector((0, 0, 0.85)))],
                           'pivot_barriere': [round(c) for c in projeter(PIVOT)], 'bout_barriere': [round(c) for c in projeter(BOUT_BARRIERE)],
                           'tete_pere_noel': [round(c) for c in projeter(TETE_PN)], 'bas_guerite': [round(c) for c in projeter(COIN_GUERITE)],
                           'enseigne': [round(c) for c in projeter(Vector((COIN_GUERITE.x + 1.5, FACADE_Y, ENSEIGNE_Z)))]},
        'lumiere': {'soleil': gltf(Vector((7, -5, 6))), 'couleur_soleil': '#ffcf94', 'ciel': '#c4d8ff', 'sol': '#a9b3d4', 'brouillard': '#f4d9c6'},
    }
    with open(os.path.join(SORTIE_3D, 'scene.json'), 'w', encoding='utf-8') as f: json.dump(rep, f, ensure_ascii=False, indent=1)
    print('  scene.json :', rep['reperes_pixels'])


# ---------------------------------------------------------------- ciel (dégradé doux et nuages) + variante aurore (nuit magique)
def ciels():
    import numpy as np
    from PIL import Image, ImageFilter
    w, h = 540, 960
    rng = np.random.default_rng(12)
    def bruit(echelle, oct=4):
        acc = np.zeros((h, w))
        for o in range(oct):
            s = echelle * 2 ** o; g = rng.random((int(h / s) + 3, int(w / s) + 3))
            im = Image.fromarray((g * 255).astype('uint8')).resize((w + int(2 * s), h + int(2 * s)), Image.BICUBIC)
            acc += np.asarray(im, dtype=float)[:h, :w] / 255 / 2 ** o
        return acc / acc.max()
    y = np.linspace(0, 1, h)[:, None]
    # fin d'après-midi d'hiver : bleu franc en haut, pêche doré vers l'horizon (y 880 / 1920), plus de couleur que le blanc d'avant
    arrets = [(0.0, (0x2f, 0x6c, 0xd0)), (0.22, (0x5a, 0x95, 0xe6)), (0.36, (0xa8, 0xc8, 0xf0)), (0.43, (0xff, 0xd9, 0xb0)), (0.5, (0xff, 0xc2, 0x8e)), (1.0, (0xf6, 0xb4, 0x8c))]
    ys = [a for a, _ in arrets]; fond = np.stack([np.interp(y[:, 0], ys, [c[k] for _, c in arrets]) for k in range(3)], -1)[:, None, :]
    fond = np.broadcast_to(fond, (h, w, 3)).copy()
    n = bruit(70)
    nuages = np.clip((n - 0.55) * 3.2, 0, 1) * np.clip(1 - np.abs(y - 0.27) * 2.6, 0, 1)
    teinte = np.array([255, 236, 226]) * (1 - y[..., None]) + np.array([255, 214, 190]) * y[..., None]   # nuages éclairés par le soleil bas
    img = fond * (1 - nuages[..., None] * 0.7) + teinte * nuages[..., None] * 0.7
    Image.fromarray(img.astype('uint8')).filter(ImageFilter.GaussianBlur(2)).resize((1080, 1920), Image.BICUBIC).save(os.path.join(SORTIE_3D, 'ciel.jpg'), quality=88)
    # aurore : nuit bleu profond, rubans verts et violets, étoiles
    haut, bas = np.array([0x0b, 0x12, 0x3a]), np.array([0x3a, 0x3f, 0x82])
    nuit = haut * (1 - y[..., None]) + bas * y[..., None]; nuit = np.broadcast_to(nuit, (h, w, 3)).copy()
    xx = np.linspace(0, 1, w)[None, :]
    for k, (coul, y0, amp, ph) in enumerate(((np.array([90, 255, 170]), 0.28, 0.07, 0.0), (np.array([170, 120, 255]), 0.2, 0.05, 1.7), (np.array([110, 230, 255]), 0.36, 0.06, 3.1))):
        centre = y0 + amp * np.sin(xx * 6.0 + ph) + 0.03 * np.sin(xx * 17 + ph * 2)
        bande = np.exp(-((y - centre) / 0.035) ** 2) * (0.55 + 0.45 * bruit(40, 2))
        rideau = np.clip((centre - y) / 0.25 + 1, 0, 1) * np.exp(-np.clip(centre - y, 0, None) / 0.12) * 0.35
        nuit += (bande[..., None] * 0.9 + rideau[..., None] * (bande.max())) * coul * 0.55
    etoiles = (rng.random((h, w)) > 0.9975) * rng.uniform(0.5, 1, (h, w)) * np.clip(1 - y * 1.6, 0, 1)
    nuit += etoiles[..., None] * 255
    Image.fromarray(np.clip(nuit, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)).resize((1080, 1920), Image.BICUBIC).save(os.path.join(SORTIE_3D, 'ciel_aurore.jpg'), quality=88)
    print('  ciel.jpg, ciel_aurore.jpg')


# ---------------------------------------------------------------- rendus Cycles (icônes 2D, aperçu de contrôle)
def preparer_rendu(l, h, echantillons=48, transparent=True):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = echantillons
    try: s.cycles.use_denoising = True
    except Exception: pass
    s.render.resolution_x = l; s.render.resolution_y = h; s.render.resolution_percentage = 100
    s.render.film_transparent = transparent; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.view_settings.view_transform = 'Standard'
    if not s.world: s.world = bpy.data.worlds.new('monde')
    s.world.use_nodes = True; bg = s.world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.75, 0.82, 0.95, 1); bg.inputs['Strength'].default_value = 0.9
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o, do_unlink=True)
    sol = bpy.data.lights.new('soleil', 'SUN'); sol.energy = 3.2; sol.angle = math.radians(8); sol.color = (1, 0.92, 0.82)
    so = bpy.data.objects.new('soleil', sol); bpy.context.scene.collection.objects.link(so); so.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-30))
    return s


def icone(nom, construire, distance=2.4, angle=(72, 0, 25), cible=(0, 0, 0.35), taille=256):
    vider(); MATS.clear(); global COL
    col = collection('icone'); construire()
    s = preparer_rendu(taille, taille, 48, True)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.scene.collection.objects.link(cam); s.camera = cam
    cam.data.lens = 85
    d = Euler([math.radians(a) for a in angle]).to_matrix() @ Vector((0, 0, distance))
    cam.location = Vector(cible) + d; cam.rotation_euler = Euler([math.radians(a) for a in angle])
    s.render.filepath = os.path.join(SORTIE_UI, nom + '.png')
    bpy.ops.render.render(write_still=True)
    print('  ui/' + nom + '.png')


def flocon(parent, r=0.5, materiau='bleu_glace', loc=(0, 0, 0.4)):
    f = vide('flocon', parent, loc, (math.radians(90), 0, 0))
    for k in range(6):
        a = k * math.pi / 3; br = vide(f'branche_{k}', f, (0, 0, 0), (0, 0, a))
        boite(f'b{k}', (r, 0.07 * r * 2, 0.06), (r / 2, 0, 0), materiau, 0.025, br)
        for t in (0.45, 0.72):
            for sgn in (-1, 1): boite(f'b{k}_{t}_{sgn}', (0.32 * r, 0.06 * r * 2, 0.05), (t * r + 0.08 * r, sgn * 0.12 * r, 0), materiau, 0.02, br, (0, 0, sgn * math.radians(55)))
    sphere('coeur', 0.12 * r, (0, 0, 0), materiau, f)
    return f


def icones():
    def lutin():
        r = vide('lutin', None, (0, 0, 0))
        boite('tete', (0.5, 0.46, 0.48), (0, 0, 0.35), 'peau', 0.12, r)
        yeux_et_nez(r, -0.232, 0.4)
        boite('sourire', (0.12, 0.02, 0.03), (0, -0.232, 0.24), 'rouge_fonce', 0.01, r)
        for s in (-1, 1): objet(f'oreille_{s}', transformer(bm_cylindre(0.08, 0.24, 6, r2=0.01), (s * 0.3, 0, 0.42), (0, math.radians(s * 70), 0)), 'peau', r)
        boite('bord', (0.56, 0.52, 0.1), (0, 0, 0.6), 'rouge', 0.04, r)
        objet('chapeau', transformer(bm_cylindre(0.25, 0.55, 10, r2=0.03), (0.06, 0.05, 0.88), (math.radians(10), math.radians(-20), 0)), 'vert', r, lisse=True)
        sphere('grelot', 0.06, (0.18, 0.1, 1.14), 'or', r)
    icone('meilleur_lutin', lutin, 3.9, (78, 0, 18), (0.03, 0, 0.66))
    icone('bonhomme', lambda: bonhomme(None, (0, 0, 0), 0.9), 4.3, (80, 0, 15), (0, 0, 0.86))
    def charbon():
        rng = random.Random(4)
        for i in range(5):
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.22)
            for v in bm.verts: v.co *= rng.uniform(0.75, 1.15)
            objet(f'c{i}', bm, mat('charbon', PALETTE['charbon'], 0.55), None, (rng.uniform(-0.25, 0.25), rng.uniform(-0.2, 0.2), 0.18 + (i == 4) * 0.25))
    icone('charbon', charbon, 2.6, (65, 0, 25), (0, 0, 0.2))
    def couronne():
        r = vide('couronne', None, (0, 0, 0))
        cylindre('anneau', 0.42, 0.22, (0, 0, 0.2), 'or', 16, r, biseau=0.03)
        for k in range(5):
            a = k * 2 * math.pi / 5 + 0.3
            objet(f'pointe_{k}', transformer(bm_cylindre(0.1, 0.28, 4, r2=0.01), (math.cos(a) * 0.38, math.sin(a) * 0.38, 0.45)), 'or', r)
            sphere(f'perle_{k}', 0.05, (math.cos(a) * 0.38, math.sin(a) * 0.38, 0.6), 'creme', r)
            sphere(f'gemme_{k}', 0.06, (math.cos(a + 0.63) * 0.43, math.sin(a + 0.63) * 0.43, 0.2), ('rouge', 'bleu_glace')[k % 2], r)
    icone('cadeau_lutin_chef', couronne, 3.0, (68, 0, 20), (0, 0, 0.3))
    icone('cadeau_plus_1', lambda: flocon(None, 0.55), 3.0, (75, 0, 0), (0, 0, 0.4))
    def plusieurs():
        flocon(None, 0.42, 'violet', (-0.2, 0.1, 0.5)); flocon(None, 0.3, 'bleu_glace', (0.35, -0.15, 0.25))
    icone('cadeau_plus_5', plusieurs, 3.2, (75, 0, 0), (0.05, 0, 0.38))
    def fleche():
        r = vide('fleche', None, (0, 0, 0), (0, 0, math.radians(20)))
        boite('tige', (0.26, 0.2, 0.55), (0, 0, 0.3), 'or', 0.06, r)
        pt = bmesh.new(); a = [pt.verts.new(v) for v in ((-0.36, -0.1, 0.58), (0.36, -0.1, 0.58), (0, -0.1, 0.98), (-0.36, 0.1, 0.58), (0.36, 0.1, 0.58), (0, 0.1, 0.98))]
        for f in ((0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)): pt.faces.new([a[i] for i in f])
        bmesh.ops.recalc_face_normals(pt, faces=pt.faces)
        bmesh.ops.bevel(pt, geom=list(pt.edges), offset=0.03, segments=2, profile=0.5, affect='EDGES')
        objet('pointe', pt, 'or', r)
    icone('cadeau_en_tete', fleche, 3.0, (82, 0, 0), (0, 0, 0.5))
    def avalanche():
        rng = random.Random(9)
        sphere('boule', 0.36, (0, 0, 0.36), 'neige', None, seg=16, anneaux=10)
        for i in range(9):
            sphere(f'eclat_{i}', rng.uniform(0.06, 0.13), (rng.uniform(-0.6, 0.6), rng.uniform(-0.3, 0.3), rng.uniform(0.05, 0.6)), 'neige', None, seg=10, anneaux=6)
        flocon(None, 0.18, 'bleu_glace', (0.45, -0.3, 0.72))
    icone('cadeau_avalanche', avalanche, 3.2, (72, 0, 15), (0, 0, 0.36))


def apercu():
    """rendu Cycles de la scène complète vue par la caméra du live, avec les repères de mise en page"""
    s = preparer_rendu(540, 960, 24, False)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.scene.collection.objects.link(cam); s.camera = cam
    cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24; cam.data.lens = 12 / math.tan(math.radians(FOV_V / 2))
    cam.location = CAM; cam.rotation_euler = (math.pi / 2 - TANGAGE, 0, 0)
    cam.data.clip_end = 900
    import tempfile
    f = os.path.join(tempfile.gettempdir(), 'apercu_village.png'); s.render.filepath = f
    bpy.ops.render.render(write_still=True)
    from PIL import Image, ImageDraw
    im = Image.open(f).convert('RGB').resize((1080, 1920)); d = ImageDraw.Draw(im)
    for nom, (x, y) in {'fuite': (400, 880), 'arret': (440, 1180), 'pivot': (690, 1240), 'bout': (300, 1240), 'tete': (860, 1080), 'guerite': (640, 1330), 'enseigne': (860, 1250)}.items():
        d.line((x - 20, y, x + 20, y), fill=(255, 0, 255), width=3); d.line((x, y - 20, x, y + 20), fill=(255, 0, 255), width=3); d.text((x + 8, y + 6), nom, fill=(255, 0, 255))
    for y in (820, 950, 960, 1330, 1350): d.line((0, y, 40, y), fill=(0, 160, 255), width=3)
    sortie = os.path.join(tempfile.gettempdir(), 'apercu_village_reperes.png'); im.save(sortie)
    print('  aperçu :', sortie)


def main():
    print('Village du Pôle Nord : construction…')
    vider(); MATS.clear()
    pere_noel(); exporter(bpy.data.collections['pere_noel'], 'pere_noel')
    guerite(); exporter(bpy.data.collections['guerite'], 'guerite')
    barriere(); exporter(bpy.data.collections['barriere'], 'barriere')
    decor(); exporter(bpy.data.collections['decor'], 'decor')
    for f, nom in ((voiturette, 'vehicule_voiturette'), (traineau, 'vehicule_traineau'), (motoneige, 'vehicule_motoneige'), (renne, 'renne')):
        col = f(); exporter(col, nom); supprimer(col)   # noms libérés : chaque GLB garde des noms de nœuds propres
    ecrire_scene()
    if '--apercu' in sys.argv:   # un véhicule à l'arrêt, tourné face à la caméra le long de la route
        voiturette(); v = bpy.data.objects['vehicule']
        v.location = ARRET; v.rotation_euler = (0, 0, math.atan2(-ROUTE_DIR.x, ROUTE_DIR.y))
        apercu()
    ciels()
    if '--sans-icones' not in sys.argv: icones()
    print('Terminé.')


if __name__ == '__main__':
    main()
