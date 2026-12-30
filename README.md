<img width="3440" height="1440" alt="grafik" src="https://github.com/user-attachments/assets/46b9e045-39e6-4793-b42e-669880e88069" />
<img width="3440" height="1440" alt="grafik" src="https://github.com/user-attachments/assets/83eb42e5-8611-4864-ac2d-1f47feef0f94" />

Kartenstempel — Map Stamps for Foundry VTT
Goal
Kartenstempel lets the Game Master copy objects or areas directly from a scene and place them elsewhere as reusable tiles. For example, you can copy a crate from a map and place it over a cannon, or copy a patch of floor to cover an unwanted feature.

The original map image stays unchanged. Each placed stamp is a Foundry tile that can be moved, rotated, locked, or deleted using the standard tile tools.
Features
- Rectangle: Drag a box around an area.
- Polygon: Click the corners of an object individually. Close the shape with Enter, the Finish button, or a click on the starting point. At least three points are required.
- Lasso: Draw around an object in one continuous gesture and release to close the selection.
- Transparent cutouts: Polygon and lasso selections leave the area outside the outline transparent.
- Soft edges: Optionally soften the boundary to help a stamp blend into the surrounding map.
- Scaling: Use the mouse wheel or the plus and minus buttons to resize the preview from 10% to 400%.
- Repeated placement: Shift-click to place a copy and keep the stamp ready for another placement.
- Reuse: Retrieve the last successfully placed stamp during the current session, including in another scene in the same world.
- Naming: Choose a PNG filename on first placement or leave it blank for an automatic name.
Installation
1. Stop Foundry VTT.
2. Extract the module into your user data directory under Data/modules/.
3. Check that Data/modules/kartenstempel/module.json exists.
4. Restart Foundry and enable Kartenstempel under Manage Modules in your world.
The manifest targets Foundry VTT versions 13 and 14. The Game Master needs permission to create folders and upload files in the world data directory.
How to Use
1. Open a scene as the Game Master.
2. Open the Drawings controls and click the stamp icon labeled Stamping. The default shortcut is Shift + K.
3. Choose Rectangle, Polygon, or Lasso and mark the source area.
4. Move the preview to the destination and adjust its size if needed.
5. Click to place the stamp. On first placement, enter a filename or leave the field blank for an automatic name.
Right-click, Backspace, or Ctrl+Z removes the last polygon point. Right-clicking during preview discards the selection. Escape closes the tool without removing tiles already placed.
Image Sources and Storage
The default source is the scene background. To copy from a tile, select that tile first, open Stamping, and switch the source to the last selected tile.

PNG files are saved under Data/worlds/<world-id>/kartenstempel/. Multiple placed tiles can share the same PNG. Deleting a tile does not delete its image file.

In Foundry V14, stamps are placed on the currently displayed scene level. Reopen the tool after changing levels.
Limitations
The tool copies pixels from one image source at a time. Tokens, lighting, and the Foundry grid are excluded. A grid painted into the source image remains visible. Video sources produce a still image. Browser security restrictions may prevent copying externally hosted images.

Selections are limited to 4096 pixels per side and 12 megapixels. Object outlines must be selected manually.
