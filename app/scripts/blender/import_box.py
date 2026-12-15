"""固定的 Box3D 本地导入脚本：GLB 使用米，界面显示毫米。"""
import bpy
import json
import os
import sys
import traceback
from mathutils import Vector, Quaternion

args = sys.argv[sys.argv.index('--') + 1:]
input_path, result_path = args
blend_path = os.path.join(os.path.dirname(input_path), 'current-box.blend')


def report(payload):
    temporary = result_path + '.tmp'
    with open(temporary, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False)
    os.replace(temporary, result_path)


def prepare():
    try:
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)
        scene = bpy.context.scene
        # glTF 时间以秒计，导入器根据当前场景帧率换算关键帧。
        scene.render.fps = 30
        scene.render.fps_base = 1.0
        bpy.ops.import_scene.gltf(filepath=input_path)
        scene.unit_settings.system = 'METRIC'
        scene.unit_settings.scale_length = 1.0
        scene.unit_settings.length_unit = 'MILLIMETERS'
        meshes = [obj for obj in scene.objects if obj.type == 'MESH']
        if not meshes:
            raise RuntimeError('模型中没有可查看的网格。')
        ranges = []
        animation_sources = [obj.animation_data for obj in scene.objects]
        # 杯套、纸袋等曲面过程由形态键驱动，关键帧属于 Shape Keys 而非对象本身。
        animation_sources.extend(obj.data.shape_keys.animation_data for obj in meshes if obj.data.shape_keys)
        for animation_data in animation_sources:
            if not animation_data:
                continue
            if animation_data.action:
                ranges.append(tuple(animation_data.action.frame_range))
            for track in animation_data.nla_tracks:
                if not track.mute:
                    ranges.extend((strip.frame_start, strip.frame_end) for strip in track.strips if not strip.mute)
        animated = bool(ranges)
        if animated:
            scene.frame_start = int(min(start for start, end in ranges))
            scene.frame_end = int(max(end for start, end in ranges))
            scene.use_preview_range = False
            scene.frame_set(scene.frame_start)
            scene.timeline_markers.clear()
            scene.timeline_markers.new('起始', frame=scene.frame_start)
            scene.timeline_markers.new('折叠中', frame=(scene.frame_start + scene.frame_end) // 2)
            scene.timeline_markers.new('成型', frame=scene.frame_end)

        def bounds():
            bpy.context.view_layer.update()
            graph = bpy.context.evaluated_depsgraph_get()
            evaluated = [obj.evaluated_get(graph) for obj in meshes]
            points = [obj.matrix_world @ Vector(corner) for obj in evaluated for corner in obj.bound_box]
            return (Vector(tuple(min(point[i] for point in points) for i in range(3))),
                    Vector(tuple(max(point[i] for point in points) for i in range(3))))

        minimum, maximum = bounds()
        initial_extent = maximum - minimum
        if animated:
            # 固定视角覆盖完整折叠路径，播放时无需重新缩放或跟随模型。
            for frame in range(scene.frame_start + 1, scene.frame_end + 1):
                scene.frame_set(frame)
                frame_minimum, frame_maximum = bounds()
                minimum = Vector(tuple(min(minimum[i], frame_minimum[i]) for i in range(3)))
                maximum = Vector(tuple(max(maximum[i], frame_maximum[i]) for i in range(3)))
            scene.frame_set(scene.frame_start)
        center = (minimum + maximum) * 0.5
        extent = maximum - minimum
        bpy.ops.object.select_all(action='DESELECT')
        for obj in meshes:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        for screen in bpy.data.screens:
            for area in screen.areas:
                if animated and area.type == 'DOPESHEET_EDITOR' and area.ui_type == 'TIMELINE':
                    area.spaces.active.show_region_header = True
                    # 折叠关键帧在父级 Empty 上；仅显示所选网格会把关键帧全部过滤。
                    area.spaces.active.dopesheet.show_only_selected = False
                    window_region = next((region for region in area.regions if region.type == 'WINDOW'), None)
                    if window_region:
                        with bpy.context.temp_override(screen=screen, area=area, region=window_region):
                            bpy.ops.action.view_all()
                if area.type != 'VIEW_3D':
                    continue
                space = area.spaces.active
                space.shading.type = 'MATERIAL'
                space.clip_start = 0.0001
                space.clip_end = max(100, extent.length * 100)
                space.overlay.show_floor = False
                space.overlay.show_axis_x = False
                space.overlay.show_axis_y = False
                region = space.region_3d
                region.view_location = center
                region.view_distance = max(extent.length * 1.8, 0.01)
                region.view_rotation = Quaternion((0.880476, 0.279849, 0.115917, 0.364705)).normalized()
                region.view_perspective = 'PERSP'
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        report({'ok': True, 'filepath': blend_path, 'glbPath': input_path,
                'dimensionsMm': {axis: round(initial_extent[i] * 1000, 3) for i, axis in enumerate(('x', 'y', 'z'))},
                'animation': {'available': animated,
                              'frameStart': scene.frame_start if animated else None,
                              'frameEnd': scene.frame_end if animated else None,
                              'fps': scene.render.fps,
                              'durationSeconds': (scene.frame_end - scene.frame_start) / scene.render.fps if animated else 0},
                'objects': len(meshes)})
    except Exception as error:
        traceback.print_exc()
        report({'ok': False, 'error': 'Blender 导入失败：' + str(error)})
    return None


# 等待 GUI 完成初始化，保证保存的文件包含首屏视角和材质预览设置。
if bpy.app.background:
    prepare()
else:
    bpy.app.timers.register(prepare, first_interval=0.5)
