# 3D scene architecture

`growth/site/scene.js` uses Three.js only. It loads after the page is idle.

- One instanced mesh holds 125 cartons. Two small canvas textures are drawn at start. No model or image is downloaded.
- Six precomputed formations. Position, rotation and scale blend with a small per-carton delay.
- Lines join near neighbors on the globe. 36 instanced dots travel along them.
- One shadow light, one rim light. Theme changes light levels and line color.

**Performance steps.** Every 24 frames the average is checked. Below about 40 frames per second, resolution drops, then shadows go, then the scene draws only while scrolling. Very slow devices skip to the last step. The canvas never exceeds about five million pixels.

**Failure.** If WebGL is missing, the device has no graphics processor, or the context is lost, the inline SVG carton stack stays visible. `dispose()` frees geometry, materials, textures and listeners.
