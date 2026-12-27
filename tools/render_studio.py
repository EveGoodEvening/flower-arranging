"""Bake the studio surfaces, or photograph a bouquet with Blender 5 / Cycles.

Run with Blender in background mode or the bpy Python wheel. The GLB comes
from tools/catalog.html. Coordinates here use Blender's Z-up convention.
"""
from math import cos, sin, pi
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
DRAFT = "--draft" in sys.argv
OUTPUT = ROOT / ("dist/draft" if DRAFT else "public/studio")
rng = Random(137)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 8 if DRAFT else 48
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.threads_mode = "FIXED"
scene.render.threads = 6
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 94
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("Sky")
scene.world = world
sky = world.node_tree.nodes["Background"]
sky.inputs["Color"].default_value = (.78, .87, 1, 1)
sky.inputs["Strength"].default_value = .58


def surface(name, low, high, frequency, relief):
    """Mineral plaster and cotton use different noise scales."""
    mat = bpy.data.materials.new(name)
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    diffuse = nodes["Principled BSDF"]
    diffuse.inputs["Roughness"].default_value = .84
    coords = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = frequency
    noise.inputs["Detail"].default_value = 7
    noise.inputs["Roughness"].default_value = .66
    noise.inputs["Distortion"].default_value = .18
    link(coords.outputs["Object"], noise.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    for marker, pos, color in zip(ramp.color_ramp.elements, (.29, .71), (low, high)):
        marker.position = pos
        marker.color = (*color, 1)
    link(noise.outputs["Fac"], ramp.inputs[0])
    link(ramp.outputs[0], diffuse.inputs["Base Color"])
    tooth = nodes.new("ShaderNodeTexNoise")
    tooth.inputs["Scale"].default_value = 92
    tooth.inputs["Detail"].default_value = 2
    link(coords.outputs["Object"], tooth.inputs[0])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = relief
    bump.inputs["Distance"].default_value = .014
    link(tooth.outputs["Fac"], bump.inputs["Height"])
    link(bump.outputs["Normal"], diffuse.inputs["Normal"])
    return mat


def oak_surface():
    """Map one continuous piece of oak into the eight-metre camera square."""
    mat = bpy.data.materials.new("Oiled oak")
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    diffuse = nodes["Principled BSDF"]
    diffuse.inputs["Roughness"].default_value = .59
    coords = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeVectorMath")
    mapping.operation = "MULTIPLY_ADD"
    mapping.inputs[1].default_value = (.125, .125, 0)
    mapping.inputs[2].default_value = (.5, .7, 0)
    link(coords.outputs["Object"], mapping.inputs[0])
    wood = nodes.new("ShaderNodeTexImage")
    wood.image = bpy.data.images.load(str(ROOT / "tools/textures/oak.webp"))
    link(mapping.outputs[0], wood.inputs[0])
    wash = nodes.new("ShaderNodeHueSaturation")
    wash.inputs["Saturation"].default_value = .74
    wash.inputs["Value"].default_value = .88
    link(wood.outputs["Color"], wash.inputs["Color"])
    link(wash.outputs["Color"], diffuse.inputs["Base Color"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .38
    bump.inputs["Distance"].default_value = .017
    link(wood.outputs["Color"], bump.inputs["Height"])
    link(bump.outputs["Normal"], diffuse.inputs["Normal"])
    return mat


def mesh(name, verts, faces, mat=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    if mat:
        data.materials.append(mat)
    return obj


def quad(name, a, b, c, d, mat=None):
    return mesh(name, (a, b, c, d), [(0, 1, 2, 3)], mat)


plaster = surface("Limewash", (.53, .47, .375), (.73, .68, .592), 3.2, .28)
oak = oak_surface()
linen = surface("Voile", (.8, .74, .65), (.96, .93, .86), 30, .08)
fabric = linen.node_tree.nodes["Principled BSDF"]
fabric.inputs["Sheen Weight"].default_value = .35
fabric.inputs["Emission Color"].default_value = (1, .95, .82, 1)
fabric.inputs["Emission Strength"].default_value = .68
wall = quad("Wall", (-8, 2.4, -.1), (8, 2.4, -.1), (8, 2.4, 7), (-8, 2.4, 7), plaster)
table = quad("Table", (-8, -8, 0), (8, -8, 0), (8, 2.4, 0), (-8, 2.4, 0), oak)

# The curtain has full-depth folds, a turning edge and a slightly bowed hem.
verts = []
faces = []
cols, rows = 360, 80
for j in range(rows + 1):
    v = j / rows
    for i in range(cols + 1):
        u = i / cols
        wave = u * 51 + .8 * sin(u * 11 + v * 3) + .5 * sin(u * 7 - v * 5)
        x = -4.7 + u * 3.21 + .15 * sin(v * 4 - 1) + .045 * sin(wave)
        y = 2.11 + .16 * sin(wave) + .041 * sin(2 * wave + .35) + .04 * cos(4 * v + 10 * u)
        z = -.04 + v * 5.3
        verts.append((x, y, z))
        if i and j:
            k = j * (cols + 1) + i
            faces.append((k - cols - 2, k - cols - 1, k, k - 1))
curtain = mesh("Linen curtain", verts, faces, linen)
for polygon in curtain.data.polygons:
    polygon.use_smooth = True

# The window sash and the tree outside are blockers seen only by light rays.
sun_vector = Vector((-1.15, -1, 1.32))


def blocker(obj):
    obj.visible_camera = False
    obj.visible_diffuse = False
    obj.visible_glossy = False


def screen(x, z, depth):
    return Vector((x, 2.4, z)) + sun_vector * depth


def sash(start, end, width, distance):
    a, b = screen(*start, distance), screen(*end, distance)
    n = (b - a).cross(Vector((0, 1, 0))).normalized() * width / 2
    blocker(quad("Sash", a + n, a - n, b - n, b + n))


sash((-4.5, 2.73), (13, -5.62), .19, 5.5)
sash((2.68, -8), (1.73, 6), .24, 6.6)
sash((-4, 5.76), (5, 1.63), 1.9, 3.56)
sash((-5, -3.6), (19, -10.7), 1.8, 10.2)
sash((-4.74, -9), (-4.1, 5), .7, 7.56)


def spray(start, angle, length, depth, width, order):
    """Grow a curved shoot with opposite leaves, seen as a penumbra on the wall."""
    a = Vector(start)
    bend = rng.uniform(-.57, .57)
    for i in range(8):
        t = i / 8
        theta = angle + bend * t + rng.uniform(-.11, .11)
        b = a + Vector((cos(theta), sin(theta))) * (length / 8)
        sash(a, b, width * (1 - .78 * t), depth)
        if order and i in (1, 3, 5, 7):
            side = 1 if i in (1, 5) else -1
            spray(b, theta + side * rng.uniform(.48, 1.15), length * rng.uniform(.34, .6),
                  depth + rng.uniform(-.16, .21), width * .54, order - 1)
        if order == 0 and i > 0:
            theta += (1 if i % 2 else -1) * rng.uniform(.5, 1.48)
            n = Vector((cos(theta), 0, sin(theta)))
            across = Vector((-sin(theta), 0, cos(theta)))
            scale = rng.uniform(.14, .38) * (1 - t * .25)
            spread = rng.uniform(.11, .31)
            p = screen(*b, depth)
            points = []
            for j in range(14):
                arc = j * pi / 7
                points.append(p + scale * (.5 * (1 - cos(arc)) * n + spread * sin(arc) * across))
            blocker(mesh("Leaf", points, [tuple(range(14))]))
        a = b


spray((3.45, 3.4), -2.02, 2.12, .94, .069, 2)
spray((3.12, .31), 2.9, 1.55, .91, .035, 2)
spray((-.5, 4.22), -1.45, 1.54, 2.12, .047, 2)
spray((-3.8, 3.15), -.45, 1.97, 1.18, .04, 2)
spray((-.52, -3.43), .45, 1.83, 4.8, .051, 2)


def light(name, kind, energy, color, position, size):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "SUN":
        data.angle = size
    else:
        data.shape = "DISK"
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location = position
    obj.rotation_euler = (-obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)


light("Sun", "SUN", 7.45, (1, .91, .77), sun_vector, .024)
light("Window", "AREA", 85, (1, .94, .855), (-3.9, -.6, 3.36), 4.5)
camera = bpy.data.cameras.new("Orthographic")
camera.type = "ORTHO"
camera.ortho_scale = 8
scene.camera = bpy.data.objects.new("Camera", camera)
scene.collection.objects.link(scene.camera)


def bake(name, pos, tilt, width, height):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    scene.camera.location = pos
    scene.camera.rotation_euler = (tilt, 0, 0)
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 45 if DRAFT else 100
    scene.render.filepath = str(OUTPUT / (name + ".webp"))
    bpy.ops.render.render(write_still=True)


def prepare_material(material):
    """Match the web renderer's linear reflectance maps and thin petals."""
    if not material.node_tree:
        return
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    texture = next((node for node in nodes if node.type == "TEX_IMAGE"), None)
    bsdf = next((node for node in nodes if node.type == "BSDF_PRINCIPLED"), None)
    if texture is None or bsdf is None:
        return
    texture.image.colorspace_settings.name = "Non-Color"
    bump = nodes.new("ShaderNodeBump")
    bump.location = (bsdf.location.x - 280, bsdf.location.y - 440)
    bump.inputs["Strength"].default_value = .21
    bump.inputs["Distance"].default_value = .003
    link(texture.outputs["Color"], bump.inputs["Height"])
    link(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if not material.name.startswith("tissue-"):
        return
    # Carry both the texture and vertex pigment into the scattered light.
    pigment = bsdf.inputs["Base Color"].links[0].from_socket
    translucent = nodes.new("ShaderNodeBsdfTranslucent")
    link(pigment, translucent.inputs["Color"])
    output = next(node for node in nodes if node.type == "OUTPUT_MATERIAL")
    mix = nodes.new("ShaderNodeMixShader")
    leaf = material.name.startswith(("tissue-leaf", "tissue-eucalyptus"))
    mix.inputs[0].default_value = .19 if leaf else .36
    link(bsdf.outputs[0], mix.inputs[1])
    link(translucent.outputs[0], mix.inputs[2])
    link(mix.outputs[0], output.inputs["Surface"])
    bsdf.inputs["Sheen Weight"].default_value = .15
    bsdf.inputs["Specular IOR Level"].default_value = .31
    translucent.location = (bsdf.location.x, bsdf.location.y - 650)
    mix.location = (bsdf.location.x + 345, bsdf.location.y)
    output.location.x = mix.location.x + 200


def fill_vase():
    """Replace the real-time water shader with a refractive volume."""
    water = bpy.data.materials.new("Water")
    bsdf = water.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Transmission Weight"].default_value = 1
    bsdf.inputs["Roughness"].default_value = .012
    bsdf.inputs["IOR"].default_value = 1.333
    bsdf.inputs["Base Color"].default_value = (.86, .95, .924, 1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=.332, depth=.518,
                                       location=(0, 0, .335))
    volume = bpy.context.active_object
    volume.name = "Water"
    volume.data.materials.append(water)
    for face in volume.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    edge = volume.modifiers.new("Waterline", "BEVEL")
    edge.width = .004
    edge.segments = 4
    # Sidelights are outside the field of view and reflected in the glass.
    light("Softbox left", "AREA", 42, (1, .95, .85), (-2.45, -.7, 1.2), 1.35)
    light("Softbox right", "AREA", 29, (.86, .94, 1), (2.76, .53, 1.63), 1.13)
    for name in ("Softbox left", "Softbox right"):
        panel = bpy.data.lights[name]
        panel.shape = "RECTANGLE"
        panel.size_y = 3.8
        panel.size = .48


def render_bouquet(filename):
    """Keep the original arrangement's hierarchy for further hand editing."""
    # Hide the off-camera tree in the editor without losing the window shadows.
    for name in ("Studio", "Window shadows"):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        group.hide_viewport = name == "Window shadows"
        for obj in list(scene.collection.objects):
            if obj.visible_camera == group.hide_viewport:
                continue
            group.objects.link(obj)
            scene.collection.objects.unlink(obj)
    existing = set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=str(filename), import_pack_images=True)
    for material in set(bpy.data.materials) - existing:
        prepare_material(material)
    if "glass-vase" in scene.objects:
        fill_vase()
    bouquet = scene.objects.get("Bouquet")
    palette = bouquet.get("background", "linen") if bouquet else "linen"
    if palette in ("sage", "rose"):
        tint = (.65, .88, .8) if palette == "sage" else (1, .71, .67)
        for mat in (plaster, linen):
            nodes = mat.node_tree.nodes
            ramp = next(node for node in nodes if node.type == "VALTORGB")
            for stop in ramp.color_ramp.elements:
                for i, factor in enumerate(tint):
                    stop.color[i] *= factor

    camera.name = "Portrait"
    camera.type = "PERSP"
    camera.lens = 79
    target = Vector((0, 0, 1.43))
    scene.camera.location = (0, -7.7, 3.8)
    scene.camera.rotation_euler = (target - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    if bouquet:
        # Widen the field for a draft with very tall or far-leaning stems.
        inverse = scene.camera.matrix_world.inverted()
        for obj in bouquet.children_recursive:
            if obj.type != "MESH":
                continue
            transform = inverse @ obj.matrix_world
            for corner in obj.bound_box:
                x, y, z = transform @ Vector(corner)
                camera.lens = min(camera.lens, -z * 17.45 / max(abs(x), abs(y), .01))
    camera.dof.use_dof = True
    camera.dof.focus_distance = (Vector((0, -.4, 1.66)) - scene.camera.location).length
    camera.dof.aperture_fstop = 1.05
    scene.cycles.samples = 12 if DRAFT else 96
    scene.cycles.max_bounces = 7
    scene.cycles.diffuse_bounces = 4
    scene.cycles.transparent_max_bounces = 10
    scene.render.resolution_x = scene.render.resolution_y = 896 if DRAFT else 1800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    photo = filename.with_name(filename.stem + "-cycles.png")
    if "--save" in sys.argv:
        scene.render.filepath = "//" + photo.name
        bpy.ops.object.select_all(action="DESELECT")
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    view = area.spaces.active
                    view.region_3d.view_perspective = "CAMERA"
                    view.overlay.show_overlays = False
                    view.shading.color_type = "VERTEX"
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(filename.with_suffix(".blend")), compress=True)
    scene.render.filepath = str(photo)
    bpy.ops.render.render(write_still=True)


if "--bouquet" in sys.argv:
    render_bouquet(Path(sys.argv[sys.argv.index("--bouquet") + 1]).resolve())
else:
    if "--oak-only" not in sys.argv:
        bake("window", (0, -9, 2), pi / 2, 2560, 1280)
    curtain.hide_render = True
    bake("oak", (0, -1.6, 9), 0, 2048, 2048)
