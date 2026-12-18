# Automatic air-pruning pots

**Lightweight revision, 18 December 2026.** The owner reported a successful first print of the previous automatic design. The lighter design has only been tested digitally. Bambu Studio 02.09.02.65 on macOS opened and sliced 18 lightweight 3MF projects on 30 plates via its CLI. Fit, wet-load strength, fatigue and outdoor durability still require physical tests. Support a filled pot from underneath.

The comparison uses the same shapes, dimensions and grades as commit `cac0d47`. Studio predicts 35.7–41.3% less filament and 26.8–34.4% less time for rectangles, 31.5–38.9% less filament and 19.6–28.3% less time for round pots. The number of plates stays the same. Only the automatic air-pruning geometry and its rectangular slicing process change. Previously saved automatic projects regenerate with the lighter geometry. Existing 3MF files keep their original geometry.

## Workflow and ownership

- The automatic design stores shape, body dimensions and a substrate grade. `studio.mjs` calls `buildAir` for both the preview and matching. The print worker rebuilds the same parts from a snapshot, indexes their triangles and compresses the native 3MF. If module workers are unavailable the editor can export the existing plan directly. All work runs locally.
- `air.mjs` resolves sizes, sockets, corner fingers and assembly transforms. `air-geometry.mjs` builds the walls and floor. `round-air.mjs` makes the round shell. Each printable part is one closed mesh. Assembly transforms only affect the preview. Flat views, STL and 3MF use the bed-facing meshes at Z = 0.
- `air-profile.mjs` selects the process, material, machine and usable bed. `flat-layout.mjs` places whole parts, trying 90° turns with 5 mm between bounding boxes. The 3MF writer centres each plate separately, with at least 6 mm edge reserve on all four sides. This leaves room for the A1 front priming line. Both machines have empty excluded-area lists in the bundled profiles. Head-wrap detection zones remain in the machine settings. Skirts, brim and support are off. No part is scaled or split to force a fit.
- The default A1 has a 256 mm bed, with 244 mm used. The A1 mini has 180 mm, with 168 mm used. Both use a 0.4 mm nozzle. The mini uses its own Generic PETG preset. Generic PETG is also available on the A1. Expert choices are stored under `bonsai-pot-studio.air-printer.v1`. The other editors retain their independent STL volume check.
- A missing or null `substrate` selects the original builder. Saved projects and presets keep their dimensions, original technical fields, engraving, tray matching and exports. Original styles are labelled separately. Switching to automatic uses medium grade, keeps dimensions and reports out-of-range inputs. The saved source remains unchanged until explicitly replaced. The automatic route has no modifier volumes.

## Rules in millimetres

Body sizes are 70–238 per rectangular side or 60–244 diameter, height 46–140. The rectangular rim adds 3 on every side, and the height includes the feet and hook tips. Round dimensions include the entire shell. Tray matching uses the same projection. On the mini the maximum rectangular body is 162 per side, or 168 diameter.

Let S be the larger body span or diameter. Choose a column by the larger of S and 1.7 times the height. These are design heuristics, with no certified load rating.

| Feature, previous → lightweight | ≤115 | >115 through 175 | >175 |
|---|---:|---:|---:|
| Rectangular side grid | 1.6 → 0.8 | 1.6 → 0.8 | 2.4 → 1.2 |
| Rectangular floor grid | 1.6 → 1.0 | 1.6 → 1.0 | 2.4 → 1.6 |
| Wall at ribs and latches | 2.8 → 2.0 | 3.2 → 2.2 | 3.6 → 2.6 |
| Floor frame and open top frame thickness | 4 → 2.8 | 4.6 → 3.2 | 5.2 → 3.6 |
| Minimum intermediate rib width | 3.2 → 2.4 | 3.8 → 2.8 | 4.4 → 3.2 |
| Round wall | 2 → 1.2 | 2.4 → 1.2 | 2.8 → 1.6 |
| Round floor above air channels | 2.4 → 1.6 | 2.8 → 1.8 | 3.2 → 2.0 |
| Minimum round top band | 4 → 2.8 | 5 → 3.6 | 6 → 4.2 |

Print thicknesses use whole 0.20 layers. In-plane rib widths and the round wall use multiples of 0.40 for 0.42 tracks with overlap. The smallest round wall retains three nominal tracks. The largest retains four. The rectangular top frame keeps its 3 mm outer projection for tray fit and a 2 mm inner margin before slot clearance. Total rail widths are 7, 7.2 and 7.6. The lower perimeter extends 5.6 inward from the inside of each wall to accommodate feet and wire ports.

### Rectangular assembly

1. Print all plates. Let the parts cool flat. The four walls have smooth bed faces and recessed outer grids. Turn the base feet down. The two primary walls have full corner fingers at both top and bottom. Place them opposite each other, on the longer sides when unequal.
2. Stand the four walls together with bed faces inward. Interleave the complementary fingers before seating the walls. Align the lower hooks with the base slots. Press evenly along opposing sides while supporting the base. Do not force a jammed hook.
3. Press the open top frame onto the upper hooks in stages. Verify that both shoulders of every catch have emerged beyond the far face, including underneath. Reject cracked, whitened or partially engaged catches. Thread tie-down wire through the four 2.8 mm square holes on the solid floor margin. Keep wire clear of the feet.

The wall shoulder height is the overall height less 4 for the feet, two frame thicknesses and 3 for the top hook tips. Each edge has at least two opposed-arm catches. End centres are 22 from each corner, with at most 68 between centres. The 15.2-wide full-depth lands keep the mesh away from the flexures. Each latch has two 1.8-wide arms, rounded 1.2 relief slots, a central locator and tapered lead-ins. Arms flex in the print plane. The thinner cap moves the hook shoulder closer to the wall. Extending the slots into the wall to 11.2, 11.4 or 11.6 preserves the original distance between each shoulder and the slot end. The 0.8-long flat back of the hook provides positive retention after insertion. No adhesive or friction preload is required by the design.

Clearance per side c = 0.22 + 0.0006 × S. The slot is (9.6 + 2c) × (wall + 2c). Each hook projects 1 past the neck, leaving 1 − c nominal overlap and 0.32 axial play. Complementary shoulder steps have c clearance in height and depth. A centred ±0.2% relative span mismatch is a sensitivity case. At S = 238 it leaves about 0.125 lateral clearance and 0.399 overlap on the limiting sides. Actual shrinkage, first-layer spread, arm deflection, creep and assembly forces require measurement.

Maximum wall field spans are 52, 44 and 36.4. Floor limits stay tighter at 38, 36 and 35.2. The generator divides the space between solid members into the fewest equal bays that meet each limit. A 110 × 90 × 60 pot loses the horizontal divider on all four walls and one vertical divider on each long wall. The 85 × 70 × 50 example already had only the essential latch lands. The 160 × 110 × 70 loses two vertical dividers per long wall. The 230 × 180 × 95 keeps its previous wall and floor subdivision.

Pads under crossings and along the perimeter preserve 4 mm of air below the frame. The pads are 3.2 × 1.6, 2.4 × 2.4 and 3.2 × 2.4. These sizes let the paired perimeter tracks cover the centre. Trial pads of 2 and 2.8 square left a narrow hollow core in Studio. Hook tips finish 1 mm above the support plane. The base prints soil face down, so the ribs and feet grow on solid material.

### Openings and slicing

| Grade | Particle size | CAD opening | Flat pitch | Flat G-code width | Round floor G-code width | Round wall clear height |
|---|---:|---:|---:|---:|---:|---:|
| Fine | 1–3 | 0.92 | 1.72 | 0.889–0.890 | 0.861–0.909 | 1.0 |
| Medium | 3–5 | 1.50 | 2.30 | 1.469–1.470 | 1.442–1.489 | 1.6 |
| Coarse | 5–8 | 2.28 | 3.08 | 2.249–2.250 | 2.222–2.269 | 2.2 |

Each rectangular field centres complete openings. Spare width goes into its borders. The 0.80 bars accommodate two adjacent 0.42 tracks at 0.20 layer height. Each field still has four alternating blocks X, Y, X, Y. Side blocks use 1/1/1/1 layers, or 2/1/1/2 for large pots. Small and medium floors use 2/1/1/1 when width ≤ length and 1/1/1/2 otherwise. The fifth layer reinforces the shorter span. Large floors use 2/2/2/2. After each direction change the new bars bridge between the preceding bars. The solid frame runs through all four blocks. Only exterior faces are emitted, so the grid and frame form one mesh without internal caps at crossings or bar ends.

For rectangular projects, `top_one_wall_type` is set to `not apply`. With Studio's inherited single perimeter on top surfaces, the first single-layer course changed to diagonal fill just inside some bar ends. On the 85 × 70 × 50 medium-grade trial, 24 of 13,280 junction probes fell outside tolerance. Increasing infill overlap from 15% to 23% closed these small gaps at 130 min. Keeping full perimeters closed them at 124 min with the original overlap. The round project retains its previous profile.

Round pots print upright in one piece. The floor uses concentric openings and 1.2-wide rings with radial spokes that merge toward the hub. Four dedicated wire holes have 2.8 radial clearance in the model. A 2.4-high network of open-ended channels under the floor admits air. Two fifths of each outer sector form a continuous post. The remaining three fifths open between belts, with a maximum nominal outer arc of 4.8. The limiting wall dimension is the height rounded to a whole layer. The first solid belt above the floor is 2.2 high. The upper band stays within the wall envelope. The air channels and short lintels involve bridging. Studio classifies some of these moves as overhang walls.

Dust, undersize pieces and irregular particles can escape, including through the separate wire ports and latch reliefs. These figures describe sliced paths. They exclude physical sagging, swelling, strings and nozzle variation.

## Bambu project

The [eSUN A1 PETG+HS download](https://www.esun3d.com/media/esun/catalog/specifications/file/2/A1/a1%20esun%20petg+hs%20filament.json) was checked against the locally installed preset and the download's source metadata from [eSUN](https://www.esun3d.com/parameters-download). The original file is version 1.8.0.13 with SHA-256 `8c130c1e524729fae6e3a50e85a411868cf5a8c0a0ebba980b1db552674de886`. It inherits Bambu PETG Basic @BBL A1. The project embeds the resolved settings and the A1 machine commands, including start, layer change and shutdown. The preset name retains the supplier's spacing.

The vendor overrides are 260 °C for the first and following layers, 20 mm³/s maximum and layer cooling slowdown disabled. The inherited flow ratio is 0.94. Project adjustments use 75 °C on Textured PEI and density 1.26 g/cm³ from the [eSUN data sheet](https://www.esun3d.com/uploads/eSUN_PETG%2BHS-Filament_TDS_V1.0.pdf). The inherited plate value was 70 °C. This is an application-specific combination of published settings, pending a physical print of this revision.

The process starts from 0.20mm Standard, with fixed first and subsequent layers, adaptive height and infill combination disabled, 4 classic wall loops, 100% Rectilinear and no modifier. The first-layer line width is 0.42, elephant-foot compensation is zero to preserve narrow bars, and first-layer perimeter/fill speeds are 25/45 mm/s. Outer/inner walls use 80/130, solid infill 125 and bridges 25 mm/s. The volumetric limit still applies. Open as a project and slice all plates. Changing profiles or using the STL alone can change these results.

The generated snapshot in `public/vendor/bambu-profiles.mjs` comes from Bambu Lab's BBL profiles in Bambu Studio 02.09.02.65 and the above eSUN file. Regenerate with `node scripts/profiles.mjs "/path/to/original.json" "/path/to/profiles/BBL"`. Review changes to machine templates and re-slice before using a different source version.

## Digital results

The previous results come from the retained Studio runs for `cac0d47`. Each pair uses the same A1, 0.4 mm nozzle, eSUN PETG+HS, textured PEI, fixed layer height and speeds. Project settings were compared across all 18 pairs. Only the rectangular top perimeter option and its settings metadata differ. Times include preparation per plate. Percentages use unrounded totals. Physical use and elapsed time can vary.

| Body × height | Grade | Plates | Previous → light (h:mm) | Time saved | Previous → light (g) | PETG saved |
|---|---|---:|---:|---:|---:|---:|
| 85 × 70 × 50 | Fine | 1 | 2:57 → 2:10 | 26.8% | 56.6 → 36.3 | 35.7% |
| 85 × 70 × 50 | Medium | 1 | 2:54 → 2:04 | 28.4% | 57.5 → 35.7 | 37.9% |
| 85 × 70 × 50 | Coarse | 1 | 2:50 → 2:02 | 28.1% | 57.5 → 36.3 | 37.0% |
| 160 × 110 × 70 | Fine | 2 | 7:31 → 5:06 | 32.1% | 152.0 → 90.5 | 40.4% |
| 160 × 110 × 70 | Medium | 2 | 7:11 → 4:52 | 32.3% | 150.2 → 90.1 | 40.0% |
| 160 × 110 × 70 | Coarse | 2 | 6:57 → 4:34 | 34.4% | 148.9 → 87.4 | 41.3% |
| 230 × 180 × 95 | Fine | 4 | 17:28 → 11:53 | 31.9% | 366.3 → 222.4 | 39.3% |
| 230 × 180 × 95 | Medium | 4 | 16:22 → 11:14 | 31.4% | 357.1 → 214.9 | 39.8% |
| 230 × 180 × 95 | Coarse | 4 | 15:36 → 10:54 | 30.1% | 346.2 → 214.9 | 37.9% |
| Ø85 × 50 | Fine | 1 | 3:06 → 2:28 | 20.5% | 43.1 → 28.8 | 33.2% |
| Ø85 × 50 | Medium | 1 | 3:00 → 2:20 | 22.2% | 40.3 → 27.6 | 31.5% |
| Ø85 × 50 | Coarse | 1 | 2:52 → 2:18 | 19.6% | 39.4 → 26.3 | 33.3% |
| Ø160 × 70 | Fine | 1 | 9:49 → 7:09 | 27.2% | 152.3 → 93.0 | 38.9% |
| Ø160 × 70 | Medium | 1 | 9:12 → 6:38 | 27.9% | 143.3 → 88.0 | 38.6% |
| Ø160 × 70 | Coarse | 1 | 8:33 → 6:15 | 27.0% | 137.4 → 83.9 | 38.9% |
| Ø230 × 95 | Fine | 1 | 21:32 → 15:30 | 28.0% | 348.4 → 225.2 | 35.4% |
| Ø230 × 95 | Medium | 1 | 20:12 → 14:29 | 28.3% | 328.0 → 212.0 | 35.4% |
| Ø230 × 95 | Coarse | 1 | 18:50 → 13:47 | 26.9% | 310.8 → 201.6 | 35.1% |

### Expected trade-offs

The original has thicker bars and rails and is expected to deflect less. The new wall grids have half the thickness with the same opening widths and three direction changes. They have fewer repeated layers to tolerate a poor bridge or local adhesion defect. Larger bays on short walls can increase bowing. The upright shell keeps its continuous posts and short bridges, with thinner posts and belts. Inspect both versions for bridge sag and splitting at crossings.

Catch count, arm length, in-plane width, overlap and clearance are preserved. The new arms have about 69–72% of the original cross-sectional area. Expect less spring force and a lower reserve against tearing. The deeper floor grid relative to the wall grid and the distributed feet help support wet substrate on a bench. When lifted, the feet no longer carry the weight and the thinner floor and frame are more likely to flex. No allowable load follows from these dimensions.

### Checks on the lightweight projects

- The independent mesh check read back all 63 parts from the 3MF archives. They had finite coordinates, nonzero-area faces, positive volume, a single connected manifold per part, matching dimensions and Z minimum zero. Pairwise boolean intersection of assembled solids returned 0 mm³ at six decimal places. The six-piece assemblies had no detected collisions in the seated position. The check does not simulate insertion.
- All 30 plates sliced successfully with no plate warning in Studio’s result JSON. Some round slices logged Voronoi retries during gap fill. The CLI completed those slices. The toolpath checks passed after the retries. Only a print can validate the gap fill, first-layer adhesion and bridge sag.
- The G-code check parses positive-extrusion line segments and Studio line widths. It verifies 0.20 increments, the actual first, intermediate and last layers, bed clearance, expected part count, final height and absence of support paths. Arc fitting is disabled. The centred clear diameter is twice the smallest distance from a cell centre to any extruding track minus the track width, minimized across layers. This approximates the available space using nominal deposited widths. Round wall height uses consecutive open layers at the angular centre of each slot, at mid-wall depth.
- All 77,656 regular floor and flat wall openings and 9,112 round wall slots met the grade limits. The rectangular checks sampled both tracks at both ends of each bar, from the field edge to 0.48 into the frame or rib, on every woven layer. Zero of 572,160 probes missed the nominal bead envelope by more than 0.02. That checks local coverage. It cannot measure interlayer fusion.
- First, middle and last part sections included the opposing hook shoulders, open slots and final foot pads. Half-slot width minus nominal wall half-thickness measured 0.271, 0.316 and 0.358 for the three sizes. The two relief channels beside each arm had 1.2 clear width at three sampled depths. The pads were present at all 9, 20 and 42 support points respectively. These are digital clearances before first-layer spreading or differential cooling.
- The Node suite passed all 34 tests. The Chromium smoke test covered a large rectangular download, plate view, validation, saving and reopening a project, switching printers, a legacy preset, conversion and navigation to ceramic, tray and drainage editors. The slicing matrix covers the default printer and filament.

Outside the comparison matrix, four more rectangular 3MFs passed the same mesh, slicing, opening, junction and joint checks. These covered the minimum size (70 × 70 × 46, coarse), reversed floor reinforcement (70 × 110 × 50, fine), fewer wall ribs (110 × 90 × 60, medium) and a shallow large-tier body (176 × 70 × 46, coarse).

### Historical alternatives

All coupons were 80 × 50 × 2, with the same PETG process. A count of lines beginning with `G1 E-` is a repeatable proxy for retractions, including start and end commands. Estimates vary slightly across runs.

| Coupon | Time | Mass | Negative E commands |
|---|---:|---:|---:|
| Integrated bars changing every 0.20 | 29 min 44 s | 5.38 g | 276 |
| Integrated bars in four 0.40 blocks, 2 mm frame | 23 min 40 s | 4.94 g | 237 |
| Conventional through-grid | 40 min 25 s | 6.63 g | 3,617 |
| Rectilinear at 22%, 12 wall loops, no shells | 14 min 44 s | 4.08 g | 24 |
| Original modifier at 22% | 16 min 49 s | 4.37 g | 65 |

The unmodified Rectilinear coupon made long single-track runs to the perimeter with approximately 1.85 pitch. It is attractive for speed. The tested shell-free settings would also expose the broad structural lands to sparse fill. The modifier separates the turnarounds from the exterior frame. Neither test establishes a joint strength. The integrated grid gives two tracks per bar, explicit crossings and solid latches. The lightweight version only repeats courses where the thickness budget allows. Grouping reduces unsupported direction changes and package size. Conventional holes required thousands of separate short perimeter loops.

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

Use a 230 × 180 × 95 rectangular pot, medium grade, on the specified A1 and PETG+HS profile. Repeat on at least three independent prints before assigning a working load. The thresholds below are proposed acceptance criteria. No lightweight specimen has been tested. Use the same fixture and measured load on a previous-version control for comparison.

1. Record filament lot, conditioning, printer calibration, ambient temperature and slicer version. Check the first layer, bridges, crossings, wire ports and all hooks under magnification. Gauge at least five openings per panel including rim and rib junctions. Reject any disconnected bar, blocked region, cracks or incompletely engaged latch. Measure assembled frame gaps, foot contact and initial flatness.
2. On a rigid level surface, fill to 10 mm below the rim with saturated 3–5 mm substrate. Let it drain for ten minutes. Weigh the entire assembly. Define working mass M as the greater of the measured gross mass and the heaviest intended planted assembly. Use distributed sealed ballast for any difference, keeping the load off the rim.
3. Hold M for 24 hours, rewetting and weighing to maintain M. Measure displacement from the original frame reference at the centre, between feet and at mid-wall after 10 minutes, 1 hour and 24 hours. Target at most 1 mm floor sag between supports and 2 mm wall bow. Check drainage and every joint for movement.
4. Over a padded catch surface, use a fixture supporting opposite long frame rails near the corners. Keep hands clear beneath the pot. Raise 50 mm, hold 10 seconds and lower gently, 50 times at M. Inspect every ten cycles. Repeat ten cycles from the short rails. Reject any release, fracture, whitening, growing joint gap over 0.5 mm or floor deflection above 3 mm while suspended.
5. Apply 1.5 M gross mass with uniformly distributed ballast for one hour on the feet and one controlled 60-second lift in the same fixture. Stop immediately on progressive deformation or release. After unloading for one hour require less than 0.5 mm permanent set, intact joints and fully seated hooks. Record photos, measurements and failure mode. A pass would cover that test condition only. Heat, UV, sustained creep, other sizes and other materials require separate evaluation.
