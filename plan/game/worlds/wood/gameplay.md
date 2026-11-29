# Wood — Gameplay

## Overview

A short character encounter in which the player helps Mallow light a prepared fire pit using Wick's Candle.

The gameplay is intentionally minimal. The focus is on the interaction with Mallow and the atmosphere of the forest.

**Target duration:** 30–60 seconds.

## Objective

Help Mallow light the fire outside her home.

## Gameplay Flow

### 1. Meet Mallow

- The player arrives at the return ring on the forest trail and follows it to the clearing.
- Mallow is standing beside an unlit fire pit.
- The player talks to her and learns that she has prepared firewood but cannot light it.

### 2. Light the Fire

- The player approaches the fire pit.
- The player uses Wick's Candle to start a short spark-catching challenge.
- The player clicks or taps 32 glowing green sparks along a fixed path around the clearing. White dashed outlines preview up to three upcoming positions.
- A solid white ring closes around each spark automatically. Click or tap the spark when the ring nears its edge and the spark brightens. The rings speed up quickly, then hold their top speed after 60% of the sparks are caught. A successful hit sends out a bright burst of green particles, or a fading halo with reduced motion.
- The last spark lights the fire and triggers Mallow's reaction.

This is the only gameplay interaction in the world.

### 3. Receive Firewood

- Mallow thanks the player.
- The player receives Firewood.
- The world is completed.

## Mechanics and Rules

- The firewood is already arranged in the fire pit.
- The player does not need to gather or arrange anything.
- The player uses the existing Candle item to light the fire.
- An early hit or an expired ring restarts the current spark after a short pause. Progress carries through retries. Pressing Escape returns to the clearing and resets the path.
- The path takes about 17 seconds when each spark is caught as its ring meets the edge. Ring travel starts at 0.88 seconds and holds at 0.42 seconds from spark 21 onward. The starting and top speeds, ramp curve and plateau threshold are configurable in [Woods settings](../../../../src/worlds/wood/settings.js). Timing comes from the rings, with no music cues.

## Reward

**Firewood**

Used later in the overworld as fuel for the soup preparation.

## Overworld Integration

After returning to the overworld:

- Add Firewood to the player's collected rewards.
- The player can later place the Firewood beneath the soup pot and use the Candle to light it.

The fire pit inside the Wood dream is separate from the soup-cooking setup in the overworld.

## Constraints

- Keep the encounter short, ideally 30–60 seconds.
- No cooking minigame.
- No exploration or ingredient collection.
- No fire-building or wood-arranging puzzle.
- Use timing for spark catches only.
- No elaborate fire simulation.
- Use simple character reactions and a clear fire-lighting effect.

## Acceptance Criteria

- The player can meet and interact with Mallow.
- Mallow explains that she needs help lighting her fire.
- After Mallow asks for help, the player can use Wick's Candle on the prepared firewood to start the challenge.
- A missed spark retries at the same spot. The fire lights after all 32 sparks are caught.
- Mallow reacts positively.
- The player receives Firewood.
- The player can return to the overworld with the Firewood.
