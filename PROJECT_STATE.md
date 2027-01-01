# Neon Empire: project state (Phase 1)

## Structure
index.html, css/style.css, js/{main,settings,input,world,player}.js, PROJECT_STATE.md

## Implemented
- Procedural coastal city: downtown, low-rise outskirts, parks, beach, reflective-look sea, roads, trees, streetlights, neon
- Day/night cycle, sun shadows, fog
- Third/first person, walk, run, jump, collisions
- Keyboard, mouse, multitouch, gamepad; auto or manual control mode
- Graphics presets, auto resolution, battery saver, instancing, distance culling by block
- Autosave, continue, save export/import, fullscreen where supported

## Run locally
In the project folder: `python -m http.server`, then open http://localhost:8000
(Opening index.html directly does not work with JavaScript modules.)

## Deploy to GitHub Pages
1. Create a public repository on github.com.
2. Add file > Upload files. Upload the CONTENTS of neon-empire, keeping the css and js folders.
3. Settings > Pages > Deploy from a branch > main, /(root) > Save.
4. Wait a few minutes and open the address shown there.

## Known limits / not tested on devices
- The city is generated at start; only visibility is distance-based (no true streaming yet).
- Sea is glossy, without real reflections. No clouds, weather or audio.
- Needs internet to fetch Three.js 0.160.0 from jsDelivr.
- iPhone Safari may not offer fullscreen.

## Roadmap
2. Vehicles, steering/brake touch controls, entry/exit, car lights
3. Traffic and pedestrians, minimap/GPS
4. Sky, clouds, weather, water reflections, audio
5. NPC dialogue, smartphone, inventory, health, money; chapters 1-2
6. Police and wanted stars
7. Jobs, businesses, property, enterable interiors, customization
8. Chunk streaming, highways, mansions, harbor, mountains, airport, venues
9. Chapters 3-8, side missions, endings
10. PWA install, optimization, polish
