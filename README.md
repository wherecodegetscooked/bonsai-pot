# Bonsai Pot Studio

A static browser editor for round and four-corner air-pruning pots, solid trays, ceramic-style display pots, and standalone round drainage screens. Choose a design from the menu, edit it with a live 3D preview, and download a Bambu Studio 3MF project for automatic air-pruning pots or a binary STL for the other designs.

## Local preview

From the repository root, run `python3 -m http.server 8000 --directory public` and open <http://localhost:8000>. The app needs no build or backend. The 3D preview uses WebGL.

## Air-pruning pot

Choose **Round** or **Rectangle**, the body dimensions and a substrate grade. Select **Download 3MF**, open it as a project in Bambu Studio, slice all plates and print. The default is a Bambu Lab A1 with a 0.4 mm nozzle, textured PEI and eSUN PETG+HS. The closed **Expert mode** section holds printer and filament preferences, saved presets and alternative STL downloads. Preferences persist in this browser.

Rectangles print as six flat pieces. Stand the walls with the smooth bed faces inside, alternate the corner fingers and seat the hooks through the base with the feet facing down. Press the open frame over the top hooks. Check every catch. Round pots print upright in one piece. Dust and small particles can pass through the mesh, wire holes and latch reliefs.

**Lightweight revision.** The original automatic design printed successfully in a user trial. The lighter version has passed digital checks only. Its fit and load capacity still need physical testing. Support a filled pot from underneath. See [construction, slicing results and physical test plan](docs/air-pruning.md).

## Matching a pot and tray

Choose **Match a tray** in either pot editor, or **Match a pot** in the tray editor. Choose the pot type when starting from a tray. Check the suggested outside dimensions, then open the matching design. This replaces the current settings of the part you open. The original part stays unchanged.

The default gap is 3 mm per side from the widest pot rim to the inside tray wall. Matching accounts for wall thickness and rounded corners. For example, a 150 mm round pot with a 3 mm rim needs a 166.8 mm tray with 2.4 mm walls. Automatic air pots allow up to 238 mm per side or 244 mm diameter. Other pots allow up to 350 mm and trays can reach 450 mm. A large tray may leave extra space around a maximum-size pot.

You can change the gap before matching or edit either part independently afterward. **Show both** previews the pieces together. The minimum rim gap updates as you work. It measures horizontal clearance and assumes the pot is centred. Check that any custom spacers support the pot base. Use **Download set · ZIP** (in Expert mode on automatic air pots) to get all STLs, each resting at Z = 0 for slicing. The header download exports just the active part.

## Printing and soil

For STL designs, use **Set printer size** below the preview to enter the usable width, length and height in mm. The app remembers this setting in your browser. Click the fit result to change or clear it. The check compares each part's full dimensions, including the rim and spacers, against a rectangular print volume in two flat orientations. Allow extra space in your slicer for brims, supports and any excluded areas.

The soil estimate measures the inside of the pot from the base to the rim. It accounts for wall thickness, rounded corners, flare and curvature, treating mesh openings as closed. Roots and space left for watering reduce the amount of soil needed.

## Original air-pot projects

Opening a saved design without a substrate grade preserves its original geometry, engraving and export options. Look in **Expert mode** for its technical controls. **Use automatic design** switches the working copy to the new construction with medium substrate. Check the dimensions before saving. The following Flat Print and modifier instructions apply only to original designs.

### Original Flat Print

Choose **Rectangle → Expert mode → Flat Print** to print six pieces. Leave the box unchecked for the original one-piece pot. Switch between **Assembled** and **Flat layout** above the preview. The preview dimensions describe the selected view.

**Download STL** offers each part, a ZIP of six STLs, and a single STL with six separate bodies. Set the usable printer size to preview and download individual plates. The suggested layout allows 5 mm between parts and tries 90° rotations. Check brim space and excluded areas in the slicer. If a single part exceeds the build volume, reduce the pot dimensions or use a larger printer.

Print the files as oriented, with both grooves facing up. Insert the two long walls into the base and fit the short walls between them. Flip the open frame over and seat it on all four walls. The default clearance is 0.2 mm on each side of the wall, giving a 2.8 mm groove for a 2.4 mm wall. The fit is a slip joint. Support a filled pot from the base.

The plate retains the selected base thickness under the groove. The rails extend outside the body and the top rim widens automatically if needed to enclose the groove and any engraving. Rim depth controls the insertion depth, with a minimum engagement of 3 mm. A solid margin separates the drain openings from the inner rail.

### Slicer-generated Mesh

Enable **Slicer-generated Mesh** under **Flat Print** to replace the modelled openings with solid panels. The cell size and mesh width settings are hidden and ignored until you switch back. **Download STL → Parts** exports six printable parts. **Modifiers** exports five separate volumes for the base and four walls. The open top frame has no modifier.

#### Bambu Studio project

Set **Infill density** (default 25%, range 1–99%), then choose **Bambu Studio project · 3MF**. Open the file as a project in Bambu Studio and slice all plates. The project uses the Bambu Lab A1 with a 0.4 mm nozzle, the 0.20 mm Standard process, Bambu PLA Basic and a textured PEI plate. Smaller usable dimensions set in the editor constrain the layout. The A1 limit is 256 × 256 × 256 mm. If a part does not fit, the STL downloads remain available.

The six objects have three wall loops and 100% infill. Each of the five attached modifiers uses three wall loops and Rectilinear infill at 0° with the selected density. Top and bottom shell layers and thickness are zero. Infill combination is off. The density affects the project only. The solid preview and STL geometry stay unchanged.

#### Manual STL workflow

1. In Bambu Studio, import a part and its matching `-modifier.stl` together as one multipart object. You can also pair the two files for a complete plate or the flat layout. Keep their shared coordinates, including Z = 0 at the underside of the base.
2. In the object list, change the type of the `-modifier.stl` volume to **Modifier**. Set the main object to 100% infill for solid borders and joints.
3. Only on the modifier, set top and bottom shell layers **and** shell thickness to zero. Start with **Rectilinear** sparse infill at 25% density and 0° direction. Adjust the density for the desired spacing.
4. Check the sliced preview for open drainage and straight lines alternating by 90° between layers. STL files contain geometry only. Without the modifier settings the panels will print closed.

## Engraving

Choose flutes, waves or diamonds, add up to 24 characters of lettering, or combine them. The recesses are part of the STL. Ceramic pots and trays use the outside walls. Original air-pruning pots use the solid top rim. Automatic designs reserve the rim for structure and connections. Use **Front** to inspect the lettering and increase rim depth if needed. Letter height is a maximum and the text scales down to fit. The browser renders the letter shapes using its sans-serif font. Cut depth is limited to half the wall thickness or 3 mm, whichever is smaller. Check fine details at your intended print resolution in the slicer.

## Projects and presets

Open **Projects** in the header to save a named design with a thumbnail. Matched projects include both parts and their independent settings, even when **Show both** is off. You can reopen or delete a project from the editor or launcher. Projects, presets and printer dimensions are local to the current browser and site. Clearing site data removes them.

Original air-pot styles in Expert mode return to the original editor. Built-in styles keep the current diameter or width and length. Try **Straight walls** in the ceramic editor to remove the flare, curve and projecting lip. **Save as…** stores all settings for one design, including its dimensions, in this browser. Select a saved preset to restore or delete it. Using a preset in the matching dialog recalculates its footprint for the other part. Unsaved changes and the active pairing last until the page reloads.

Run `node --test` to check sizing, mesh generation and STL geometry.

## Dimensions

All settings are in millimeters. Diameter, width and length measure the outside of the pot body. The top rim extends beyond the body by the configured top rim width on each side. Rectangle width and length control opposite pairs of sides independently.

For original air-pot designs, cell size is the target opening size. Mesh width sets the material between openings. The floor uses a straight grid of rectangular openings. Round pots clip the floor grid at the circular border and use straight chords for the wall openings. Wall and base thickness control material depth. Rim depth controls the solid bands at the top and bottom.

Trays have a solid floor, adjustable wall and base thickness, configurable corner rounding, and up to 12 integrated spacers. Spacer height and diameter are shared. X and Y positions are measured from the centre of the tray and can be edited individually.

Ceramic-style pots have a flat underside, adjustable flare, wall curve, corner radius and rim. The base has four wire holes with an adjustable margin and diameter. In the round shape the four holes are distributed diagonally around the base. A configurable circular drainage area contains an integrated mesh. Set the drain diameter to zero to omit the drainage area. Ceramic finishes change the preview color. STL stores the geometry.

Standalone drainage screens have five settings in millimeters: diameter, material thickness, hole diameter, centre-to-centre hole spacing, and border width. Round openings at the perimeter are clipped at the solid border.

The app includes [Earcut](https://github.com/mapbox/earcut/tree/v3.0.2) for triangulating the floor cutouts. Its ISC license is included in `public/vendor/earcut.LICENSE`.

## Cloudflare

`wrangler.jsonc` configures Cloudflare Workers Static Assets to serve `public/`. Use `npx wrangler dev` for a local Cloudflare preview. This repository has no deployment workflow.
