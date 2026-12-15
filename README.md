# Bonsai Pot Studio

A static browser editor for round and four-corner air-pruning pots, solid trays, ceramic-style display pots, and standalone round drainage screens. Choose a design from the menu, edit it with a live 3D preview, and export a binary STL for slicing.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory public` and open <http://localhost:8000>. The app needs no build or backend. The 3D preview uses WebGL.

## Dimensions

All settings are in millimeters. Diameter, width and length measure the outside of the pot body. The top rim extends beyond the body by the configured top rim width on each side. Rectangle width and length control opposite pairs of sides independently.

Cell size is the target opening size. Mesh width sets the material between openings. The floor uses a straight grid of rectangular openings. Round pots clip the floor grid at the circular border and use straight chords for the wall openings. Wall and base thickness control material depth. Rim depth controls the solid bands at the top and bottom.

Trays have a solid floor, adjustable wall and base thickness, configurable corner rounding, and up to 12 integrated spacers. Spacer height and diameter are shared. X and Y positions are measured from the centre of the tray and can be edited individually.

Ceramic-style pots have a flat underside, adjustable flare, wall curve, corner radius and rim. The base has four wire holes with an adjustable margin and diameter. In the round shape the four holes are distributed diagonally around the base. A configurable circular drainage area contains an integrated mesh. Set the drain diameter to zero to omit the drainage area. Ceramic finishes change the preview color. STL stores the geometry.

Standalone drainage screens have five settings in millimeters: diameter, material thickness, hole diameter, centre-to-centre hole spacing, and border width. Round openings at the perimeter are clipped at the solid border.

The app includes [Earcut](https://github.com/mapbox/earcut/tree/v3.0.2) for triangulating the floor cutouts. Its ISC license is included in `public/vendor/earcut.LICENSE`.

## Cloudflare

`wrangler.jsonc` configures Cloudflare Workers Static Assets to serve `public/`. Use `npx wrangler dev` for a local Cloudflare preview. This repository has no deployment workflow.
