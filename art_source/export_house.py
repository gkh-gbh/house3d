from pathlib import Path
import bpy

# Re-export the editable scene with the same settings used for the browser build.
source = Path(bpy.data.filepath).resolve()
if source.name != "house.blend":
    raise RuntimeError("Open art_source/house.blend before exporting")
target = source.parents[1] / "public" / "assets" / "models" / "house.glb"
result = bpy.ops.export_scene.gltf(
    filepath=str(target),
    export_format="GLB",
    export_yup=True,
    export_extras=True,
    export_apply=True,
    export_animations=False,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)
if result != {"FINISHED"}:
    raise RuntimeError(f"glTF export failed: {result}")
print("Exported", target, target.stat().st_size)
