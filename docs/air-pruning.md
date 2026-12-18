# Automatic air-pruning pots

**Release check, 18 December 2026.** Bambu Studio 02.09.02.65 on macOS opened and sliced all 18 exported projects via its CLI, spanning 30 plates. All checks below are digital. There has been no physical print, fit check, wet-load test or long-term outdoor test. The catches are designed to resist lifting. Their actual strength and fatigue life remain unknown. Support the base of a filled pot.

## Workflow and ownership

- The automatic design stores shape, body dimensions and a substrate grade. `studio.mjs` calls `buildAir` for both the preview and matching. The print worker rebuilds the same parts from a snapshot, indexes their triangles and compresses the native 3MF. If module workers are unavailable the editor can export the existing plan directly. All work runs locally.
- `air.mjs` resolves sizes, sockets, corner fingers and assembly transforms. `air-geometry.mjs` builds the walls and floor. `round-air.mjs` makes the round shell. Each printable part is one closed mesh. Assembly transforms only affect the preview. Flat views, STL and 3MF use the bed-facing meshes at Z = 0.
- `air-profile.mjs` selects the process, material, machine and usable bed. `flat-layout.mjs` places whole parts, trying 90° turns with 5 mm between bounding boxes. The 3MF writer centres each plate separately, with at least 6 mm edge reserve on all four sides. This leaves room for the A1 front priming line. Both machines have empty excluded-area lists in the bundled profiles. Head-wrap detection zones remain in the machine settings. Skirts, brim and support are off. No part is scaled or split to force a fit.
- The default A1 has a 256 mm bed, with 244 mm used. The A1 mini has 180 mm, with 168 mm used. Both use a 0.4 mm nozzle. The mini uses its own Generic PETG preset. Generic PETG is also available on the A1. Expert choices are stored under `bonsai-pot-studio.air-printer.v1`. The other editors retain their independent STL volume check.
- A missing or null `substrate` selects the original builder. Saved projects and presets keep their dimensions, original technical fields, engraving, tray matching and exports. Original styles are labelled separately. Switching to automatic uses medium grade, keeps dimensions and reports out-of-range inputs. The saved source remains unchanged until explicitly replaced. The automatic route has no modifier volumes.

## Rules in millimetres

Body sizes are 70–238 per rectangular side or 60–244 diameter, height 46–140. The rectangular rim adds 3 on every side, and the height includes the feet and hook tips. Round dimensions include the entire shell. Tray matching uses the same projection. On the mini the maximum rectangular body is 162 per side, or 168 diameter.

Let S be the larger body span or diameter. Choose a column by the larger of S and 1.7 times the height. These are design heuristics, with no certified load rating.

| Feature | ≤115 | >115 through 175 | >175 |
|---|---:|---:|---:|
| Rectangular wall at ribs and latches | 2.8 | 3.2 | 3.6 |
| Floor frame and open top frame thickness | 4 | 4.6 | 5.2 |
| Minimum intermediate rib width | 3.2 | 3.8 | 4.4 |
| Layers per direction block | 2 | 2 | 3 |
| Total woven thickness | 1.6 | 1.6 | 2.4 |
| Round wall | 2 | 2.4 | 2.8 |
| Round floor above air channels | 2.4 | 2.8 | 3.2 |
| Minimum round top band | 4 | 5 | 6 |

### Rectangular assembly

1. Print all plates. Let the parts cool flat. The four walls have smooth bed faces and recessed outer grids. Turn the base feet down. The two primary walls have full corner fingers at both top and bottom. Place them opposite each other, on the longer sides when unequal.
2. Stand the four walls together with bed faces inward. Interleave the complementary fingers before seating the walls. Align the lower hooks with the base slots. Press evenly along opposing sides while supporting the base. Do not force a jammed hook.
3. Press the open top frame onto the upper hooks in stages. Verify that both shoulders of every catch have emerged beyond the far face, including underneath. Reject cracked, whitened or partially engaged catches. Thread tie-down wire through the four 2.8 mm square holes on the solid floor margin. Keep wire clear of the feet.

The wall shoulder height is the overall height less 4 for the feet, two frame thicknesses and 3 for the top hook tips. Each edge has at least two opposed-arm catches. End centres are 22 from each corner, with at most 68 between centres. The 16-wide full-depth lands keep the mesh away from the flexures. Each latch has two 1.8-wide arms, rounded 1.2 relief slots, a central locator and tapered lead-ins. Arms flex in the print plane. The flat back of the hook provides positive retention after insertion. No adhesive or friction preload is required by the design.

Clearance per side c = 0.22 + 0.0006 × S. The slot is (9.6 + 2c) × (wall + 2c). Each hook projects 1 past the neck, leaving 1 − c nominal overlap and 0.32 axial play. Complementary shoulder steps have c clearance in height and depth. A centred ±0.2% relative span mismatch is a sensitivity case. At S = 238 it leaves about 0.125 lateral clearance and 0.399 overlap on the limiting sides. Actual shrinkage, first-layer spread, arm deflection, creep and assembly forces require measurement.

Wall fields are at most 35 × 34. Floor fields are at most 34 × 34. Continuous ribs run between fields. Square pads under rib crossings and the perimeter create a 4 mm air gap below the structural frame. Hook tips finish 1 mm above the support plane. The base prints soil face down, so its pads and thicker ribs grow on solid material.

### Openings and slicing

| Grade | Particle size | CAD opening | Flat pitch | Flat G-code width | Round floor G-code width | Round wall clear height |
|---|---:|---:|---:|---:|---:|---:|
| Fine | 1–3 | 0.92 | 1.72 | 0.889–0.890 | 0.862–0.910 | 1.0 |
| Medium | 3–5 | 1.50 | 2.30 | 1.469–1.470 | 1.442–1.489 | 1.6 |
| Coarse | 5–8 | 2.28 | 3.08 | 2.249–2.250 | 2.222–2.268 | 2.2 |

Each rectangular field centres complete openings. Spare width goes into its borders. The 0.80 bars accommodate two adjacent 0.42 tracks at 0.20 layer height. The sequence X, Y, X, Y changes direction after two or three layers. That leaves three direction changes. The first course after each change spans the preceding bars. Its following course has support along the same direction. The solid frame continues through all four blocks. The generator emits only exposed boundary faces, leaving no internal seam at a crossing or bar end. The bars merge into the frame and ribs on both ends. Studio may subdivide an uninterrupted extrusion into shorter speed-controlled moves over the openings.

Round pots print upright in one piece. The floor uses concentric openings and 1.28-wide rings with radial spokes that merge toward the hub. Four dedicated wire holes have 2.8 radial clearance in the model. A 2.4-high network of open-ended channels under the floor admits air. Two fifths of each outer sector form a continuous post. The remaining three fifths open between belts, with a maximum nominal outer arc of 4.8. The limiting wall dimension is the height rounded to a whole layer. The upper band stays within the wall envelope. The air channels and short lintels involve bridging. Studio classifies some of these moves as overhang walls.

Dust, undersize pieces and irregular particles can escape, including through the separate wire ports and latch reliefs. These figures describe sliced paths. They exclude physical sagging, swelling, strings and nozzle variation.

## Bambu project

The [eSUN A1 PETG+HS download](https://www.esun3d.com/media/esun/catalog/specifications/file/2/A1/a1%20esun%20petg+hs%20filament.json) was checked against the locally installed preset and the download's source metadata from [eSUN](https://www.esun3d.com/parameters-download). The original file is version 1.8.0.13 with SHA-256 `8c130c1e524729fae6e3a50e85a411868cf5a8c0a0ebba980b1db552674de886`. It inherits Bambu PETG Basic @BBL A1. The project embeds the resolved settings and the A1 machine commands, including start, layer change and shutdown. The preset name retains the supplier's spacing.

The vendor overrides are 260 °C for the first and following layers, 20 mm³/s maximum and layer cooling slowdown disabled. The inherited flow ratio is 0.94. Project adjustments use 75 °C on Textured PEI and density 1.26 g/cm³ from the [eSUN data sheet](https://www.esun3d.com/uploads/eSUN_PETG%2BHS-Filament_TDS_V1.0.pdf). The inherited plate value was 70 °C. This is an application-specific combination of published settings, pending a physical print.

The process starts from 0.20mm Standard, with fixed first and subsequent layers, adaptive height and infill combination disabled, 4 classic wall loops, 100% Rectilinear and no modifier. The first-layer line width is 0.42, elephant-foot compensation is zero to preserve narrow bars, and first-layer perimeter/fill speeds are 25/45 mm/s. Outer/inner walls use 80/130, solid infill 125 and bridges 25 mm/s. The volumetric limit still applies. Open as a project and slice all plates. Changing profiles or using the STL alone can change these results.

The generated snapshot in `public/vendor/bambu-profiles.mjs` comes from Bambu Lab's BBL profiles in Bambu Studio 02.09.02.65 and the above eSUN file. Regenerate with `node scripts/profiles.mjs "/path/to/original.json" "/path/to/profiles/BBL"`. Review changes to machine templates and re-slice before using a different source version.

## Digital results

The table uses Studio's total predictions summed across plates, rounded to minutes and 0.1 g. Time includes preparation for each plate. Real consumption, purge, calibration and timing can vary. All entries use A1, eSUN and textured PEI.

| Body × height | Plates | Fine | Medium | Coarse |
|---|---:|---:|---:|---:|
| 85 × 70 × 50 | 1 | 2 h 57 · 56.6 g | 2 h 54 · 57.5 g | 2 h 50 · 57.5 g |
| 160 × 110 × 70 | 2 | 7 h 31 · 152.0 g | 7 h 11 · 150.2 g | 6 h 57 · 148.9 g |
| 230 × 180 × 95 | 4 | 17 h 28 · 366.3 g | 16 h 22 · 357.1 g | 15 h 36 · 346.2 g |
| Ø85 × 50 | 1 | 3 h 06 · 43.1 g | 3 h 00 · 40.3 g | 2 h 52 · 39.4 g |
| Ø160 × 70 | 1 | 9 h 49 · 152.3 g | 9 h 12 · 143.3 g | 8 h 33 · 137.4 g |
| Ø230 × 95 | 1 | 21 h 32 · 348.4 g | 20 h 12 · 328.0 g | 18 h 50 · 310.8 g |

- The independent mesh check read back all 63 parts from the 3MF archives. They had finite coordinates, nonzero-area faces, positive volume, a single connected manifold per part, matching dimensions and Z minimum zero. Pairwise boolean intersection of assembled solids returned 0 mm³ at six decimal places. It identified two issues in early iterations, missing hub faces and interfering diagonal corner transitions. Both were corrected before the final run.
- All 30 plates sliced successfully with no plate warning in Studio’s result JSON. Some round slices logged Voronoi retries during gap fill. The CLI completed those slices. The toolpath checks passed after the retries. Only a print can validate the gap fill, first-layer adhesion and bridge sag.
- The G-code check parses positive-extrusion line segments and Studio line widths. It verifies 0.20 increments, the actual first, intermediate and last layers, bed clearance, expected part count, final height and absence of support paths. Arc fitting is disabled. The centred clear diameter is twice the smallest distance from a cell centre to any extruding track minus the track width, minimized across layers. This approximates the available space using nominal deposited widths. Round wall height uses consecutive open layers at the angular centre of each slot, at mid-wall depth.
- All 65,872 regular floor and flat wall openings and 8,552 round wall slots met the grade limits. The rectangular checks sampled both tracks at both ends of each bar, from the field edge to 0.48 into the frame or rib, on every woven layer. Zero of 935,520 probes missed the nominal bead envelope by more than 0.02. That checks local coverage. It cannot measure interlayer fusion.
- First, middle and last part sections included the opposing hook shoulders, open slots and final foot pads. Half-slot width minus nominal wall half-thickness measured 0.271, 0.316 and 0.358 for the three sizes. The pads were present at all 9, 20 and 42 support points respectively. These are digital clearances before first-layer spreading or differential cooling.
- Chromium checks covered desktop and mobile rendering, both shapes, plate view, persisted printer switching, tray matching, opening an old modifier project, switching to automatic and visiting ceramic, tray and drainage editors. The 3MFs downloaded in the browser for the standard round and rectangular pots and the mini rectangle were also opened and sliced by Studio. The full matrix targets the default printer and filament.

### Alternatives

All coupons were 80 × 50 × 2, with the same PETG process. A count of lines beginning with `G1 E-` is a repeatable proxy for retractions, including start and end commands. Estimates vary slightly across runs.

| Coupon | Time | Mass | Negative E commands |
|---|---:|---:|---:|
| Integrated bars changing every 0.20 | 29 min 44 s | 5.38 g | 276 |
| Integrated bars in four 0.40 blocks, 2 mm frame | 23 min 40 s | 4.94 g | 237 |
| Conventional through-grid | 40 min 25 s | 6.63 g | 3,617 |
| Rectilinear at 22%, 12 wall loops, no shells | 14 min 44 s | 4.08 g | 24 |
| Original modifier at 22% | 16 min 49 s | 4.37 g | 65 |

The unmodified Rectilinear coupon made long single-track runs to the perimeter with approximately 1.85 pitch. It is attractive for speed. The tested shell-free settings would also expose the broad structural lands to sparse fill. The modifier separates the turnarounds from the exterior frame. Neither test establishes a joint strength. The selected grid gives two tracks per bar, repeat courses on the same supports, explicit crossings and solid latches. Grouping reduces unsupported direction changes and package size. Conventional holes required thousands of separate short perimeter loops.

For a second comparison the original geometries were re-sliced in the same PETG environment. At 160 × 110 × 70 the old 9 mm flat grid took about 4 h 33 and 91.5 g. The 25% modifier version took 2 h 56 and 78.4 g. The old round Ø160 × 70 with 9 mm cells took 4 h 42 and 81.1 g. These baselines have different openings, rim geometry and supports. The new designs cost more time and material, particularly for the upright round wall. The added material goes into smaller openings, deeper solid members, latches and distributed supports. No measured strength improvement is claimed.

### Reproduction

Use Node 22, Python with NumPy, Shapely 2 and manifold3d, and Bambu Studio. Set `BAMBU_STUDIO` to the CLI binary if it is outside the standard macOS application bundle. Use a fresh output directory. The scripts only slice locally and never send jobs to a printer.

```sh
node --test
out=$(mktemp -d)
node scripts/projects.mjs "$out"
node scripts/compare.mjs "$out"
node scripts/slice.mjs "$out"
python3 scripts/assembly.py "$out"/rectangle-*/ "$out"/round-*/
python3 scripts/toolpaths.py "$out"/rectangle-*/ "$out"/round-*/
python3 scripts/sections.py "$out"/rectangle-*/
```

With Playwright and Chromium available, serve `public/` locally and run `node scripts/browser.cjs http://127.0.0.1:8000/`. This uses an isolated browser context. It also checks empty dimensions while viewing a plate, saving and reopening, oversize handling and the actual download.

The generator writes the real project and a separate layout manifest for the probes. The slicer uses `--arrange 0 --orient 0 --slice 0` without settings overrides. Inspect each directory's `studio.log`, `result.json` and `plate_*.gcode`. The final numbers from the path check are the sample count, minimum, median and maximum opening in mm. The last group reports missed and total junction probes for rectangles or the corresponding wall statistics for round pots.

## Pending physical qualification

Use a 230 × 180 × 95 rectangular pot, medium grade, on the specified A1 and PETG+HS profile. Repeat on at least three independent prints before assigning a working load. The thresholds below are proposed acceptance criteria. No specimen has been tested.

1. Record filament lot, conditioning, printer calibration, ambient temperature and slicer version. Check the first layer, bridges, crossings, wire ports and all hooks under magnification. Gauge at least five openings per panel including rim and rib junctions. Reject any disconnected bar, blocked region, cracks or incompletely engaged latch. Measure assembled frame gaps, foot contact and initial flatness.
2. On a rigid level surface, fill to 10 mm below the rim with saturated 3–5 mm substrate. Let it drain for ten minutes. Weigh the entire assembly. Define working mass M as the greater of the measured gross mass and the heaviest intended planted assembly. Use distributed sealed ballast for any difference, keeping the load off the rim.
3. Hold M for 24 hours, rewetting and weighing to maintain M. Measure displacement from the original frame reference at the centre, between feet and at mid-wall after 10 minutes, 1 hour and 24 hours. Target at most 1 mm floor sag between supports and 2 mm wall bow. Check drainage and every joint for movement.
4. Over a padded catch surface, use a fixture supporting opposite long frame rails near the corners. Keep hands clear beneath the pot. Raise 50 mm, hold 10 seconds and lower gently, 50 times at M. Inspect every ten cycles. Repeat ten cycles from the short rails. Reject any release, fracture, whitening, growing joint gap over 0.5 mm or floor deflection above 3 mm while suspended.
5. Apply 1.5 M gross mass with uniformly distributed ballast for one hour on the feet and one controlled 60-second lift in the same fixture. Stop immediately on progressive deformation or release. After unloading for one hour require less than 0.5 mm permanent set, intact joints and fully seated hooks. Record photos, measurements and failure mode. A pass would cover that test condition only. Heat, UV, sustained creep, other sizes and other materials require separate evaluation.
