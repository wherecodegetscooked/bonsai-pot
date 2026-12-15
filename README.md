# Bonsai Pot Studio

A static browser editor for round and four-corner air-pruning pots. Design the pot with a live 3D preview and export a binary STL for slicing.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory public` and open <http://localhost:8000>. The app needs no build or backend. The 3D preview uses WebGL.

## Dimensions

All settings are in millimeters. Diameter, width and length measure the outside of the pot body. The top rim extends beyond the body by the configured top rim width on each side. Rectangle width and length control opposite pairs of sides independently.

Cell size is the target opening size. Mesh width sets the material between openings. The floor uses a straight grid of rectangular openings. Round pots keep whole openings inside the circular footprint and use straight chords for the wall openings. Wall and base thickness control material depth. Rim depth controls the solid bands at the top and bottom.

## Cloudflare

`wrangler.jsonc` configures Cloudflare Workers Static Assets to serve `public/`. Use `npx wrangler dev` for a local Cloudflare preview. This repository has no deployment workflow.
