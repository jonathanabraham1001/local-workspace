"""Offline turntable studio. Only validated JSON parameters cross the model boundary."""
import bpy, json, sys, math, os
from mathutils import Vector
root=os.getcwd()
cfg=json.load(open("scene.json",encoding="utf8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=4
scene.cycles.use_denoising=True
scene.render.resolution_x=640
scene.render.resolution_y=360
scene.render.resolution_percentage=100
scene.render.fps=12
scene.frame_end=12*cfg["seconds"]
scene.render.image_settings.file_format="PNG"
scene.render.filepath="//frame-"
scene.world=bpy.data.worlds.new("Studio")
scene.world.color=(.05,.06,.1)
def surface(obj,name,color,metal=0.):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value=(*color,1)
    shader.inputs["Metallic"].default_value=metal
    shader.inputs["Roughness"].default_value=.27
    obj.data.materials.append(mat)
colors={"blue":(.035,.2,.85),"red":(.8,.025,.04),"gold":(.93,.46,.065),"green":(.01,.54,.29),"purple":(.4,.08,.82),"silver":(.65,.69,.75)}
if cfg["shape"]=="ring": bpy.ops.mesh.primitive_torus_add(major_radius=1,minor_radius=.29,major_segments=64,minor_segments=28)
elif cfg["shape"]=="crystal": bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1.25)
else: bpy.ops.mesh.primitive_cube_add(size=1.7)
hero=bpy.context.object
hero.name="Turntable"
if cfg["shape"]=="ring": bpy.ops.object.shade_smooth()
else:
    mod=hero.modifiers.new("Rounded edges","BEVEL")
    mod.width=.11 if cfg["shape"]=="cube" else .025
    mod.segments=5
    hero.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
surface(hero,"Finish",colors[cfg["color"]],.64)
for i in range(scene.frame_end+1):
    t=2*math.pi*i/scene.frame_end
    hero.rotation_euler=(.96 if cfg["shape"]=="ring" else .28,.18,t)
    hero.location.z=1.65+(.19*math.sin(t) if cfg["float"] else 0)
    hero.keyframe_insert(data_path="rotation_euler",frame=i+1)
    hero.keyframe_insert(data_path="location",frame=i+1)
bpy.ops.mesh.primitive_plane_add(size=200)
surface(bpy.context.object,"Slate",(.022,.032,.063))
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=1.7,depth=.1,location=(0,0,.05))
surface(bpy.context.object,"Plinth",(.07,.1,.16),.52)
def aim(o):o.rotation_euler=(Vector((0,0,1.48))-o.location).to_track_quat("-Z","Y").to_euler()
for pos,power,color in [((-4,-3,6),800,(1,.86,.7)),((2,3,4),1000,(.48,.7,1)),((4,-2,3),400,(1,1,1))]:
    bpy.ops.object.light_add(type="AREA",location=pos)
    light=bpy.context.object
    light.data.energy=power
    light.data.color=color
    light.data.size=4
    aim(light)
bpy.ops.object.camera_add(location=(4,-8,4.4))
scene.camera=bpy.context.object
scene.camera.data.lens=54
aim(scene.camera)
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,"studio.blend"))
bpy.ops.render.render(animation=True)
