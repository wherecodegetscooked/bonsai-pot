# Bonsai Pot Studio

A static browser editor for round and four-corner air-pruning pots, solid trays, and ceramic-style display pots. Choose a design from the menu, edit it with a live 3D preview, and export a binary STL for slicing.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory public` and open <http://localhost:8000>. The app needs no build or backend. The 3D preview uses WebGL.

## Dimensions

All settings are in millimeters. Diameter, width and length measure the outside of the pot body. The top rim extends beyond the body by the configured top rim width on each side. Rectangle width and length control opposite pairs of sides independently.

Cell size is the target opening size. Mesh width sets the material between openings. The floor uses a straight grid of rectangular openings. Round pots clip the floor grid at the circular border and use straight chords for the wall openings. Wall and base thickness control material depth. Rim depth controls the solid bands at the top and bottom.

Trays have a solid floor and adjustable height, base thickness, and wall thickness. Ceramic-style pots have adjustable flare, wall curve, corner radius, rim, feet, and central drainage. Set foot height or drain diameter to zero to omit it. Ceramic finishes change the preview color. STL stores the geometry.

## Cloudflare

`wrangler.jsonc` configures Cloudflare Workers Static Assets to serve `public/`. Use `npx wrangler dev` for a local Cloudflare preview. This repository has no deployment workflow.
