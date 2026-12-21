"""The clear glass forms on /argo, rendered in Blender's Cycles: a ribbon that folds over itself, and three plates in a
row for the three steps a change takes. pip install bpy, then: python glass.py ribbon|plates out.jpg [scale] [samples]."""
import math, sys
import bpy
from mathutils import Matrix, Vector

which, out = sys.argv[1], sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 160
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def material(name):
    m = bpy.data.materials.new(name)
    if not m.node_tree:
        m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, m.node_tree.nodes, m.node_tree.links


def glass():
    """Three glasses added, one each for red, green and blue, each bending light a little more: a prism's edges."""
    m, n, l = material("glass")
    last = None
    for colour, ior in (((1, 0, 0, 1), 1.36), ((0, 1, 0, 1), 1.45), ((0, 0, 1, 1), 1.55)):
        g = n.new("ShaderNodeBsdfGlass")
        g.inputs["Color"].default_value = colour
        g.inputs["Roughness"].default_value = 0.0
        g.inputs["IOR"].default_value = ior
        if last is None:
            last = g
        else:
            a = n.new("ShaderNodeAddShader")
            l.new(last.outputs[0], a.inputs[0]); l.new(g.outputs[0], a.inputs[1])
            last = a
    o = n.new("ShaderNodeOutputMaterial")
    l.new(last.outputs[0], o.inputs["Surface"])
    return m


def card(loc, size, colour, strength, look=(0, 0, 0), camera=False):
    """A flat glowing card the glass sees and, unless camera, the picture does not."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = (size[0], size[1], 1)
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    m, n, l = material("card")
    e = n.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*colour, 1); e.inputs[1].default_value = strength
    l.new(e.outputs[0], n.new("ShaderNodeOutputMaterial").inputs["Surface"])
    o.data.materials.append(m)
    o.visible_camera = camera


def world():
    w = bpy.data.worlds.new("w"); sc.world = w
    if not w.node_tree:
        w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    n.clear()
    co, sep, ramp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeValToRGB")
    mp = n.new("ShaderNodeMapRange"); mp.inputs["From Min"].default_value = -1
    l.new(co.outputs["Window"], sep.inputs[0])
    ramp.color_ramp.elements[0].color = (0.60, 0.68, 0.90, 1)
    ramp.color_ramp.elements[1].color = (0.80, 0.85, 0.97, 1)
    l.new(sep.outputs["Y"], ramp.inputs[0])
    b = n.new("ShaderNodeBackground"); l.new(ramp.outputs[0], b.inputs[0])
    glow = n.new("ShaderNodeBackground"); glow.inputs[0].default_value = (0.80, 0.86, 1.0, 1)
    lp, mix = n.new("ShaderNodeLightPath"), n.new("ShaderNodeMixShader")
    l.new(lp.outputs["Is Camera Ray"], mix.inputs[0]); l.new(glow.outputs[0], mix.inputs[1]); l.new(b.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], n.new("ShaderNodeOutputWorld").inputs["Surface"])


def finish(o, mat, subsurf=2):
    if subsurf:
        s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = subsurf
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(mat)


def ribbon():
    """A band swept along a wave that loops over itself, turning as it goes, wide at the ends and narrow in the folds."""
    n, half = 320, 10
    verts, faces = [], []
    def path(t):
        a = t * 2 * math.pi
        return Vector((-4.0 + 9.2 * t - 1.5 * math.sin(a * 2 + 0.4), 1.1 * math.cos(a * 2), 1.0 * math.cos(a * 2 + 0.5) * (1 - 0.45 * t) - 0.5 * math.sin(a)))
    for i in range(n + 1):
        t = i / n
        p, d = path(t), (path(min(1, t + 1e-3)) - path(max(0, t - 1e-3))).normalized()
        up = Vector((0, 0.4, 1)); side = d.cross(up).normalized(); nrm = side.cross(d).normalized()
        turn = 0.25 + 1.5 * math.sin(2 * math.pi * t * 1.5) + 2.2 * t
        across, thick = math.cos(turn) * nrm + math.sin(turn) * side, -math.sin(turn) * nrm + math.cos(turn) * side
        width = 0.86 + 0.26 * math.cos(4 * math.pi * t) + 0.10 * math.sin(11 * t)
        th = 0.15 + 0.04 * math.sin(14 * t)
        ring = []
        for j in range(half * 2):
            u = j / (half * 2) * 2 * math.pi
            x, y = math.cos(u), math.sin(u)
            sx = math.copysign(abs(x) ** 0.6, x) * width
            sy = math.copysign(abs(y) ** 0.8, y) * th
            ring.append(len(verts))
            verts.append(p + across * sx + thick * (sy + 0.22 * math.cos(sx * 3.1 + 6 * t) + 0.05 * math.sin(sx * 7 + 20 * t)))
        if i:
            prev = [r - half * 2 for r in ring]
            faces += [(prev[j], prev[(j + 1) % len(ring)], ring[(j + 1) % len(ring)], ring[j]) for j in range(len(ring))]
        if i in (0, n):
            faces.append(tuple(ring if i else reversed(ring)))
    me = bpy.data.meshes.new("ribbon"); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new("ribbon", me); sc.collection.objects.link(o)
    return o


def plates(mat):
    turn = Matrix.Rotation(math.radians(-14), 4, "Y") @ Matrix.Rotation(math.radians(30), 4, "X") @ Matrix.Rotation(math.radians(42), 4, "Z")
    for i in range(3):
        cu = bpy.data.curves.new("p", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"
        cu.extrude = 0.10; cu.bevel_depth = 0.17; cu.bevel_resolution = 10
        sp, w, rad, steps = cu.splines.new("POLY"), 1.55, 0.55, 16
        ps = [(sx * (w - rad) + rad * math.cos(q), sy * (w - rad) + rad * math.sin(q), 0, 1)
              for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3))
              for q in [(a0 + k / steps) * math.pi / 2 for k in range(steps + 1)]]
        sp.points.add(len(ps) - 1)
        for pt, v in zip(sp.points, ps):
            pt.co = v
        sp.use_cyclic_u = True
        o = bpy.data.objects.new("p", cu); sc.collection.objects.link(o)
        cu.materials.append(mat)
        o.matrix_world = turn @ Matrix.Translation((0, 0, (i - 1) * 1.12)) @ Matrix.Rotation(0.22 * (i - 1), 4, "Z")


world()
g = glass()
if which == "ribbon":
    finish(ribbon(), g, 1)
    size, view, dist = (1760, 660), 13.0, 14
else:
    plates(g)
    size, view, dist = (1120, 1380), 4.7, 14
# what the glass bends: white softboxes for the bright edges, near-black strips for the drawn ones, two warm and cool cards
card((0, -4, 9), (12, 3), (1, 1, 1), 5)
card((-9, -6, 2), (1.2, 9), (1, 1, 1), 6)
card((10, 3, 1), (0.7, 10), (0.20, 0.24, 0.42), 1)
card((-8, 7, -3), (0.8, 9), (0.20, 0.24, 0.42), 1)
card((3, 6, -8), (9, 1.4), (0.22, 0.26, 0.46), 1)
card((7, -7, 5), (3, 3), (0.42, 0.50, 1.0), 4)
card((-3, 9, 0), (2.2, 1.6), (0.62, 0.40, 1.0), 2.4)
card((-5, 8, 6), (3, 2.4), (1.0, 0.72, 0.62), 2.2)
card((5, 8, -4), (3.5, 2.2), (0.45, 0.95, 1.0), 2.2)
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 85; cam.sensor_width = 36
co.location = (0, -dist * 2, 1.2 if which == "ribbon" else 0)
co.rotation_euler = (Vector((0, 0, 0)) - co.location).to_track_quat("-Z", "Y").to_euler()
cam.type = "ORTHO"; cam.ortho_scale = view * (1 if size[0] > size[1] else size[1] / size[0])
r = sc.render
r.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 24; sc.cycles.transmission_bounces = 24; sc.cycles.caustics_refractive = True; sc.cycles.caustics_reflective = True
r.resolution_x, r.resolution_y, r.resolution_percentage = size[0], size[1], int(100 * scale)
r.image_settings.file_format = "JPEG"; r.image_settings.quality = 88
sc.view_settings.view_transform = "Standard"
r.filepath = out
bpy.ops.render.render(write_still=True)
