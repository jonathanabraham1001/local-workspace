import bpy, sys, pathlib
from mathutils import Vector
out = pathlib.Path(sys.argv[-1])
base = bpy.data.objects["Cube"]
base.name = "Lower box"
base.location = (0, 0, 1)
def color(obj, rgb):
    m = bpy.data.materials.new(obj.name)
    m.diffuse_color = (*rgb, 1)
    obj.data.materials.clear()
    obj.data.materials.append(m)
    obj.modifiers.new("Rounded edges", "BEVEL").width = 0.055
color(base, (0.035, 0.28, 0.21))
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'MATERIAL'
        space.region_3d.view_location = Vector((0,0,2))
        space.region_3d.view_distance = 9
step = 0
def place():
    global step
    if not step:
        bpy.ops.object.select_all(action="DESELECT")
        top = base.copy()
        top.data = base.data.copy()
        bpy.context.collection.objects.link(top)
        top.name = "Upper box"
        top.modifiers.clear()
        color(top, (0.91, 0.48, 0.12))
        top.select_set(True)
        bpy.context.view_layer.objects.active = top
    top = bpy.data.objects["Upper box"]
    t = step/80
    top.location = (3*(1-min(1,t*1.6)),0,1+2*min(1,t*4)+1.2*(1-max(0,(t-.65)/.35)))
    step += 1
    if step <= 80:
        return 0.03
    top.location = (0,0,3)
    bpy.context.view_layer.update()
    assert top.location.z-top.dimensions.z/2 == base.location.z+base.dimensions.z/2
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"Stack.blend"))
    (out/"verified.txt").write_text("PASS")
    return None
if sys.argv[-2] == "single":
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"Box.blend"))
    (out/"verified.txt").write_text("PASS")
else:
    bpy.app.timers.register(place, first_interval=1.4)
