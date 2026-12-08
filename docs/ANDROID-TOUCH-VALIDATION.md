# Touch test build validation — 2026-12-07

Artifact: `PokeRogue-Touch-Test.apk`, application `xyz.scooom.pkrtouch`, version `1.12.2.2-touch.1`.

## Passed

- The complete Android source and post-build patch pipelines apply on the pinned Phaser 3 game. Direct-touch source patch applies twice to pristine source with byte-identical results on the second pass.
- Six Node regression tests: viewport fit at 320×640, 884×1104, 1104×884, 1920×1080 and 2208×1840, plus pristine patch application/idempotence.
- Game TypeScript check and production app build.
- Playwright Chromium with touch enabled: first-run dialogue and gender choice; New Game and Classic; starter tutorial; tap Bulbasaur; Add to Party; Start; battle; tap Fight; tap second move. The test asserts `turnCommands[0].cursor === 1`, and the running game reports “Bulbasaur used Growl!”
- In the running game, viewport changes across the five dimensions above: canvas remains 16:9, within screen bounds, above the toolbar, without horizontal scrolling. The probe waits for resize to settle rather than assuming a single rendering frame.
- Switching to classic controls persists after reload; switching back restores direct mode.
- Final Gradle `:app:assembleDebug` succeeded. Android `apksigner verify` passed. `aapt dump badging` confirmed the isolated app ID, label, launch Activity, minimum Android API 24 and target API 36.
- `git diff --check` passed. Download ZIP includes both wrapper changes and exact patched game source, with revision metadata; excludes signing keys and local save/browser state.

## Remaining device checks

No physical Pixel Fold or Android emulator was connected. Android's physical fold/unfold, system-bar insets, software keyboard, app background/resume, native save picker and cloud-account integration have not been exercised on device. The browser test covers the main new-game-to-battle path, not every secondary menu, item effect, double battle, or save migration. Existing UI handlers keep their own selection and validation rules; More offers secondary actions and classic controls while device feedback is gathered.

The game remains 16:9 with letterboxing. The changes do not rearrange every in-game scene into a square layout. Test saves are separate from the installed stable app.

## Delivery self-check

| Criterion | Score | Evidence / improvement |
| --- | --- | --- |
| Accuracy | 4/5 | Compiled, signed artifact and real browser action assertions; native runtime still needs device evidence. |
| Completeness | 3/5 | Main touch flow and resize/persistence covered; secondary menus and physical folding need broader acceptance. |
| Clarity | 4/5 | Project map, explicit source pin, rebuild recipe and remaining checks documented; build setup spans several tools. |
| Actionability | 4/5 | Installable separate APK and source ZIP supplied; user must perform physical-device acceptance. |
| Conciseness | 4/5 | Delivery response stays short; detailed evidence is kept here and in the build notes. |

Overall: 3.8/5 as a device-test handoff. Highest-priority improvements are physical fold/unfold testing, then secondary menu coverage. This assessment should match the user's expectation of an APK to try, rather than a claim of complete device certification.
