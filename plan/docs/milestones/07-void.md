# 07 · Play Sunday and Monday on one arena

Three separate cues matter here: completing the wave, manually triggering the finisher and collecting both essences. Each must remain observable.

Read the [root instructions](../../../AGENTS.md) once. Each card lists its additional reading. Module paths are repository-relative and describe the intended implementation.

## V1 · Stage the arena and three-hit cube wave

**Prerequisites** WM5, S3
**Required reading** [architecture/player.md](../architecture/player.md), [Visual design](../visual-design.md), [void/scenary.md](../../../plan/game/worlds/void/scenary.md), [void/minions.md](../../../plan/game/worlds/void/minions.md), [void/gameplay.md](../../../plan/game/worlds/void/gameplay.md), [void/dialogs.md](../../../plan/game/worlds/void/dialogs.md)
**Files in scope** `src/worlds/void/index.js`, `src/worlds/void/minions.js`, `src/worlds/void/lines.js`
**Interfaces** strikeWindow, knockback, enter, say

**Requirements** Start with eight cubes in one wave. Form around the player and alternate synchronized converges, staggered pincers, and a clockwise sweep. Telegraph each charge with a bright, fast spin. Record last swingId. The third valid swing defeats that cube. Charge contact causes strong knockback with a short shared cooldown. The player is invincible.

**Acceptance** A single swing overlapping many frames counts once per target.
**Verify** Isolate one cube, count three deliberate swings; stand still through two charges. Check no death or edge fall.
**Out of scope** Multi-wave combat, health or lives.
**Model** General · high

## V2 · Hand off Sun to the Wizard’s attack cycle

**Prerequisites** V1
**Required reading** [architecture/progression.md](../architecture/progression.md), [architecture/player.md](../architecture/player.md), [void/grand_wizard.md](../../../plan/game/worlds/void/grand_wizard.md), [void/story.md](../../../plan/game/worlds/void/story.md), [void/gameplay.md](../../../plan/game/worlds/void/gameplay.md), [overworld/dialogs.md](../../../plan/game/worlds/overworld/dialogs.md)
**Files in scope** `src/worlds/void/boss.js`, `src/worlds/void/ultimate.js`, `src/worlds/void/index.js`, `src/shared/actors/wizard.js`
**Interfaces** strikeWindow, player.knockback

**Requirements** After the wave and the Wizard’s reaction, step the larger Wizard forward. Cycle a quick belly bounce, single burst and straight tongue, with brief recoveries and periodic blinks. Occasionally blink to the centre for Lunar Croak. Show a brief Wizard-only cut-in, then restore control before two jumpable shockwaves. Gate contact once per attack or ultimate pulse. Use 300 boss HP and 10 damage per swing. Leave 10 HP on the last hit, pause ordinary damage, enable the nearby E interaction.

**Acceptance** Both encounters use the same arena. All regular telegraphs are visible. The ultimate returns control before impact. The boss stays at the finisher threshold until manual activation.
**Verify** Try E before the threshold and keep swinging at the threshold. Check that the finisher prompt appears only near the Wizard. Stand in each attack once.
**Out of scope** Additional boss phases, respawn or early finisher.
**Model** Strong · high, attack windows and one-way phase changes interact.

## V3 · Finish, collect both essences and capture

**Prerequisites** V2, H3
**Required reading** [architecture/progression.md](../architecture/progression.md), [architecture/world-lifecycle.md](../architecture/world-lifecycle.md), [Visual design](../visual-design.md), [void/scenary.md](../../../plan/game/worlds/void/scenary.md), [void/story.md](../../../plan/game/worlds/void/story.md), [void/dialogs.md](../../../plan/game/worlds/void/dialogs.md)
**Files in scope** `src/worlds/void/finish.js`, `src/worlds/overworld/story.js`
**Interfaces** defeatWizard, takeEssences, bringWizardHome, returnHome

**Requirements** On the E interaction, lock combat, play gold sword arc and collapse. Show gold Sun Essence and silver-lavender Moon Essence together. Keep the actual Moon in the belly. Press E to collect both, then E beside body for short grab, covered return and same model at hearth. Handle retry from each committed phase.

**Acceptance** Early capture fails. Both essences reach hub once and the Wizard remains unconscious until feeding.
**Verify** Collect both essences then move away, come back, hold E on capture and confirm the hub prompts you to add Sun Essence first.
**Out of scope** Long dragging mechanic or Sun-to-hub transition.
**Model** General · medium

## Human milestone acceptance

**How to test**

1. Choose Void arrival in `?qa` or open `?qa&scene=void-arrival`. Advance through the intro and check that eight cubes appear at the summon. Watch for the surround, pincers and sweep. Take a charge near the rim and check that knockback keeps you on the arena. Count three separate successful swings against one cube. Defeat the rest and watch the Wizard step forward.
2. Watch for the bounce, burst, tongue and blink. Wait for Lunar Croak, then try jumping each ring after the camera returns. Attack until the Wizard reaches 10 HP, then keep swinging. Walk out of interaction range and check that the prompt disappears. Move back toward the Wizard and check that E · Finish the Wizard appears.
3. Press E near the Wizard, then look for both essences and the Moon still glowing inside the Wizard. Try grabbing him before taking the essences, then collect both and press E beside him. Inspect both essences and the unconscious Wizard at home.

**Milestone passes when** both encounters share one arena, only the manual finisher defeats the Wizard, and both distinct essences come home with him.
