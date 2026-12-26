# Adapted Google Flow Workflow (`JumpGooberJumpWeb` Visual Remaster)

This folder documents how the existing Google Flow automation workflow from
`E:\dev\roblox_ads_analysis\GoogleFlow\` was adapted for `JumpGooberJumpWeb`.

---

## 1. Grounding Asset Capture (`capture_baseline.py`)

Before generating concepts in Google Flow, run [capture_baseline.py](file:///e:/dev/JumpGooberJumpWeb/remaster/tools/capture_baseline.py)
to capture real, deterministic 500×520 gameplay screenshots directly from the live HTML5 build:

```bash
python remaster/tools/capture_baseline.py
```

The script spins up a temporary local HTTP server on an ephemeral port, launches headless Chrome,
uses the game's existing test/debug hooks to capture representative screens across Menu, Worlds 1–3
(platforms, boosts, boost fruits, tracks, sawblades, rockets, lasers, all 3 bosses), and the Level Editor,
then shuts down both Chrome and the HTTP server cleanly.

Outputs:
- `remaster/baseline/screenshots/*.png` (14 grounded reference screenshots)
- `remaster/baseline/goober_grounding_ref.png` (composite character sheet of original Goober sprites & victory art)

---

## 2. Prompt Versioning

All Checkpoint 1 generation prompts, grounding reference filenames, aspect ratios, and Flow project
URLs are version-controlled in:
- [checkpoint1_prompts.json](file:///e:/dev/JumpGooberJumpWeb/remaster/prompts/checkpoint1_prompts.json)

Every generated output is labeled **ILLUSTRATIVE CONCEPT** — used to align on creative direction
before authoring production-ready 2D game sprites, 9-slice tiles, and parallax layers.

---

## 3. Google Flow Execution Notes (Adapted from `E:\dev\roblox_ads_analysis\GoogleFlow`)

### Why we adapted the browser bridge
- The original `E:\dev\roblox_ads_analysis\GoogleFlow\flow_client.py` invokes the standalone
  `brave-devtools` CLI, which in this environment connects to a separate unauthenticated Brave
  instance (`about:blank`) and uses older CLI argument syntax (`pageId` now positional in v1.9.0).
- Instead, we drive the user's already-authenticated Brave session directly via the
  **`brave-devtools` MCP server** against the dedicated Flow project:
  `https://flow.google.com/project/261e231b-f150-490d-979f-2407ac840b60`

### Step-by-step repeatable wave recipe
1. **Upload grounding references** once into the Flow project via the `+ Add ingredients` upload button
   (`goober_grounding_ref.png` + selected level screenshots).
2. **Focus the Flow prompt box** and trigger direct generation with slash commands:
   - `/image` for concept sheets, world triptychs, and grounded gameplay mockups (Nano Banana 3 / 2K,
     `x1`, 16:9 for sheets/triptychs, 1:1 for 500×520 gameplay mockups).
   - `/animate` or `/video` for short illustrative motion explorations anchored to a generated mockup frame.
3. **Attach the exact grounding reference** via `@` or `+ Add ingredients` before submitting each prompt.
4. **Download full-resolution outputs**:
   - Inspect tile URLs (`https://flow.google.com/asb/...=s512-rw` or `=s1600-rw`) and upgrade the
     suffix to `=s0` for original full resolution (2720×1530 for 16:9, 2048×2048 for 1:1).
   - Fetch in-page with `{ credentials: 'include' }` (required for authenticated Flow asset URLs),
     save to `remaster/directions/<dir_id>/`, and visually inspect every asset before adding it to
     [remaster/gallery/index.html](file:///e:/dev/JumpGooberJumpWeb/remaster/gallery/index.html).
