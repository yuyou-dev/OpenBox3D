"""Render a static, metre-scale Box3D GLB in a local product studio."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

source, output = sys.argv[sys.argv.index('--') + 1:]
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=source)
bpy.context.view_layer.update()
recipe = next((o.get('box3dStudio') for o in scene.objects if o.get('box3dStudio')), None)
shot = json.loads(recipe) if recipe else None
corners = [o.matrix_world @ Vector(c) for o in scene.objects if o.type == 'MESH' and not o.get('box3dStage') for c in o.bound_box]
lo = Vector(map(min, zip(*corners)))
hi = Vector(map(max, zip(*corners)))
center = (lo + hi) / 2
span = max(hi - lo)

if not scene.world.node_tree:
    scene.world.use_nodes = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio_shot import configure, prepare_paper

if shot:
    configure(scene, shot, span, lo, hi, output)
else:
    prepare_paper()

    def aim(obj):
        obj.rotation_euler = (center - obj.location).to_track_quat('-Z', 'Y').to_euler()

    # Fit all projected corners, including depth and the narrower vertical field.
    direction = Vector((.16, -.30, .118)).normalized()
    bpy.ops.object.camera_add(location=center + direction)
    camera = scene.camera = bpy.context.object
    aim(camera)
    camera.data.lens = 57
    camera.data.clip_start = span / 1000
    camera.data.clip_end = span * 100
    inverse = camera.rotation_euler.to_matrix().transposed()
    half_angle = math.tan(camera.data.angle_x / 2)
    points = [inverse @ (p - center) for p in corners]
    distance = max(p.z + max(abs(p.x), abs(p.y) * 4 / 3) / (half_angle * .80) for p in points)
    camera.location = center + direction * distance

    bpy.ops.mesh.primitive_plane_add(size=span * 80, location=(center.x, center.y, lo.z - span * .0003))
    ground = bpy.data.materials.new('Warm grey')
    ground.use_nodes = True
    ground.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.45, .43, .40, 1)
    bpy.context.object.data.materials.append(ground)

    # Scale emitter area and power together so illuminance holds across box sizes.
    scale = span / .14
    for offset, power, width, height, color in [
        ((-.195, -.085, .21), 2.9, .128, .14, (1, .94, .88)),
        ((.165, .07, .13), .8, .06, .2, (.86, .95, 1)),
    ]:
        bpy.ops.object.light_add(type='AREA', location=center + Vector(offset) * scale)
        lamp = bpy.context.object
        aim(lamp)
        lamp.data.shape = 'RECTANGLE'
        lamp.data.size, lamp.data.size_y = width * scale, height * scale
        lamp.data.energy = power * scale ** 2
        lamp.data.color = color

    world = scene.world
    nodes = world.node_tree.nodes
    bg = nodes.get('Background')
    env = nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(str(Path(__file__).resolve().parents[2] / 'public/hdri/studio_small_08_1k.hdr'))
    world.node_tree.links.new(env.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = .16
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
prefs = bpy.context.preferences.addons['cycles'].preferences
for backend in ('METAL', 'OPTIX', 'HIP', 'CUDA'):
    try:
        prefs.compute_device_type = backend
    except TypeError:
        continue
    prefs.refresh_devices()
    if any(device.type == backend for device in prefs.devices):
        for device in prefs.devices:
            device.use = device.type == backend
        scene.cycles.device = 'GPU'
        break
scene.cycles.max_bounces = 5
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .03
if not shot:
    scene.render.resolution_x, scene.render.resolution_y = 1260, 945
    scene.view_settings.view_transform = 'AgX'
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = output
bpy.ops.render.render(write_still=True)
