# World 1 — Round 3 Creative Director Re-Review

**Verdict: Hold visual sign-off. The owner's three critiques are absolutely warranted.**

Round 3 establishes a compelling fantasy forest, but the North Star establishes a believable miniature world. That distinction is still substantial.

## 1. Honest Re-Assessment Against the North Stars

| Visual pillar | Round 3 | Assessment |
|---|---:|---|
| Environmental art direction | 8/10 | Lanternroot's identity is established beautifully. |
| Composition and vertical progression | 8/10 | The transition from sheltered hollow to sunlit sanctuary works. |
| Goober character appeal | 5/10 | Charming movement, insufficient sculptural personality. |
| Terrain readability | 5/10 | Unreliable during mid-climb and canopy transitions. |
| Handcrafted material authenticity | 5/10 | Organic geometry improved considerably. Surface treatment remains visibly synthetic. |
| Cinematic lighting | 6/10 | Attractive lanterns, insufficient dimensional modeling of solid objects. |

**Overall North Star fidelity: approximately 65%.** These are my subjective art-direction scores.

Keep the architectural composition, hanging lanterns, irregular islands, mushroom gills, Goober's expressive motion and Reunion Blossom.

The next round should concentrate entirely on **character sculpture, visual hierarchy and material authenticity**. Additional environmental decoration would make the current problems worse.

---

## 2. Blueprint #1 — Pixar-Grade Goober + Reunion Family

### The fundamental problem

The owner's reference looks like a tiny living creature photographed on a miniature set. Round 3 looks like a lime-green game mascot with an illustrated face attached.

The reference communicates considerably more emotion with fewer facial elements.

| Feature | Owner's target | Round 3 |
|---|---|---|
| Body | Weighty, softly modeled chartreuse clay | Bright, evenly illuminated lime |
| Eye | Deeply seated, glassy, optically dimensional | Concentric graphic shapes |
| Smile | Hand-pressed cavity with sculpted corners | Flat dark shape and pink tongue |
| Cheeks | Natural curvature and reflected light | Peach-colored decals |
| Expression | Curious, innocent delight | Permanent exaggerated excitement |
| Grounding | Soft miniature contact shadow | Limited perceived weight |

### The lighting discrepancy is measurable

I sampled equivalent crown and belly regions directly from the supplied images.

| Reference | Crown | Lower belly | Brightness range¹ |
|---|---|---|---:|
| Owner's Goober | `#CED592` | `#1F3E08` | 156 |
| Hybrid B North Star | `#ADCA48` | `#204404` | 130 |
| Round 3 Goober | `#9BCA53` | `#5A9825` | 52 |

¹ Approximate 8-bit image luma difference from small sampled regions.

**Round 3 has roughly one-third of the owner's target tonal range.** Its underside is dramatically too bright. That alone explains much of the missing dimensionality.

### A. Sculpt Goober properly in Blender

**Yes, use Blender MCP. This is where it will make the biggest difference.**

The current `DioramaGoober.js` already supports six Blender-authored body poses. Preserve that investment. Replace the independently mounted graphic facial construction with an integrated sculpt.

| Element | Recommended construction |
|---|---|
| Body | Slightly asymmetric sphere, subtly flattened weight-bearing base, fuller lower cheeks |
| Eye | Diameter approximately 35–39% of body diameter, seated inside a genuine sculpted socket |
| Eyelid | Continuous soft clay lip emerging from the body |
| Smile | Recessed crescent approximately 32–36% of body width, with gently pinched corners |
| Mouth depth | Approximately 3–5% of body diameter, with rounded bevels and baked cavity occlusion |
| Tongue | Remove from default expression. Reserve for occasional excited expressions. |
| Blush | Remove entirely. |

The smile deserves particular attention. Give it a softly illuminated lower lip, a dark olive interior and naturally rounded corners. It should look as though someone pressed a small curved sculpting tool into the clay.

### B. Give the eye genuine optical depth

- Warm ivory, convex sclera with subtle socket occlusion.
- Saturated ocean-blue iris with a dark outer ring and lighter lower portion.
- Deep navy pupil.
- Curved glossy corneal surface carrying one dominant studio reflection and one restrained secondary glint.
- Let the pupil glance slightly upward toward the next landing.
- Animate blinks through sculpted eyelids.

The current implementation uses several `CircleGeometry` meshes with unlit materials. This explains the graphic, sticker-like appearance even though the body itself is three-dimensional.

### C. Light Goober like a miniature film character

Use a dedicated character lighting treatment.

- **Key:** Large, warm, soft upper-left source.
- **Fill:** Restrained cool environmental bounce.
- **Rim:** Narrow golden-green illumination around the upper silhouette.
- **Body:** Matte clay, roughness around 0.70–0.82, zero metalness, extremely fine grain.
- **Occlusion:** Bake the socket, smile and lower-body occlusion. Approximate soft subsurface scattering with restrained wrapped diffuse lighting.
- **Contact:** Dark central contact immediately beneath the belly, fading into a wider soft penumbra that responds to jump height.

Preserve the six existing movement poses, adding facial corrective morphs so the smile and socket follow deformation naturally.

### D. Reunion Family

The current summit buddies look like seven small emoji-like balls sitting on the flower.

Reuse a simplified version of the new hero sculpt for all seven. Vary their scale, gaze, head tilt, blink timing and smile depth. Nest their lower bodies slightly into the petals and introduce soft contact occlusion.

**The emotional target is seven little creatures delighted to see their friend coming home.**

---

## 3. Blueprint #2 — Unmistakable Playable Terrain Visibility Across ALL Scroll Heights

### Diagnosis

The owner's third image exposes two separate failures.

1. **Actual occlusion.** The blurred foreground canopy covers a meaningful portion of the right-hand stone landing.
2. **Perceptual competition.** Background leaves and branches occupy the same contrast, saturation and visual-detail range as playable platforms.

The progression captures confirm this persists throughout the climb.

| Location | Visual failure |
|---|---|
| Spawn | Dark, sharp background branches compete with the floating islands. |
| Mid-climb | Near-black foliage swallows slate silhouettes. |
| Timber bridge | Background walnut arches visually merge into playable timber. |
| Upper wall-slide | Dense canopy interferes with the wall's readable boundary. |
| Summit | Bright gold and emerald foliage competes with the Reunion Blossom. |

The North Star succeeds because its central opening is an atmospheric turquoise clearing. Platforms have room to breathe.

### A. Establish strict depth hierarchy

Starting calibration values for the next implementation, measured at the logical 500 × 520 gameplay resolution.

| Layer | Local contrast reduction | Saturation reduction | Blur |
|---|---:|---:|---:|
| Goober and playable terrain | 0% | 0% | 0 px |
| Near decorative foliage | 30–40% | 20–30% | 1.2–1.8 px |
| Middle forest | 45–55% | 30–40% | 2–3 px |
| Distant forest | 60–70% | 40–50% | 3–5 px |
| Extreme foreground | Peripheral only | 20–35% | 4–6 px |

The existing World 1 depth profile uses only **0.25 px near blur**. That allows the near canopy to remain almost as sharp as gameplay.

Also lift background blacks toward muted petrol teal underneath the dark slate platforms. Simply darkening everything would worsen their readability.

### B. Enforce a protected gameplay silhouette

**Zero foreground foliage overlap with playable surfaces.**

In `DepthBlurPipeline.js`, the extreme foreground is currently composited after the gameplay scene. Its placement comments promise peripheral coverage, but the renderer does not enforce that promise.

Implement a screen-space exclusion mask.

- Render actual terrain, player and goal silhouettes into a mask.
- Expand platform protection by 6–10 logical pixels.
- Protect another 16–24 pixels above landing surfaces.
- Protect Goober by approximately one body radius beyond his silhouette.
- Feather the outer exclusion boundary to prevent visible cutouts.
- Apply the mask after foreground blur, preventing blurred pixels from bleeding back into protected areas.

Keep peripheral leaves where they create beautiful framing. Author their positions around the entire scroll path, using the mask as the final safeguard.

### C. Give every platform a consistent separation treatment

- **Top edge:** Thin, softly illuminated moss fibers.
- **Sides:** Restrained directional rim catching the cardstock thickness.
- **Underside:** Deep ambient occlusion.
- **Behind the silhouette:** Soft dark cast shadow, approximately 3–5 px offset, 4–7 px softness, 25–40% opacity.

The existing pipeline already casts shadows using rectangular platform masks. Upgrade these to match the actual irregular geometry. The existing large offset can visually disconnect the shadow from its platform.

For timber bridges, maintain an uninterrupted readable landing contour across exposed wooden sections, even when moss coverage is patchy.

### D. Make readability a release criterion

Review the entire climb every 20–30 logical pixels of camera movement, including downward scrolling and different foliage sway phases.

At native size, grayscale and quarter-size:

- Can I identify every landing immediately?
- Can I distinguish playable timber from decorative branches?
- Can I follow both sides of every wall-slide surface?
- Is Goober always the first small moving object my eye finds?

Any failed frame requires correction.

---

## 4. Blueprint #3 — Recovering Authentic Handcrafted Paper, Cardstock & Fuzzy Wool-Felt Craft

### The honest answer

**Yes. Round 3 moss has become broccoli-like green foam.**

The owner's fourth capture has a relatively thin, stretched moss covering. Round 3 corrects its silhouette but introduces excessive lumpiness, mottled green contrast and hard geometric protrusions.

The North Star moss has an entirely different physical character. It resembles a continuous blanket of densely needle-felted wool, with soft irregular edges and thousands of tiny fibers catching the light.

Similarly, the slate currently resembles a faceted blue mineral with metallic-looking highlights. The North Star resembles carefully folded, heavy, fibrous paper.

### A. Moss — Build a blanket of wool

| Property | Round 4 direction |
|---|---|
| Overall shape | Continuous, softly compressed cushion |
| Macro variation | Broad, shallow, asymmetric undulations |
| Fine detail | Dense directional wool fibers |
| Color | Deep petrol emerald with soft sage highlights |
| Silhouette | Fine irregular nap and occasional longer strands |
| Lighting | Soft grazing sheen, golden backlit fibers |
| Contact | Dark, narrow occlusion seam against cardstock |

**Specific implementation changes**

- Reduce existing large scallop and clump amplitudes by approximately 50–65%.
- Eliminate sharp triangular droops and repeated pillow divisions.
- Reduce moss normal strength from `0.68` toward `0.15–0.25`.
- Reduce high-frequency green color variation substantially.
- Bake genuine needle-felt fiber textures in Blender.
- Add two or three lightweight, alpha-tested fiber shells or carefully distributed fiber cards along exposed edges.
- Introduce a restrained grazing-angle fuzz response.

The convincing fuzz belongs principally on the silhouette, where it survives gameplay-scale rendering. Thousands of individually simulated hairs are unnecessary.

### B. Slate — Folded cotton cardstock

The current material already specifies high roughness and zero metalness. Increasing roughness alone will accomplish very little.

The synthetic appearance comes primarily from large smooth facets, strong normal variation, conspicuous blue lighting and missing physical evidence of folded paper.

**Rebuild the material around actual construction details.**

- Preserve irregular polygonal island outlines.
- Construct broad, deliberately folded planes with occasional secondary folds.
- Add very narrow bevels to fold ridges.
- Expose pale blue-gray paper cores along selected cut edges, approximately 0.5–1 logical pixel thick.
- Add subtle recessed crease occlusion and slightly brighter compressed fibers along folds.
- Apply scanned or Blender-baked cotton-paper grain at consistent physical scale.
- Reduce the existing slate normal strength from `0.85` toward `0.15–0.30`.
- Shift the palette toward muted charcoal indigo, warm slate and dusty blue-gray.
- Remove most of the current albedo-driven emissive contribution.

Reserve bright edge highlights for surfaces genuinely facing the light. Outlining every polygon would produce a wireframe-like effect.

### C. Timber — Layered handmade bark paper

The timber already has a promising silhouette. Its material should become more tactile and less like conventional textured game wood.

- Layer several irregular walnut-colored kraft-paper strips.
- Introduce thin torn edges and slightly curled ends.
- Add narrow contact shadows between overlapping sheets.
- Use directional, low-contrast fibers following the grain.
- Replace perfectly uniform bindings with subtly irregular wrapped paper or natural twine.
- Let moss grow across selected seams and ends.

### D. Foliage and environmental paper layers

The summit leaves are among Round 3's strongest handcrafted elements. Preserve their shapes and reduce their visual competition.

- Give each leaf a restrained central fold and subtly lifted edges.
- Introduce visible paper pulp and occasional exposed cut edges.
- Maintain a small physical gap between overlapping leaves.
- Bake delicate inter-layer shadows.
- Reduce detail and contrast progressively with depth.
- Restore broader uninterrupted turquoise mist and soft diagonal shafts of light.

### E. Unify the miniature lighting

The entire environment needs one coherent studio-lighting model.

A large soft key through the upper-left canopy, cool atmospheric fill, restrained amber lantern pools and deep contact shadows should explain every surface.

Keep the lanterns luminous. Let clay, cardstock, bark and wool respond to the illumination according to their distinct material properties.

**The viewer should be able to imagine how each object would feel between their fingers.**

---

## 5. Top Ranked Action List — Round 4

| Rank | Action | Approval criterion |
|---:|---|---|
| **1** | **Sculpt the definitive Goober in Blender.** Integrate socket, smile, corrective morphs and baked occlusion. | Owner's reference and new Goober feel like the same character under comparable lighting. |
| **2** | **Enforce gameplay visibility throughout scrolling.** Introduce protected silhouettes and compress decorative contrast. | Zero obscured landings or ambiguous wall boundaries across the climb. |
| **3** | **Replace broccoli moss with needle-felted wool.** | Soft, continuous, visibly fibrous moss at native resolution. |
| **4** | **Rebuild slate and timber as physically constructed cardstock.** | Fold creases, paper thickness and material grain remain perceptible without zooming. |
| **5** | **Unify cinematic lighting and upgrade Reunion Family.** | Goober, buddies and terrain occupy the same convincing miniature set. |

### Recommended approval workflow

Before propagating Round 4 across World 1, produce three controlled proof renders:

1. **Hero portrait:** Goober standing on felt moss, matching the owner's uploaded reference in angle, scale and lighting.
2. **Opening composition:** Exact North Star framing, HUD disabled, with the revised terrain materials.
3. **Worst-case climb:** The owner's problematic upper-scroll composition, with foreground foliage and gameplay visibility corrections.

Approve these individually before expanding the changes.

---

**Final creative direction:** Preserve Lanternroot's world design. Make Goober feel alive, make every landing unmistakable, and make the player believe the entire forest could have been built by hand on a miniature animation studio workbench.

*Review scope: All ten supplied images, additional Round 3 mid-climb and upper-climb captures, and the relevant Three.js rendering source. No implementation changes or live browser verification were performed. Numerical material settings are recommended starting points for visual calibration.*