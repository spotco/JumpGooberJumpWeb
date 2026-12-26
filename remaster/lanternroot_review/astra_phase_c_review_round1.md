# Phase C — Independent Art Direction Review

## Verdict — One targeted polish pass before owner sign-off

**Current visual quality — 7.5/10.**  
**Hybrid B North Star — 9.5/10.**

Lanternroot is a substantial improvement over the previous reset. It finally has a recognizable world, an emotional destination, and a convincing sense of vertical travel.

But the comparison sheet exposes a significant artistic gap.

**Hybrid B feels like a lovingly constructed miniature forest photographed through a macro lens. The live version feels like a polished platformer assembled from several different art styles.**

That distinction is the entire remaining problem.

I reviewed the supplied captures, the additional full-resolution mid-climb and bridge captures, and sampled the actual MP4 throughout the ascent.

---

## 1. The eight Phase C criteria

| Criterion | Score | Art director's assessment |
|---|---:|---|
| Magical atmosphere & emotional impact | **7.5/10** | The lanterns, seed fairies and glowing blossom establish genuine enchantment. The opening still lacks the intimate, mysterious quality of Hybrid B. |
| Palette & composition | **7/10** | Petrol teal, amber and walnut work beautifully together. Excessive pale cyan and cream illumination weakens the opening's atmosphere and visual hierarchy. |
| Spatial depth & vertical parallax | **8.5/10** | One of the strongest improvements. The moving arches, distant trunks and emerging canopy establish a convincing ascent through a physical environment. |
| Optical depth of field & lighting | **6.5/10** | Depth separation works, but the softness frequently resembles smeared artwork. Light sources glow without sufficiently illuminating their surroundings. |
| Terrain design | **7/10** | Excellent variety in concept. Inconsistent execution makes some platforms look mass-produced and others genuinely handcrafted. |
| Handcrafted material authenticity | **6.5/10** | The biggest gap against the target. Moss, angular stone, photographic wood and smooth characters feel manufactured through different processes. |
| Character integration | **7/10** | Goober is immediately recognizable and the fairies are charming. Both Goober and the reunion crowd need stronger material and lighting integration. |
| Gameplay readability & hitbox honesty | **8/10** | Strong platform silhouettes and clear movement at 500×520. The fungi geometry and tutorial-card overlap need attention. |

### Terrain breakdown

| Terrain | Judgment |
|---|---|
| **Origami stone** | Too many small, sharply contrasting triangles. Reads as low-poly volcanic rock or crumpled metal. Hybrid B has larger, quieter, deliberately folded facets. |
| **Pleated bracket fungi** | Memorable silhouette, but currently resembles a golden cupcake wrapper or an inverted lampshade. The perfectly regular pleats and rectangular brown bottom particularly hurt it. |
| **Walnut timber bridges** | Best terrain family. The layered grain, bindings and hanging foliage establish believable construction. The repetitive moss strip still looks applied afterward. |
| **Tall wall-slide columns** | Functionally excellent. Visually monotonous. The continuous pale vertical edge seams expose the modular construction, especially around the spawn staircase. |

---

# 2. The six biggest remaining problems

Ranked by expected artistic impact.

## P0 — 1. Restore the cathedral's darkness and intimacy

**The opening has lost the defining composition of Hybrid B.**

Look at the comparison sheet. The target surrounds the player with a dark, enclosing mass of roots and foliage. A shaft of atmospheric teal light penetrates the center. The lanterns feel precious because the forest surrounding them is dark.

The live opening has a large, bright mint-colored void, exposed brown branches and floating mushrooms. The sense of shelter has disappeared.

### Fix

- Build a substantially denser, darker canopy across the upper opening.
- Thicken the enclosing side trunks with overlapping walnut and deep teal silhouettes.
- Replace the empty lower-center gradient with a receding mossy forest floor, winding roots and progressively smaller vegetation.
- Ground the three conspicuously floating background mushroom clusters.
- Introduce one broad, soft diagonal shaft of light through the hollow.
- Reserve the luminous ivory sky for Act III.

**The player should begin inside a secret place and gradually climb into daylight.** Currently, daylight is already visible at spawn.

This is the highest-value change in the entire review.

---

## P0 — 2. Make the terrain look physically handcrafted

The foreground stone is substantially weaker than the target. It occupies enough of the gameplay frame that this compromises the entire illusion.

At 500×520, the right-hand staircase becomes a busy carpet of black and blue triangles. The repeated moss caps look like identical strips of artificial turf.

### Fix

- Reduce the apparent stone facet density by roughly half.
- Establish broad primary folded planes with restrained secondary creases.
- Introduce subtle paper fibers, softened fold edges and irregular chamfered corners.
- Eliminate the bright continuous seams between adjoining stone blocks.
- Give moss an uneven upper silhouette, variable thickness and occasional overhanging tufts.
- Break up the identical moss treatment between stone, fungus and timber.
- Reshape the fungi with irregular pleat spacing, a shallower organic underside and a less mechanical bottom termination.

Keep the four terrain families. Their variety is valuable.

**Hybrid B's stone looks deliberately folded by hand. Lanternroot's stone looks procedurally triangulated.** That needs to change.

---

## P0 — 3. Fix the optical softness and give light physical consequences

The current depth of field is doing too much of the atmospheric work.

At full resolution, particularly around the mid-climb sap droplets, the upper bridge lanterns and distant branches, there are visible horizontal and vertical streaks. Hanging wires sometimes resemble several parallel ghost lines.

The background also spends too much time in a uniformly soft state. The result occasionally resembles a blurred illustration behind a sharp gameplay layer.

### Fix

- Recover texture and edge definition in the nearest walnut arches and hanging lanterns.
- Preserve stronger defocus for genuinely distant scenery and extreme foreground foliage.
- Remove the directional streaks around thin branches, cords and glowing droplets.
- Paint warm illumination onto nearby bark, moss, fungi and stone.
- Add convincing local contact shadows beneath mushrooms, lantern fixtures and Goober.
- Make lantern brightness fall away naturally into surrounding darkness.

The first technical place I would investigate is `_runLogicalBlur()` in `DepthBlurPipeline.js`. Its widely spaced separable sampling is a plausible contributor to the streaking. Confirm with an isolated blur comparison before changing it.

The artistic goal is **a miniature with selective focus, luminous materials and tangible surfaces**.

---

## P1 — 4. Give Goober and the reunion crowd more life

Goober's green silhouette works exceptionally well against the teal environment. Keep it.

His surface is another matter. At 1000×1040, he looks like a smooth plastic sphere with facial features attached. The target character has much richer dimensional shading and a more appealing, expressive presence.

The summit crowd compounds this problem. The repeated forward-facing eyeballs create a strangely clinical arrangement inside an otherwise beautiful flower.

### Fix

- Give Goober a slightly softer, tactile surface.
- Strengthen the eye's specular highlight and dimensional rim.
- Introduce warm lantern-facing highlights and cool environmental fill.
- Improve the small grounding shadow at his base.
- Vary the reunion characters' head angles, eye directions, scale and expressions.
- Nest some characters partially behind overlapping petals.
- Stagger their blinking, bobbing and reaction to Goober's approach.

The fairies are already charming. Preserve their simplicity.

**The summit should feel like a family waiting to welcome him home.** At present, it feels like a display of collectible green spheres.

---

## P1 — 5. Stop the tutorial cards from stealing the composition

The no-HUD comparison still contains the tutorial cards, and they dominate the scene more than the actual HUD.

At approximately five seconds into the playthrough, three large cream rectangles compete with the scenery simultaneously. During the final leap, Goober visibly passes behind the goal message, losing contrast at the most emotionally important moment.

### Fix

- Reduce the visual weight of secondary and previously encountered messages.
- Keep the current instruction dominant and fade older instructions earlier.
- Fade cards before Goober enters their visual bounds.
- Preserve a fully opaque, clearly rendered player during overlap.
- Clear the final message as Goober begins the reunion jump.
- Give the parchment edges and shadows the same handcrafted softness as the surrounding world.

Preserve the original tutorial wording, triggers and gameplay timing.

---

## P2 — 6. Make the summit an extraordinary payoff

The summit is the strongest individual composition in the slice. The teal-and-gold foliage, symmetrical lanterns, timber altar and glowing blossom work.

The remaining weaknesses are the perfectly geometric white halo, the blown-out light above the flower, and the crowded arrangement of Goobers.

### Fix

- Replace the uniform white circumference with a softer, irregular golden aura.
- Preserve visible petal detail through the brightest portions.
- Add delicate transmitted light through the overlapping petals.
- Introduce a small number of drifting pollen sparks.
- Make the surrounding foliage subtly frame and direct attention toward the reunion.

I would also review the actual completion moment. The supplied recording cuts to black at approximately 17.2 seconds, immediately as Goober reaches the blossom. I cannot establish whether that is a capture artifact or an in-game transition, so the emotional payoff remains unverified.

---

# 3. Gameplay-scale and collision judgment

**The game remains playable and readable at its actual intended size.**

Goober's saturated green, the moss landing surfaces and the dark vertical walls establish a clear visual language. The wall-slide sequence is particularly successful.

The F8 captures reveal two specific concerns.

- **Bracket fungi** — The rectangular collision bounds extend into visibly empty lower corners beneath the curved pleated body. Widen the visual shoulders or introduce supporting material to better justify the collision silhouette.
- **Goal blossom** — The central trigger corresponds reasonably well to the flower body. The outer decorative petals extend beyond it, which is acceptable for a luminous goal object.

The spawn ground, staircase, floating stone and summit bridge otherwise align convincingly with their displayed collision surfaces.

I would preserve the existing physics and correct discrepancies through visual geometry.

---

# 4. What Neon should preserve

Do not lose these successes during the polish pass.

- The genuine spatial movement throughout the ascent.
- The transition from root architecture to timber bridges to golden canopy.
- The distinction between the four terrain families.
- The amber seed fairies and hanging flower lanterns.
- Goober's unmistakable green silhouette.
- The opened lantern-blossom reunion concept.

The current direction is right. Another environment reboot would waste progress.

---

# Final recommendation

**HOLD owner sign-off for one focused visual polish pass.**

| Priority | Work | Expected impact |
|---|---|---|
| P0 | Restore dark cathedral framing and grounded forest depth | Transformational |
| P0 | Rework stone facets, moss and fungal construction | Transformational |
| P0 | Correct optical artifacts and local illumination | Very high |
| P1 | Integrate Goober and humanize the reunion crowd | High |
| P1 | Reduce tutorial-card interference | High |
| P2 | Refine the summit's luminous payoff | Finishing touch |

The decisive test for the next review should be the **500×520 opening frame without tutorial cards**, placed directly beside Hybrid B.

Does it feel like a tiny, warm, mysterious forest someone spent weeks constructing by hand? Does the eye want to wander through it? Does the little green creature feel like he belongs there?

Right now, the answer is **almost**.

The difference between very good and extraordinary is going to come from darkness, material restraint, beautifully controlled light and emotional character integration. The underlying world is already strong enough to support all four.