"""Read an optical setup carried by a local Box3D still, with no external asset URIs."""
import json
import math
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

# glTF Y-up mm workspace -> Blender Z-up metres
def position(p):
    return Vector((p[0], -p[2], p[1])) * .001


def place_camera(scene, shot, span):
    cam = shot["camera"]
    aspect = cam["aspect"]
    if not .1 <= aspect <= 10:
        raise ValueError("Unsupported artwork aspect")
    r = scene.render
    r.resolution_x = round(1920 * min(aspect, 1))
    r.resolution_y = round(1920 * min(1 / aspect, 1))
    r.resolution_percentage = 100
    # Pixel rounding must not change the view plane or the placement of type.
    correction = aspect * r.resolution_y / r.resolution_x
    r.pixel_aspect_x, r.pixel_aspect_y = max(1, correction), max(1, 1 / correction)
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    world = cam["world"]
    matrix = Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix([world[i:i+4] for i in range(0, 16, 4)]).transposed()
    matrix.translation *= .001
    camera.matrix_world = matrix
    data = camera.data
    data.clip_start, data.clip_end = .0002, max(20, span * 100)
    data.sensor_fit = 'VERTICAL'
    if "height" in cam:
        data.type = 'ORTHO'
        data.ortho_scale = cam["height"] * .001
    else:
        data.sensor_height = 24
        data.lens = 12 / math.tan(math.radians(cam["fov"]) / 2)
    bpy.context.view_layer.update()
    errors = []
    for x, y, z, u, v in shot["points"]:
        p = world_to_camera_view(scene, camera, position((x, y, z)))
        errors.append(math.hypot((p.x-(u+1)/2)*r.resolution_x, (p.y-(v+1)/2)*r.resolution_y))
    if not errors or max(errors) > 1:
        raise ValueError(f"Camera projection mismatch: {errors}")
    return {"projection": data.type, "size": [r.resolution_x, r.resolution_y],
            "pointCount": len(errors), "maxErrorPx": max(errors), "positionM": list(camera.location)}


def rgb(code):
    return np.array(list(bytes.fromhex(code[1:]))) / 255


def linear(v):
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055)**2.4)


def dome_image(dome):
    # Analytic ray/rectangle intersections replicate envDome.js, including
    # zero-radiance cards which intercept reflections without adding light.
    w, h = 1024, 512
    a = ((np.arange(w) + .5) / w - .5) * 2 * math.pi
    v = (np.arange(h)[:, None] + .5) / h
    e = (v - .5) * math.pi
    x, y, z = np.cos(e)*np.cos(a), np.sin(e), np.cos(e)*np.sin(a)
    top, mid, bottom = map(rgb, dome["colors"])
    gradient = mid + np.maximum(2*v-1, 0)*(top-mid) + np.maximum(1-2*v, 0)*(bottom-mid)
    pixels = np.ones((h, w, 4), dtype=np.float32)
    pixels[:, :, :3] = linear(gradient)[:, None, :]
    depth = np.full((h, w), 60.)
    for b in dome["softboxes"][:16]:
        az, el = math.radians(b["azimuth"]), math.radians(b["elevation"])
        axial = x*math.cos(az) + z*math.sin(az)
        d = b["distance"] / np.maximum(1e-6, axial*math.cos(el) + y*math.sin(el))
        dx = z*math.cos(az) - x*math.sin(az)
        dy = y*math.cos(el) - axial*math.sin(el)
        hit = (d < depth) & (abs(dx)*d < b["w"]/2) & (abs(dy)*d < b["h"]/2)
        pixels[hit, :3] = rgb(b["tint"]) * b["energy"]
        depth[hit] = d[hit]
    image = bpy.data.images.new("Box3D dome", w, h, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    return image


def setup_world(scene, shot):
    tree = scene.world.node_tree
    nodes, link = tree.nodes, tree.links.new
    env = nodes.new("ShaderNodeTexEnvironment")
    folder = Path(__file__).resolve().parents[2] / "public/hdri"
    assets = {p.stem.removesuffix("_1k"):p for p in folder.glob("*_1k.hdr")}
    name = shot["environment"]
    if name in assets:
        env.image = bpy.data.images.load(str(assets[name]))
    else:
        env.image = dome_image(shot["dome"])
    coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[2] = -shot["rotation"]
    link(coord.outputs["Generated"], mapping.inputs["Vector"])
    link(mapping.outputs["Vector"], env.inputs["Vector"])
    bg = nodes.get("Background")
    link(env.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = shot["intensity"]
    return name if name in assets else "procedural"


def place_lamps(shot, span):
    summary = []
    for light in shot["lights"]:
        kind = light["type"]
        intensity = light["intensity"]
        color = light["color"]
        if kind == 'hemi':
            # Two broad, shadowless hemispherical fill directions.
            for sign, tint in [(1, color), (-1, light["ground"])]:
                bpy.ops.object.light_add(type='SUN')
                lamp = bpy.context.object
                lamp.rotation_euler.x = 0 if sign > 0 else math.pi
                lamp.data.color = tint
                lamp.data.energy = intensity
                lamp.data.angle = math.pi
                lamp.data.use_shadow = False
            continue
        loc, target = position(light["position"]), position(light["target"])
        bpy.ops.object.light_add(type={"point":'POINT',"area":'AREA',"directional":'SUN'}[kind], location=loc)
        lamp = bpy.context.object
        lamp.data.color = color
        if kind == 'point':
            lamp.data.energy = intensity*4*math.pi*1e-6
            lamp.data.shadow_soft_size = span*.02
            continue
        direction = (target-loc).normalized()
        lamp.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        if kind == 'area':
            lamp.data.shape = 'RECTANGLE'
            lamp.data.size, lamp.data.size_y = light["width"]*.001, light["height"]*.001
            lamp.rotation_euler.rotate_axis('Z', math.radians(light["roll"]))
            lamp.data.energy = intensity*math.pi*lamp.data.size*lamp.data.size_y
        else:
            lamp.data.energy = intensity
            lamp.data.use_shadow = light["shadow"]
            lamp.data.angle = 2 * math.atan2(shot["shadowSoftness"]*.0011, (target-loc).length)
        summary.append({"type":kind, "direction":list(direction), "primary":bool(light.get("shadow"))})
    return summary


def apply_film_mask(material):
    # Blender 5.3 wires the thickness but stores the strength in a glTF
    # settings group. Mixing thickness by strength would change the hue.
    tree = material.node_tree
    coated = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    factor = next((n.inputs.get("Iridescence Factor") for n in tree.nodes
                   if n.type == 'GROUP' and n.inputs.get("Iridescence Factor")), None)
    if not factor or not factor.is_linked or "Thin Film Thickness" not in coated.inputs:
        return False
    ior, upper = material["box3dFilm"]
    coated.inputs["Thin Film IOR"].default_value = ior
    for node in tree.nodes:
        if node.label == 'Iridescence Thickness Maximum':
            node.outputs[0].default_value = upper
    bare = tree.nodes.new('ShaderNodeBsdfPrincipled')
    for src, dst in zip(coated.inputs, bare.inputs):
        if src.name == 'Thin Film Thickness':
            dst.default_value = 0
        elif src.is_linked:
            tree.links.new(src.links[0].from_socket, dst)
        else:
            dst.default_value = src.default_value
    surface = next(n.inputs['Surface'] for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    mix = tree.nodes.new('ShaderNodeMixShader')
    tree.links.new(factor.links[0].from_socket, mix.inputs[0])
    tree.links.new(bare.outputs[0], mix.inputs[1])
    tree.links.new(coated.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], surface)
    return True


def prepare_paper():
    # The Three exporter flips the *image*, keeping upward V in UVs. Blender
    # also inverts V on import, reversing its bitangent. Correct normal Y
    # once for both the paper and coat, leaving colour and plate UVs intact.
    for material in bpy.data.materials:
        tree = material.node_tree
        if not tree:
            continue
        for normal in [n for n in tree.nodes if n.type == 'NORMAL_MAP' and n.space == 'TANGENT']:
            socket = normal.inputs["Color"]
            if not socket.is_linked:
                continue
            source = socket.links[0].from_socket
            flip = tree.nodes.new("ShaderNodeVectorMath")
            flip.operation = 'MULTIPLY_ADD'
            flip.inputs[1].default_value = (1, -1, 1)
            flip.inputs[2].default_value = (0, 1, 0)
            tree.links.new(source, flip.inputs[0])
            tree.links.new(flip.outputs[0], socket)
    return sum(apply_film_mask(m) for m in bpy.data.materials if "box3dFilm" in m)


def configure(scene, shot, span, lo, hi, output):
    if shot["version"] != 1:
        raise ValueError("Unknown Box3D shot")
    report = place_camera(scene, shot, span)
    report["filmMasks"] = prepare_paper()
    transforms = {"neutral":"Khronos PBR Neutral", "linear":"Standard", "aces":"ACES 1.3"}
    try:
        scene.view_settings.view_transform = transforms.get(shot.get("toneMapping"), "AgX")
    except TypeError:  # Earlier local OCIO configurations may not include this transform.
        scene.view_settings.view_transform = "AgX"
    report["viewTransform"] = scene.view_settings.view_transform
    report["boundsM"] = [list(lo),list(hi)]
    report["lights"] = place_lamps(shot, span)
    report["environment"] = setup_world(scene, shot)
    report["rotation"] = shot["rotation"]
    # Three's ACESFilmicToneMapping applies exposure / 0.6 before its RRT.
    gain = 1 / .6 if report["viewTransform"] == "ACES 1.3" else 1
    scene.view_settings.exposure = math.log2(shot["exposure"] * gain)
    report["exposureEV"] = scene.view_settings.exposure
    if not shot["stage"]:
        bpy.ops.mesh.primitive_plane_add(size=span*100, location=(0,0,lo.z-span*.0002))
        if shot["transparent"]:
            scene.render.film_transparent = True
            scene.render.image_settings.color_mode = 'RGBA'
            # An unlit backdrop is composited after the render. Its catcher
            # must not also act as a reflector or tint the artwork.
            plane = bpy.context.object
            plane.is_shadow_catcher = True
            plane.visible_diffuse = plane.visible_glossy = False
        ground = bpy.data.materials.new('Backdrop')
        ground.use_nodes = True
        base = linear(rgb(shot["background"] or '#eeeae6'))
        ground.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*base,1)
        bpy.context.object.data.materials.append(ground)
    print("Box3D projection", report, flush=True)
    Path(output).with_suffix(".json").write_text(json.dumps(report))
