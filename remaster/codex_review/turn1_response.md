# World 1 — Art Direction & Graphics Review, Round 1

**Verdict: Major visual revision required. Hold World 1 sign-off.**

The current implementation has established the correct overall color families, recognizable gameplay geometry, a working layered renderer, and the beginnings of the right character animation language. But it is still visually a prototype of the intended art direction.

The target looks like somebody painstakingly constructed a miniature forest out of individually cut sheets of colored cardstock, felt, wire, glass beads, and sculpted clay, then photographed it under studio lighting.

The live game looks like a conventional WebGL platformer decorated with some paper-inspired textures.

That distinction is the heart of this review.

My subjective assessment against the supplied guides is **approximately 40% of the way to the intended visual quality**. The rendering architecture is considerably further along than the artwork.

I inspected the implementation on `remaster-exploration`, commit `08fa81f`, the actual baked textures, the three isolated World 1 backdrop layers, the exported FlowerBoss geometry, the campaign XML, and the capture scripts. I also measured colors directly from the supplied images.

This is a review and engineering specification. I made no repository changes, started no server, and did not rerun the browser parity suite.

---

# 1. Gap diagnosis, ranked by visual impact

| Priority | Subsystem | Current fidelity | Primary problem |
|---|---|---:|---|
| P0 | Forest, canopy and shadowbox depth | 25% | Repetitive rounded branches, flat lighting, missing paper layers |
| P0 | Stone-paper platforms | 30% | Excessively dark, generic polygon texture, weak material definition |
| P0 | Lighting and cast shadows | 30% | Missing physical interaction between foreground and backdrop |
| P0 | Grass, felt moss and dandelions | 25% | Uniform triangular strips and white lollipops |
| P1 | Goober | 55% | Correct identity, insufficient clay softness and facial readability |
| P1 | FlowerBoss and coral resin | 30% provisional | Dark materials, primitive stem, weak jaw construction |
| P1 | Wall-Slide Super-Jump | 50% | Mechanical stretch, generic starburst, insufficient silhouette transformation |
| P1 | Goal | 25% | Flat green rectangle containing a grid of identical spheres |
| P1 | HUD | 20% | Original saturated yellow UI visibly clashes with the diorama |
| P2 | Speech cards and fairy | 65% | Cards reasonably close, fairy missing most of its construction |
| P2 | Boost | 35% | Translucent yellow debug-looking rectangle |
| — | BoostFruit | Unrated | Actual fruit absent from supplied captures |

These percentages are art-direction judgments. The measurements below are independently sampled image data.

## 1.1 The value structure is fundamentally wrong

I sampled corresponding regions of the W1-1 target and live capture. For platform faces, I sampled the lower 42% of each face with the outer 8% horizontal margins excluded.

The numbers use an 8-bit display-space brightness estimate, `Y′ = 0.2126R + 0.7152G + 0.0722B`.

| Sample | Target median | Live median | Target Y′ | Live Y′ |
|---|---|---|---:|---:|
| Upper floating platform | `#5F7690` | `#22364F` | 115 | 52 |
| Lower floating platform | `#536781` | `#1E324B` | 101 | 48 |
| Right stone riser | `#495C74` | `#1E324B` | 90 | 47 |
| Upper platform fringe | `#98B7D1` | `#778A9B` | 178 | 135 |
| Pink felt region | `#D7B1BA` | `#A390A1` | 186 | 149 |
| Goober green body | `#689C46` | `#347F1D` | 139 | 104 |
| Speech paper | `#E5E5E7` | `#E3E1DF` | 229 | 225 |

The live stone is roughly half the target's display brightness. Goober is significantly darker, and the felt has lost its pink warmth.

But something even more revealing happens in the forest.

| Central forest sample | Target | Live |
|---|---:|---:|
| 10th-percentile brightness | 75 | 124 |
| Median brightness | 137 | 135 |
| 90th-percentile brightness | 184 | 141 |
| Brightness range, P90−P10 | **109** | **17** |

The forest's median brightness is almost perfect. Its internal light-and-shadow separation is nearly absent.

**This is why increasing global exposure or saturation will fail.** The artwork needs individually calibrated materials, stronger directional illumination, illuminated negative space, and substantial cast shadows.

---

## 1.2 Forest construction — the largest artistic gap

Compare Images 2 and 5.

The target has:

- Broad irregular trunks that fork into asymmetric branches.
- Inner strips of lighter paper laminated onto darker trunk silhouettes.
- Spiral tips that change width and curl back into themselves.
- Scalloped strips of felt growing along branches.
- Tiny hanging mint-colored beads suspended by thread.
- Large irregular openings into the luminous lavender back wall.
- Multiple overlapping planes with unmistakable physical shadows.

The current forest has four relatively straight trunks, similarly spaced rounded branches, repeated hook shapes, and a row of overlapping discs across the top.

Looking directly at `assets/diorama/bg/w1_mid.png` confirms this problem exists in the source artwork before runtime blur is applied.

The source of the issue is particularly clear in `render_backdrops.py`:

- `add_flat_curve()` constructs the trees from beveled curves.
- `add_puffy_paper_cluster()` constructs the canopy from cylinders.
- `hill_pts()` produces smooth mathematical waves.
- The dandelions consist primarily of straight stems and emissive spheres.
- `render_layers()` hides the other collections during each render, eliminating most opportunities for shadows between the separately baked layers.

The result resembles soft decorative tubing with discs attached.

**I would replace the World 1 forest artwork wholesale while retaining the existing parallax infrastructure.**

## 1.3 Platforms — the wrong visual material

The target's platforms resemble folded slate-colored cardstock:

- Long diagonal strata.
- Laminated, nested paper shapes.
- Brighter bevels.
- Dark narrow recesses.
- A substantial pale-blue folded fringe.
- Distinct front, side, and bottom edges.
- Shadows extending onto the forest behind them.

The current platforms resemble dark polygonal paving stones with black cavities.

The generated `stone_w1_albedo.png` itself has a median brightness of just 72. It is already a lit Cycles render, which is subsequently used as the color map of another lit `MeshStandardMaterial`.

That introduces a substantial risk of double shading.

There is also a real UV continuity issue in `GameplayThreeSurface.js`. `applyWorldSpaceBoxUVs()` receives the block's upper-left world coordinates but adds centered local geometry coordinates without compensating for half the block dimensions.

Different-size neighboring blocks therefore receive inconsistent texture origins.

This is visible in Image 5, especially on the right staircase.

## 1.4 Grass and dandelions — visually interchangeable repetition

The target's platform vegetation has elegance. Thin curved blades overlap, some bend dramatically, cyan glass beads catch light, and occasional larger flowers break the rhythm.

The current implementation repeats a 155-unit strip containing nearly identical triangles and evenly distributed dots.

The background dandelions are particularly problematic. They look like eleven oversized white map pins.

The baked `grass_w1_strip.png` confirms that this problem originates in the generated artwork. Increasing its resolution alone will accomplish very little.

## 1.5 Goober — recognizable, but still too synthetic

Goober is considerably closer than the environment.

The basic proportions are good. Retain the simple green silhouette, one eye, happy mouth, and complete absence of limbs.

However:

- The body falls into dark green too aggressively.
- The lower hemisphere is nearly black in some frames.
- The eye reads as a tiny mechanical assembly.
- The separate torus socket is too prominent.
- The mouth becomes a dark slit at gameplay scale.
- The body has very little of Candidate 1's soft, hand-pressed shape.
- Ground contact is visually weak.

The target looks like a small object sculpted by hand. The live character still visibly derives from a sphere.

## 1.6 Super-Jump — the effect is present, the performance is missing

Image 6 communicates that a special jump occurred. That is a useful foundation.

However, Image 4 is selling an entire character performance:

1. Compress against the wall.
2. Peel away from it.
3. Stretch into a directional teardrop.
4. Soar with a tapered clay tail.
5. Pancake on landing.

The current system primarily scales and rotates the entire character, including the face. The result is a flattened green oval with a distorted eye.

The starburst is also an overly regular radial graphic with a circular hole. The target has an asymmetric explosion of folded metallic paper.

## 1.7 Goal — currently a conspicuous placeholder

Image 7 is the weakest fully visible gameplay object.

The green square, regular six-by-five grid, identical miniature spheres, and blue eye dots resemble a texture debugging screen.

The target direction implies a joyful gathering of tiny handmade Goobers. This should be one of the most charming objects in the game.

There is also a horizontal backdrop seam visible near the top of this capture. I traced that to insufficient parallax-plane coverage, addressed below.

## 1.8 HUD — breaks the illusion immediately

The yellow Classic buttons visually overpower the bottom of every image.

The current `_applyHudTheme()` multiplies the original yellow textures by a cream tint. Multiplicative tinting cannot turn saturated yellow artwork into cream cardstock.

These need dedicated 3D-mode visual assets.

The timer also disappears against lighter parts of the background and becomes difficult to read against the dark right wall.

---

# 2. Additional captures needed

**Yes. Three of the six supplied gameplay captures miss the mechanic they are supposed to demonstrate.**

I verified this against the actual XML and capture script.

| Capture | Finding |
|---|---|
| Image 8, W1-3 | No visible Boost and no deathwalls. W1-3 contains zero deathwalls. Its first Boost begins at `y=-337`. |
| Image 9, W1-6 | The yellow rectangle is a Boost. The first BoostFruit is at `(266,-216)` and remains offscreen. |
| Image 10, W1-11 | No visible boss, coral floor, or bullets. `DEATHS:1` indicates the capture has already passed through a death/reload. |

I also located `remaster/live_captures/live_05_w1_l11_flowerboss_3d.png`. That older capture shows the boss and a small portion of the coral floor. It confirms the material and silhouette concerns, although it is insufficient for complete boss approval.

### Required Round 2 capture pack

| ID | Capture | Required state |
|---|---|---|
| A01 | W1-1 intro | Exact starting composition, HUD visible |
| A02 | W1-1 intro | Same frame, F8 enabled |
| A03 | W1-1 middle climb | Several floating platforms and long vertical walls |
| A04 | W1-1 Goal | Entire Goal and surrounding scenery |
| A05–09 | W1-1 Super-Jump | Coil, push-off, launch, soar, landing |
| A10 | W1-2 | First red hazard fully visible |
| A11 | W1-3 | First Boost centered, approximately `currenty=525` |
| A12 | W1-4 | Boost and deathwall together, approximately `currenty=230` |
| A13 | W1-6 | First fruit visible, approximately `currenty=476` |
| A14 | W1-6 | Fruit collected, golden trail active |
| A15 | W1-6 | Dense cluster of multiple fruits |
| A16 | W1-10 | Starting overlapping and narrow-wall geometry |
| A17 | W1-11 | Boss emerging, floor visible, player alive |
| A18 | W1-11 | Mouth open, actual projectile in flight |
| A19 | W1-11 | Same boss state with F8 |
| A20 | W1-11 | Late climb with boss pursuing |

The scroll values are suggestions for capture staging only.

Also provide:

- One 10–15 second real-time W1-1 climb recording.
- One 10–15 second W1-11 pursuit recording.
- One close-up each of Goober, a platform top, a coral hazard, and FlowerBoss.
- A contact sheet containing at least one representative gameplay frame from each of the eleven World 1 levels.

### Fix the capture harness first

`remaster/tools/capture_w1_review.py` describes 1000×1040 captures. All seven PNGs currently measure **854×888**.

For Round 2:

- Set the actual browser content viewport explicitly to 1000×1040.
- Use device scale factor 1.
- Verify the final PNG dimensions.
- Capture an additional true 500×520 frame for readability.
- Wait for the required World 1 textures and models individually, since `assets.ready` can become true after failed loads.
- Capture event-driven states rather than waiting arbitrary tick counts.
- Stop stepping when a reload or level transition occurs.
- Verify `deathcount`, `kill`, active entity types and screen bounds before saving each screenshot.
- Freeze cosmetic animation time during still-capture staging. `e2eManualStep` currently still allows renderer updates between manual ticks.

Use a real hardware-accelerated browser for final performance evaluation. The existing validation launcher explicitly selects SwiftShader.

---

# 3. Concrete implementation specification

All dimensions below are in **500×520 logical gameplay units**, unless marked as texture pixels or Blender units.

Colors are intended final displayed sRGB colors. Blender material inputs should use their corresponding linear values.

The following changes belong exclusively to World 1 presentation. Preserve the 30 Hz simulation, XML, hitboxes, input processing, camera motion, and Classic rendering.

## 3.1 Lighting, materials and color management

**Files**

- `src/three/GameplayThreeSurface.js`
- `src/three/DioramaAssets.js`
- `src/three/DepthBlurPipeline.js`
- `remaster/blender/bake_pbr_textures.py`

### Three.js lighting

Establish a dedicated World 1 lighting preset.

Keep the existing perspective camera and collision-plane projection.

| Parameter | Proposed starting value |
|---|---|
| Tone mapping | ACES Filmic for live 3D materials |
| Exposure | `1.05` |
| Key color | `#FFF1E0` |
| Key intensity | `2.20` |
| Key position | `(20, 85, 420)` |
| Key target | `(250, -260, 0)` |
| Hemisphere sky | `#FFF7FA` |
| Hemisphere ground | `#C7ABC8` |
| Hemisphere intensity | `1.10` |
| Cool fill | `#DCE9FF`, intensity `0.65` |
| Fill position | `(510, -180, 340)` |
| Rim | `#E0D8FF`, intensity `0.40` |
| Rim position | `(430, -40, -160)` |
| Shadow map | 2048² desktop |
| Shadow bias | `-0.00025` |
| Normal bias | `0.18` |

Aim for approximately **3.4:1 direct key-to-fill intensity**.

These are initialization values. The measured brightness gates below take precedence when calibrating the final result.

### Correct the bake pipeline

`render_albedo_and_normal()` currently renders the fully illuminated scene into files named `albedo`.

Change the World 1 process to export distinct maps.

| Map | Export requirements |
|---|---|
| Base color | Unlit diffuse color or emission override, no cast shadows, no baked specular |
| Normal | Tangent-space normal, Raw, neutral flat value approximately `(128,128,255)` |
| AO | Separate grayscale map |
| Roughness | Separate grayscale or packed channel |
| Beauty | Fully lit Cycles render for reference comparison only |

Use `SRGBColorSpace` for color maps and `NoColorSpace` for data maps.

The current normal override reads geometry normals directly. Validate the normal orientation against the actual runtime UV direction, especially the vertically reversed front-face mapping.

For prelit backdrop and grass beauty textures, ensure they receive only one display conversion. Avoid a second ACES transformation on already graded artwork.

### Acceptance

- [ ] Both W1-1 floating platform faces achieve median Y′ between **95 and 120**.
- [ ] Goober's green body achieves median Y′ between **135 and 155**.
- [ ] Speech paper stays between **220 and 235**.
- [ ] Slate crevices retain visible blue-purple information above Y′ 30.
- [ ] The brightest highlights belong to small beads and eye reflections.
- [ ] No frame-wide exposure or saturation adjustment is required to rescue an individual material.

---

## 3.2 Physical shadows and depth of field

The current renderer separates `farScene`, `midScene`, and `fgScene`. A shadow cast inside `fgScene` cannot automatically appear on a backdrop that was already rendered into another scene.

This is one of the most important technical limitations to address.

### Add three distinct shadow scales

| Shadow | Offset in screen coordinates | Blur radius | Peak opacity |
|---|---|---:|---:|
| Paper lamination | `(+0.6,+1.1)` | 0.7–1.2 | 28–38% |
| Platform onto backdrop | `(+5,+9)` | 5–9 | 30–40% |
| Deep branch onto rear paper | `(+7,+12)` | 8–14 | 30–45% |
| Goober contact | `(+0.5,+0.4)` | 1.0–1.8 | 30–45% |

Use a muted plum shadow color around `#392740`.

For platforms, render a combined silhouette mask into a low-resolution render target, apply separable blur, then composite the offset shadow over the relevant background layer before drawing gameplay geometry.

This is more controllable than trying to force a physical shadow map across independently composited scenes.

For Goober, use a small contact ellipse projected onto a visible supporting surface. Maximum size approximately 21×4 units. Fade with separation from the surface.

### Depth of field

The current far layer receives two blur passes at half resolution, while mid and near are combined into the same blur band. This destroys too much useful detail.

Keep subtle miniature depth of field.

| Layer | Target effective Gaussian blur, logical pixels |
|---|---:|
| Rear lavender wall and distant silhouettes | 1.5–2.2 |
| Intermediate trees | 0.7–1.0 |
| Foreground framing trees and felt | 0.3–0.55 |
| Dandelion wire and beads nearest gameplay | 0–0.35 |
| Platforms, Goober, hazards, fairy and text | 0 |

Calculate blur consistently from the logical-to-render-target scale. Avoid hardcoding the same texel step for every render resolution.

Use premultiplied-alpha-safe compositing for transparent blurred layers. Verify that dark fringes do not accumulate around tree silhouettes.

Avoid full-screen bloom. Limit glow to authored beads, magical Boost effects, and selected highlights.

### Acceptance

- [ ] At least three distinguishable background depth planes remain visible at 500×520.
- [ ] Every isolated floating platform casts a soft, visibly displaced shadow.
- [ ] Background paper fibers remain perceptible at 2×.
- [ ] No halo appears around gameplay geometry.
- [ ] Neither foreground nor HUD receives background blur.

---

## 3.3 Rebuild the Paper Forest

**Files**

- `remaster/blender/render_backdrops.py`
- `src/three/DioramaEnvironments.js`

### Art direction

Use Image 2 for composition and Image 1's left panel for construction, material finish and depth.

Replace the current rounded curves with closed, hand-authored asymmetric silhouettes.

The preferred Blender construction is a set of filled Bézier outlines converted into extruded cardstock meshes.

### Forest layer specification

| Plane | Visual content | Palette |
|---|---|---|
| 1 | Illuminated fibrous backing | `#DED3E2`, `#C9BBD3` |
| 2 | Distant broad branching silhouettes | `#BBAAC9`, `#A795BA` |
| 3 | Forked intermediate trees | `#A782A5`, `#967399` |
| 4 | Primary curling plum trunks | `#805675`, `#92658A` |
| 5 | Laminated inner bark strips and foliage | `#BB87A6`, `#704765` |
| 6 | Rose felt hills and miniature decorations | `#D29BAE`, `#ECB9C3` |

These can be grouped into three or four runtime parallax textures after correct shadow baking.

### Geometry requirements

With the existing Blender orthographic camera scale of 10:

| Feature | Blender dimension |
|---|---:|
| Paper thickness | 0.025–0.055 |
| Edge bevel | 0.004–0.010 |
| Separation between laminated sheets | 0.035–0.080 |
| Separation between main tree layers | 0.18–0.40 |
| Primary trunk width | 0.65–1.15 |
| Branch tip width | 0.04–0.10 |
| Felt thickness | 0.09–0.18 |

Design each primary tree individually:

- Three to five major forks.
- At least two tapered spiral terminal shapes.
- One or two inset bark laminations.
- Asymmetric necks and junctions.
- Continuous organic transitions at branch intersections.
- Scalloped dark-purple felt growths on selected branch tops.
- Small hanging mint beads in groups of three to seven.

Remove the repeating semicircular hooks.

The canopy should contain three overlapping scalloped silhouettes with small cutout leaf shapes and uneven lower edges. Eliminate the visible black triangular gaps.

### Blender lighting

Starting configuration:

- Warm area light at `(-4.0, 5.5, 8.0)`.
- Warm energy 260 W.
- Area dimensions 4.5×4.5.
- Lavender fill at `(4,-3,7)`.
- Fill energy 65 W.
- World strength 0.25–0.35.
- Cycles 128 samples for production.
- OptiX denoising.
- AgX with a neutral or medium-high-contrast look for beauty renders.

The existing 9×7 key light and 11×11 fill light are excessively broad for this miniature scene. Reduce their sizes to obtain readable paper-edge shadows.

Render with the neighboring layers participating in shadow casting. Use shadow-catching receiver passes or separate shadow masks so each parallax layer retains appropriate depth.

### Fix the scrolling seam

The current camera sits at approximately `z=1850`.

The available vertical margins are insufficient.

| Plane | Current height | Available margin per side | Maximum shift |
|---|---:|---:|---:|
| Far | 645 | 30.2 | 55 |
| Mid | 610 | 27.4 | 75 |
| Near | 575 | 18.8 | 90 |

This explains the horizontal discontinuity in Image 7.

Minimum plane height should follow:

```js
const frustumHeight = GAME_HEIGHT * (1 + Math.abs(z) / cameraZ);
const planeHeight = frustumHeight + 2 * (maxShift + 12);
```

Use these practical initial dimensions:

| Plane | Width | Height |
|---|---:|---:|
| Far | 620 | 724 |
| Mid | 585 | 736 |
| Near | 550 | 748 |

Author matching overscan artwork. Simply stretching the existing square textures will distort the forest.

Retain the existing camera and simulation scroll values.

### Acceptance

- [ ] Central forest brightness P90−P10 is **75–115**, compared with the current 17.
- [ ] At least five visibly distinct paper silhouettes can be identified in the W1-1 starting frame.
- [ ] No background seam at spawn, intermediate climb, Goal or W1-11 altitude.
- [ ] No two prominent branches share an obvious duplicated silhouette.
- [ ] The background can be recognized as a handcrafted paper forest with all gameplay objects temporarily hidden.
- [ ] The central climbing route remains visually quiet enough to locate Goober immediately.

---

## 3.4 Stone-paper platform architecture

**Files**

- `remaster/blender/bake_pbr_textures.py`
- `src/three/GameplayThreeSurface.js`
- `src/three/DioramaTextures.js`

This subsystem deserves a complete material redesign.

### Replace the current polygon pavement

Create three coordinated World 1 stone-paper texture variants.

1. **Horizontal folded strata** for floating and wide platforms.
2. **Vertical slate laminations** for tall walls.
3. **Irregular foundation strata** for large contiguous ground masses.

Each texture should be 1024² minimum, preferably 2048² for the master bake.

Use elongated asymmetric nested polygons with directional creases. Approximately 60–75% of the visible major edges should follow a shared diagonal or vertical grain direction.

Reduce open cavities to narrow channels occupying less than 8% of the surface.

| Material region | Intended displayed color |
|---|---|
| Primary slate | `#586F89` |
| Secondary slate | `#657F99` |
| Fold highlight | `#8199AF` |
| Recess | `#34485F` |
| Deepest crease | `#293B50` |
| Exposed paper edge | `#91A8BB` |

### Material configuration

```js
{
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0,
    normalScale: new THREE.Vector2(0.72, 0.72),
    emissive: 0x000000
}
```

Use actual color and light calibration in place of the current dark emissive compensation.

Suggested UV spans:

| Surface | Logical repeat span |
|---|---|
| Horizontal platform | 100×85 |
| Tall wall | 85×150 |
| Foundation | 145×125 |
| Fine paper fibers | 28–42 |

Keep texture scale independent of block dimensions.

### Fix UV origins

For centered local geometry, derive the world position from the actual block origin:

```js
const worldPX = worldX + w * 0.5 + px;
const worldPY = worldY + h * 0.5 - py;

uv.setXY(i, worldPX / tileW, -worldPY / tileH);
```

Apply consistent coordinate conventions to the other faces. Validate normal orientation after the change.

### Platform geometry

Retain the exact rectangular collision footprint at `z=0`.

Build the visual mesh as:

- Front paper face at `z=0`.
- Diorama body depth 18–24.
- Inset bevel width 0.8–1.4.
- Bevel depth 0.7–1.2.
- Dark secondary backing sheet 1.2–2.0 units behind the face.
- Exposed top ridge 1.2–1.8 units thick.
- Two or three overlapping front-face paper laminations on larger blocks.

Replace the current flat `EdgesGeometry` outline with actual beveled or layered edge surfaces.

### Handle intersecting walls properly

World 1 contains **123 wall records**, including overlapping rectangles. The thinnest wall dimension is 21 units.

Build a rendering-only exposed-edge calculation from the normalized static wall rectangles.

- Remove grass where another wall covers the upper surface.
- Suppress internal bevels and cast shadows at shared boundaries.
- Preserve the continuous texture phase across adjacent wall faces.
- Avoid coplanar overlapping front faces.
- Clamp decorative edge thickness on narrow walls.

The original wall objects and their collision tests remain independent and unchanged.

### Acceptance

- [ ] No visible vegetation passing through vertical stone walls.
- [ ] No arbitrary vertical texture seams across a continuous ground mass.
- [ ] No z-fighting on W1-10's overlapping starting geometry.
- [ ] Stone reads as laminated paper at true gameplay scale.
- [ ] The actual standable edge aligns with the F8 rectangle within 0.5 logical pixels.
- [ ] Tall walls retain consistent texture scale throughout scrolling.

---

## 3.5 Grass, dandelions and pink felt

### Grass and paper fringe

Split the current single strip into three independent visual components.

| Component | Dimensions |
|---|---|
| Folded hanging fringe | 8–16 units below platform top |
| Thin curved grass blades | 7–20 units above platform |
| Glowing bead stems | 13–29 units above platform |

Author at least six interchangeable vegetation clusters, each covering 35–65 logical units.

Use three overlapping depth bands with variable spacing and curvature.

Suggested colors:

- Fringe front `#A0BCD2`
- Fringe underside `#66829B`
- Blades `#78A2B5`
- Wire `#709797`
- Glass bead `#A6EEEE`
- Pinpoint highlight `#F0FFFF`

Vary the density by deterministic world position. Leave occasional 8–18-unit gaps without flowers.

For every 100 units of exposed platform surface, aim for:

- 18–30 grass blades.
- 3–7 small glass beads.
- Zero or one larger feature flower.

Use pre-rendered RGBA cluster atlases and instanced cards. Individual live meshes are appropriate for the occasional larger flower.

### Dandelions

Replace all large white background spheres.

Construct three reusable flower variants:

- Small bead bud, 3–5 unit diameter.
- Wire-loop flower, 8–12 unit diameter.
- Radial glass dandelion, 14–22 unit diameter, with 18–26 filament spokes.

Give the wire stems a slight S-curve. Add two looped leaves to selected stems. Keep glow separate from the visible bead so the object retains shape.

### Pink felt moss

Replace sinusoidal hills with overlapping irregular scalloped contours.

Use three layers of cut felt:

- Rear muted mauve `#A46985`
- Middle dusty rose `#CA8FA6`
- Front light pink `#E8B4BF`

Add short fiber breakup concentrated along the silhouette and subtle directional fuzz across the face.

This is one of the best places to use **Google Flow for curated macro material photography or painted felt texture studies**. The resulting texture should be cleaned, tiled, and applied to controlled Blender geometry.

### Acceptance

- [ ] The fringe is a substantial visible overhang like Image 2.
- [ ] No obvious identical flower-spacing pattern across the W1-1 ground.
- [ ] At least two distinct dandelion constructions appear in the starting composition.
- [ ] Individual wire stems remain visible at 500×520.
- [ ] Felt reads as a soft fibrous material, with scalloped depth and visible overlap.
- [ ] Decorative blades remain visually subordinate to the exact platform edge.

---

## 3.6 Goober — Matte Polymer Clay, Candidate 1

**Files**

- `remaster/blender/sculpt_hero_models.py`
- `src/three/DioramaGoober.js`
- `src/three/DioramaAssets.js`

I recommend replacing the sphere-based main body with a small custom Blender sculpt.

Retain the current bottom-center visual anchor at `(guy.x + 13, guy.y + 24)`.

### Body specification

| Property | Target |
|---|---|
| Resting width | 25–26 units |
| Resting height | 22.5–23.5 units |
| Depth | 20–22 units |
| Flattened contact width | 11–14 units |
| Body base color | `#83C74B` |
| Lit upper-left region | `#A3D875` |
| Shadow green | `#537F2F` |
| Metalness | 0 |
| Roughness | 0.60–0.68 |
| Fine bump amplitude | 0.04–0.10 logical units |

Make the lower third slightly fuller, introduce a gently flattened bottom, and give the top a minor handmade asymmetry.

The shape should imply soft clay under its own weight.

### Facial construction

| Feature | Specification |
|---|---|
| Eye outer diameter | 8.0–8.8 |
| Socket rim width | 0.45–0.65 |
| Sclera | Warm ivory `#F6F3DC` |
| Iris diameter | 3.6–4.3 |
| Iris color | `#349FD1` |
| Catchlight | 0.8–1.1 |
| Mouth width | 9.0–10.2 |
| Mouth height | 4.0–5.0 |
| Mouth interior | `#24441B` |
| Tongue | `#83B54E` |

Reduce the dark torus appearance. Recess the eye and mouth into the body where possible.

Keep the eye visually simple like Candidate 1. Avoid excessive glass realism, metallic rings, or strong black pupils.

### Mesh export

The existing JSON exporter supports only positions and normals. Extend its World 1 hero model support to include:

- UV coordinates.
- Named facial parts.
- Named deformation targets.
- Explicit local pivot metadata where needed.

Remain within the existing vanilla JavaScript and Three.js workflow.

### Acceptance

- [ ] Goober remains immediately recognizable in a 500×520 screenshot.
- [ ] The eye, smile and tongue remain distinct at normal gameplay scale.
- [ ] No black lower hemisphere.
- [ ] The resting body visibly contacts the platform.
- [ ] A 4× close-up resembles Candidate 1's matte pressed clay.
- [ ] F8 confirms unchanged player bounds during all poses.

---

## 3.7 Wall-Slide Super-Jump

**Files**

- `src/three/DioramaGoober.js`
- `src/three/DioramaTextures.js`
- `remaster/blender/sculpt_hero_models.py`

This should be the signature animation of the remaster.

Use the existing `wall_jump`, `super_jump_start`, `superJumpActive`, velocity, slide, and landing telemetry as read-only inputs.

### Replace whole-character scaling with shape deformation

Author five mesh shapes sharing the same topology.

| Pose | Visual specification |
|---|---|
| Coil | Width 72–78%, height 112–120%, flattened wall-facing surface, compressed cheek |
| Push-off | A stretched clay connection peeling away from the wall, with the rounded front leading |
| Launch | Length 140–150%, thickness 82–88%, asymmetric tapered rear |
| Soar | Length 145–160%, thickness 78–85%, two or three soft trailing clay tips |
| Landing | Width 128–138%, height 65–72%, broad flattened base |

These are cosmetic envelope dimensions. Maintain an unmistakable solid core around the player's real position throughout.

Drive the deformation along the flight direction. Preserve eye roundness with a separate facial transform.

### Timing

| Time from confirmed jump | Presentation |
|---|---|
| Pre-launch | Coil continuously while sliding |
| 0–50 ms | Peel and contact burst |
| 50–110 ms | Maximum launch stretch |
| 110–230 ms | Transition into aerodynamic teardrop |
| 230 ms onward | Controlled trailing deformation while the actual super-jump remains active |
| Actual landing | 65–90 ms squash |
| Following 100–140 ms | Recover to resting volume |

Never insert anticipation delays into gameplay.

### VFX requirements

Replace the current symmetric twelve-point star with:

- An irregular seven-to-nine-point torn metallic-paper burst.
- Outer diameter 30–43 units.
- An asymmetric hollow center.
- Four to eight triangular gold or lime shards.
- Two small white folded-paper friction puffs.

Anchor the burst to the last observed wall-contact seam. The existing telemetry calculates `wallX` after displacement, which can cause the effect to appear detached from the actual wall.

The streamer should use:

| Property | Target |
|---|---|
| Primary color | `#F2CF61` |
| Highlight | `#FFF0A5` |
| Accent | `#B9DB58` |
| Width near body | 9–14 units |
| Width at tail | 0–2 units |
| Maximum visible length | 90–125 units |
| Fade duration | 180–260 ms |

Remove the current dashed white centerline. Use irregular metallic fibers and tapered parallel paper slivers.

Record trail samples by distance traveled or simulation position changes. The current 22-render-frame history produces different visual lengths at different rendering frame rates.

Use a dedicated cosmetic seeded random generator. The existing `Math.random()` calls in VFX and Boost rendering should not consume randomness from a shared gameplay sequence.

### Acceptance

- [ ] Five individually identifiable silhouettes match Image 4's sequence.
- [ ] Eye remains circular and readable in flight.
- [ ] Burst center remains attached to the contacted wall.
- [ ] A normal jump cannot be confused with a Super-Jump.
- [ ] Equivalent flight positions produce equivalent trail lengths at 30, 60 and 120 FPS rendering.
- [ ] Both existing super-jump input-order parity tests pass unchanged.

---

## 3.8 Speech cards and flower fairy

**Files**

- `src/three/DioramaTextures.js`
- `GameplayThreeSurface.js`, `_createTextdisplayEntry()`

The speech card is already reasonably close. Refine it instead of redesigning it.

### Card specification

- Paper color `#F4F1EF`, calibrated to displayed Y′ 225–235.
- Gentle folded-corner highlights.
- Chamfered corners 4–6 units.
- Very subtle rough paper-edge variation.
- Shadow offset `(1.5,3.0)`, blur 3.5 units.
- Body text `#272329`.
- Font size 10–11 logical units.
- Regular or medium weight, avoiding the current overly heavy bold treatment.
- Render the canvas at 3× or 4× logical resolution.
- Preserve existing text, orientation and proximity fade.

Clip paper-grain drawing to the bubble silhouette. The current `paintPaperGrain()` adds fibers across the full canvas, creating stray marks outside the card.

Check all **46 World 1 text fields** for wrapping and clipping. Remove silent text truncation from the presentation path.

### Flower fairy

The current sphere and glow are incomplete.

Build:

- One luminous glass bead, diameter 10–14.
- One curved metallic wire stem, length 23–33.
- Two closed looping wire leaves.
- A small twisted joint where the leaves meet.
- A soft cyan glow, diameter 22–30.
- A restrained floating motion of 1.5–2.5 units.

Use the W1-11 guide as the construction reference.

### Acceptance

- [ ] No truncated or clipped World 1 text.
- [ ] W1-1 welcome message fits comfortably in two or three lines.
- [ ] Fairy reads as a handmade flower even with glow disabled.
- [ ] No stray fibers outside speech-card silhouettes.
- [ ] Existing proximity behavior remains identical.

---

## 3.9 Goal, Boost, BoostFruit and coral hazards

The supplied visual guides do not fully specify the Goal and Boost designs. The following are my art-direction recommendations within the established handmade-material language.

### Goal — a gathering of little Goobers

Replace the flat green slab with a recessed paper display box containing a joyful crowd.

- Outer lime cardstock frame, width 4–7.
- Inner shadowed moss-green lining.
- Three staggered depth rows.
- Tiny Goobers measuring 9–17 units.
- Size variation ±12%.
- Four to six distinct expressions and orientations.
- Some overlapping silhouettes.
- Small cream and gold paper decorations.
- Asynchronous bobbing of 0.5–2 units.

Use a single instanced or atlased crowd system. Do not create ninety individual submeshes for thirty identical faces.

Keep a continuous green perimeter delineating the existing Goal rectangle.

**Pass:** It reads immediately as a reunion, contains no obvious regular sphere grid, and remains distinguishable from Goober himself.

**Existing issue discovered:** `src/blocks/Goal.js:51` evaluates `Boolean(noEdge)` where `noEdge` is outside its constructor scope. I reproduced a `ReferenceError` on the sixteenth call to `Goal.animate()` using Node. The capture script only steps five nearby ticks after positioning the Goal. Track this separately as an existing runtime defect before accepting the Goal sequence. Preserve its constructor-established boundary semantics.

### Boost — a golden paper updraft

Replace the uniformly transparent yellow box with a hollow, luminous, folded-paper air column.

- Three to five ascending ribbon strands, varying by width.
- Repeating upward chevrons folded out of pale gold cardstock.
- Thin amber perimeter marking the exact affected rectangle.
- Two or three gentle streams of rising paper confetti.
- Vertical opacity gradient.
- Brightest activity near the center.

| Parameter | Target |
|---|---|
| Amber outline | `#EBA83C` |
| Ribbon | `#F8D769` |
| Highlight | `#FFF0AC` |
| Interior opacity | 0.12–0.23 |
| Perimeter opacity | 0.75–0.90 |
| Decorative rise speed | 35–65 units/sec |
| Chevron spacing | 24–36 units |

**Pass:** A still frame communicates upward movement. All four boundaries remain legible, including the narrowest and tallest Boost volumes.

### BoostFruit — an amber resin berry

The actual fruit remains unreviewed.

Produce a distinctive small resin collectible:

- Preserve the existing 24×28 visual source footprint.
- Sculpt a slightly asymmetric golden berry.
- Add two folded leaf shapes with a creased center.
- Include an inset highlight and darker orange underside.
- Use amber `#F8BD32`, highlight `#FFF09B`.
- Roughness 0.20–0.28.
- Metalness 0.
- Small soft halo at 30–40% opacity.

Read existing `ready`, `activated`, `simScale`, `initgrowth`, `swayAngle`, `trailPoints`, and `trailAlpha`.

Transform the existing yellow trail into graduated, luminous resin droplets. Maintain the established pickup and regrowth timings.

**Pass:** The fruit is unmistakably collectible, even beside a Boost, and accurately follows every existing visibility and scale state.

### FalldownBlock — sculpted coral-red resin

The current `coral_albedo.png` is extremely dark. Its median brightness is approximately 35. The older live boss capture's floor samples around 12, while the guide's coral floor is around 74.

The existing texture contains smooth intertwined tubes. It needs thorny, branching coral forms and brighter ruby-red resin.

Create a new 1024² or 2048² master sculpt with:

- Interlocking curved tendrils.
- Tapered side thorns.
- Broad ruby highlights.
- Small pointed growths.
- Dark red recesses retaining chromatic information.
- At least three distinct repeating relief variants.

| Property | Target |
|---|---|
| Main resin | `#C93638` |
| Highlight | `#F36B69` |
| Recess | `#761F29` |
| Roughness | 0.21–0.30 |
| Metalness | 0 |
| Normal strength | 0.7–0.95 |
| Repeat scale | 80–115 units |

Keep dangerous-looking thorns within the existing lethal rectangle, including the established asymmetric padding.

The current cone placement extends some thorn tips beyond that rectangle. Recess their bases so they finish at the visual boundary instead.

**Pass:** The material reads as glossy red thorn-covered resin at 500×520, and every dangerous-looking silhouette agrees with the existing lethal area.

---

## 3.10 FlowerBoss and spore bullets

**Files**

- `remaster/blender/sculpt_hero_models.py`
- `GameplayThreeSurface.js`, `_createFlowerBossEntry()` and `_createBulletEntry()`

The older live capture confirms that the current boss resembles two red shells surrounding a dark sphere, mounted on a plain cylinder.

Image 3 has significantly more sculptural personality.

### Head

Retain the authored aim and projectile-origin behavior.

Rebuild the head with:

- Two primary rounded jaw lobes.
- Two smaller rear petals on each side.
- A visible interior lip.
- Six to eight alternating teeth along each jaw.
- A sculpted calyx around the neck.
- Dark red recessed mouth interior.
- Broad, softly reflected highlights.

Use 16–24 profile sections per jaw and approximately 3,000–6,000 triangles for the full head.

| Part | Color | Roughness |
|---|---|---:|
| Outer petals | `#D94446` | 0.40 |
| Petal highlight | `#FA7771` | 0.36 |
| Calyx | `#A32733` | 0.46 |
| Interior | `#651C29` | 0.65 |
| Teeth | `#F0A19A` | 0.40 |

The target's teeth are visibly pinkish, integrated into the flower's resin construction.

### Correct the existing teeth

In `sculpt_hero_models.py`, cones for the teeth are rotated around Z. Their original long axis is also Z, so they primarily point toward the camera.

This explains why they look like little white dots in the older live capture.

Orient the teeth inward along the jaw plane. Export distinct `teeth_l` and `teeth_r` roles, and parent them to their corresponding animated jaws.

### Stem and floor

Replace the straight cylinder with a curved, tapered sculpt containing two or three rounded thorns and a swelling near the head.

The current boss floor uses a 518×318 visual box shifted across the edges of a 500×300 body. Align the visible danger boundary to the actual boss-body test.

Preserve these existing gameplay rectangles relative to the boss:

| Region | Existing logical rectangle |
|---|---|
| Floor | `(0,0,500,300)` |
| Stem | `(232,-40,32,40)` |
| Head | `(218,-80,60,60)` |

Fit the rendered silhouette to these regions without changing their values.

### Animation

The current renderer collapses all positive `headanimatetimer` values into one jaw angle. Use the existing animation phases to drive visibly distinct open, snap and recovery poses.

Drive the head orientation from `headwrapper.angle` and keep the existing projectile origin.

### Spore bullets

Use a polished ruby bead with:

- Strong red core.
- One small white specular highlight.
- Dark lower hemisphere retaining red saturation.
- A short, restrained directional thread or tail.
- No large bloom that obscures the next platform.

Be aware that `Bullet.overlapsInnerHitbox()` tests a centered 14×14 rectangle, while the current F8 overlay draws a radius-six circle. The visual validation overlay should accurately represent that existing rectangle.

The target also contains numerous decorative red specks. The original boss already maintains `particlesarray`. Present those as small, subdued background particles, clearly differentiated from the actual lethal projectiles.

Do not manufacture additional apparent lethal bullets to reproduce a painted composition.

### Acceptance

- [ ] Teeth read as inward-pointing triangular forms.
- [ ] The jaws track their teeth during the full shooting animation.
- [ ] The mouth remains readable without collapsing into black.
- [ ] The stem feels sculpted and organic.
- [ ] Coral has a median displayed brightness of approximately 65–90.
- [ ] Actual bullets are clearly identifiable among decorative particles.
- [ ] No hazard growth or distortion changes the perception of the established collision regions.

---

## 3.11 HUD — dedicated World 1 paper treatment

**File:** `src/GameEngine.js`, principally `_applyHudTheme()`.

Keep the Phaser HUD, its existing controls, exact clickable areas, current positions, input shortcuts and visibility rules.

Replace the visual assets in 3D mode.

| Component | Proposed treatment |
|---|---|
| Level label | Cream folded paper tab with plum lettering |
| Skip | Small chamfered ivory cardstock button |
| Pause | Cut-paper plum pause bars |
| Sound | Plum speaker silhouette with brass accent |
| Menu | Dark plum lettering and subtle folded edge |
| Timer/deaths | Dark plum text on a restrained translucent paper backing |
| Pause overlay | Muted plum translucent veil and cream lettering |

Palette:

- Paper `#F3E9D9`
- Secondary paper `#DED0BF`
- Ink `#332638`
- Brass accent `#BC925B`
- Shadow `#49364E`

Use a 1-unit edge treatment and a 1–2-unit soft shadow. Retain the compact original HUD footprint.

Make sure mute/unmute and pause/unpause texture swaps remain themed after clicking. The existing handlers directly reset the original texture keys.

### Acceptance

- [ ] No saturated yellow Classic button artwork remains visible in World 1 3D mode.
- [ ] All text remains legible over both light forest and dark stone.
- [ ] No additional gameplay area is occupied.
- [ ] F7 instantly restores the unmodified Classic button artwork and text treatment.
- [ ] Repeated mode switching preserves hover, pause, mute and button behavior.

---

# 4. Which production tool should own each asset?

My recommendation is a hybrid pipeline. The current project is using procedural Blender generation for several assets that require stronger individual artistic design.

| Asset | Primary production method | Reason |
|---|---|---|
| Main forest silhouettes | Hand-authored Blender curves and extruded meshes | Precise composition, controlled depth and true shadows |
| Forest paper fibers | Curated photographed or Flow-generated material scans | Rich tactile irregularity |
| Felt moss | Curated felt photography plus Blender geometry | Procedural noise alone rarely captures convincing fibers |
| Stone-paper strata | Hand-designed Blender relief and texture bakes | Reliable scale, layered bevels and seamless tiling |
| Platform boundaries | Procedural Three.js geometry | Must adapt to arbitrary XML rectangles |
| Grass clusters | Blender RGBA atlas | High silhouette quality with inexpensive runtime rendering |
| Special dandelions | Blender models or individual high-resolution RGBA cutouts | Distinctive wire and glass construction |
| Goober | Custom Blender sculpt with runtime deformation | Consistent identity through every pose |
| Super-Jump | Three.js mesh deformation and dynamic ribbon geometry | Must follow actual velocity and wall contact |
| Goal crowd | Blender-authored miniature variants with instancing | Variation without excessive draw calls |
| Boost | Procedural Three.js ribbons and alpha cards | Dynamic dimensions and directional movement |
| BoostFruit | Small Blender resin sculpt | Distinct collectible silhouette |
| Coral hazards | Blender sculpted relief plus procedural exposed edges | Organic material with precise danger boundaries |
| FlowerBoss | Art-directed Blender hero mesh | Jaw articulation, highlights and facial readability |
| Spore bullets | Three.js shared sphere geometry | Low cost and dynamic positioning |
| Speech bubbles | High-resolution CanvasTexture | Dynamic existing XML text |
| HUD | Dedicated illustrated transparent assets | Exact Phaser control alignment |

### Where I would use Google Flow immediately

Commission three material studies:

1. **Dusty lavender and plum fibrous cardstock**, photographed straight-on under diffuse lighting.
2. **Dusty rose hand-cut wool felt**, with visibly loose microfibers and scalloped edges.
3. **Layered slate-blue cardstock strata**, with elongated laminated rock contours and pale exposed paper edges.

Request high-resolution, evenly illuminated material samples without characters, text, platforms, scenery composition or directional cast shadows.

Use the strongest outputs as curated surfaces and construction references. Retain authored geometry, pivots, texture coordinates and material separation.

I would avoid using generated complete gameplay screenshots as backgrounds. The spacing, scrolling, layering and gameplay-dependent silhouettes require direct control.

---

# 5. Recommended engineering execution order

## Pass A — Establish the environment

This is the highest-return work.

- [ ] Correct the capture harness.
- [ ] Correct the base-color bake pipeline.
- [ ] Rebuild the forest silhouettes.
- [ ] Establish shadow masks and lighting.
- [ ] Fix backdrop overscan.
- [ ] Rebuild the pink felt and dandelions.
- [ ] Calibrate the depth blur.

**Milestone:** Approve an environment-only W1-1 image before proceeding.

## Pass B — Establish the gameplay foreground

- [ ] Replace slate relief textures.
- [ ] Correct UV origins.
- [ ] Implement exposed-edge rendering.
- [ ] Add bevels and cast shadows.
- [ ] Replace foliage strips with layered cluster sets.
- [ ] Validate W1-1 and W1-10.

**Milestone:** The scene should already look recognizably like Image 2 with Goober and the HUD hidden.

## Pass C — Hero and motion

- [ ] Sculpt Goober.
- [ ] Calibrate the clay material and facial proportions.
- [ ] Add contact shadows.
- [ ] Implement directional deformation poses.
- [ ] Replace the starburst and ribbon.
- [ ] Capture both wall-jump directions.

## Pass D — Interactive assets

- [ ] Rebuild Goal.
- [ ] Rebuild Boost.
- [ ] Sculpt BoostFruit.
- [ ] Replace coral resin.
- [ ] Rebuild FlowerBoss, jaw animation and spore presentation.

## Pass E — Presentation polish

- [ ] Finish the flower fairy and speech cards.
- [ ] Implement dedicated HUD artwork.
- [ ] Validate all eleven World 1 levels.
- [ ] Run parity, mode-switching, performance and memory checks.

**I would spend approximately 60% of the next art iteration on Passes A and B.** They account for most of the visible discrepancy in nearly every World 1 screenshot.

---

# 6. Technical guardrails

Several additional engineering details deserve attention during the revision.

### Asset loading

`DioramaAssets.js` currently loads every world's textures and models together. Texture and model failures resolve to `null`, yet the aggregate ready flag still becomes true.

For World 1:

- Explicitly verify the required asset manifest.
- Allow placeholder assets to upgrade individually.
- Rebuild an existing fallback FlowerBoss head when its model becomes available.
- Preserve a usable fallback when an optional asset fails.
- Prevent a partially loaded scene from being accepted as a production capture.

### Performance

My proposed desktop budgets at 1000×1040 are:

| Metric | Target |
|---|---:|
| Visible draw calls | ≤180 typical, ≤250 boss encounter |
| Visible triangles | ≤150,000 |
| GPU frame time | ≤12 ms on the specified RTX 4060 |
| Combined frame time | ≤16.7 ms at the 95th percentile after warm-up |
| World 1 resident textures | ≤96 MiB, excluding render targets |
| Additional JS runtime dependencies | Zero |

Measure actual hardware performance separately from software-rendered deterministic tests.

Use shared geometry, instancing and pooled VFX. The current wall and Goal builders create numerous independent geometries and materials, while several entity entries lack corresponding resource disposal.

Verify that repeated deaths and F7 transitions do not produce sustained increases in `renderer.info.memory`.

### Parity

- Preserve every existing wall, player, fruit, hazard and boss collision calculation.
- Keep presentation-only randomness independent from gameplay randomness.
- Retain the source-mapped game logic and existing XML.
- Preserve Classic rendering and its original visual assets.
- Validate F8 against the actual collision functions, including the currently missing BoostFruit overlay and the bullet rectangle discrepancy.

---

# 7. Round 2 review gate

I will sign off World 1 only when all of the following conditions are met.

## Gate A — Visual identity

- [ ] A W1-1 screenshot immediately reads as a photographed handmade miniature.
- [ ] Trees visibly consist of overlapping cut-paper silhouettes.
- [ ] Pink felt, stone paper, wire, glass, clay and coral resin each have a distinct material identity.
- [ ] Background shadows convincingly establish physical depth.
- [ ] No primitive placeholder remains visible in an ordinary gameplay frame.

## Gate B — Measured visual targets

| Measurement | Required range |
|---|---:|
| W1-1 floating stone face median Y′ | 95–120 |
| Tall stone wall median Y′ | 80–105 |
| Top fringe median Y′ | 155–190 |
| Open lavender backing median Y′ | 170–200 |
| Central forest P90−P10 | 75–115 |
| Pink felt median Y′ | 165–200 |
| Goober green body median Y′ | 135–155 |
| Speech paper median Y′ | 220–235 |
| Coral resin floor median Y′ | 65–90 |

These are representative scene-region measurements using the original uncompressed captures. Individual highlights and recesses should naturally extend beyond the ranges.

## Gate C — Gameplay readability

- [ ] Every standable edge is visually unambiguous at 500×520.
- [ ] Gameplay boundaries remain aligned with F8.
- [ ] Goober is immediately identifiable in every tested composition.
- [ ] Helpful, lethal, decorative and collectible objects cannot be confused.
- [ ] Effects never obscure an imminent landing or lethal obstacle.
- [ ] No horizontal scrolling seams, coplanar flickering or visibly detached decorations.

## Gate D — Character and motion

- [ ] Candidate 1 matte-clay appearance is achieved.
- [ ] Five Super-Jump poses are individually identifiable.
- [ ] Facial features remain legible through deformation.
- [ ] FlowerBoss opens and closes convincingly.
- [ ] Spore bullets remain distinct from background particles.
- [ ] No visible asset popping after initialization.

## Gate E — Engineering integrity

- [ ] **28/28 deterministic e2e tests pass in Classic.**
- [ ] **28/28 deterministic e2e tests pass in Diorama.**
- [ ] Identical gameplay state across equivalent replay inputs.
- [ ] F7 works during idle, jump, slide, Boost, boss pursuit and pause.
- [ ] Zero unexpected console errors.
- [ ] All eleven World 1 levels receive representative visual inspection.
- [ ] Hardware performance and repeated-reload memory checks pass.

---

## Final art-director recommendation

**Keep the renderer. Rebuild the environment and material assets.**

You already have enough technical infrastructure to achieve a compelling approximation of Direction B. More elaborate post-processing will deliver diminishing returns until the underlying silhouettes, physical materials and shadows are improved.

The most important next image is W1-1, without the HUD, showing the starting platform, the two floating slabs, the right staircase, and the forest behind them.

When that single composition has the lavender luminosity, deep overlapping paper shadows, fibrous slate, layered fringe, pink felt and delicate glass foliage of Image 2, the rest of World 1 will have a convincing visual foundation.

**That is the image I would approve before investing in further worlds.**