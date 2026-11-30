import metalMusic from '../assets/metal/audio/music.mp3';
import metalGrowl from '../assets/metal/audio/growl.mp3';
import metalRockfall from '../assets/metal/audio/rockfall.mp3';
import metalWaterdrops from '../assets/metal/audio/waterdrops.mp3';
import metalBats from '../assets/metal/audio/bat-swarm.mp3';
import metalLava from '../assets/shared/audio/flowing-lava.mp3?url';
import metalStatue from '../assets/metal/audio/statue.mp3';
import metalPipe from '../assets/metal/audio/pipe-move.mp3';
// overworld
import overworldMusic from '../assets/overworld/audio/music.mp3?url';
import overworldWind from '../assets/overworld/audio/wind.mp3?url';
import overworldGrass from '../assets/overworld/audio/grass.mp3?url';
import overworldSleep from '../assets/overworld/audio/sleep.mp3?url';
import overworldChimes from '../assets/overworld/audio/chimes.mp3?url';
import overworldFountain from '../assets/overworld/audio/fountain.mp3?url';
import overworldSoup from '../assets/overworld/audio/soup.mp3?url';
import overworldSoupStir from '../assets/overworld/audio/soup-stir.mp3?url';

// fire
import fireMusic from '../assets/fire/audio/music.mp3?url';
import fireLava from '../assets/shared/audio/flowing-lava.mp3?url';
import fireHeartbeat from '../assets/shared/audio/heartbeat.mp3?url';
import fireCampfire from '../assets/shared/audio/campfire.mp3?url';
import fireLightning from '../assets/fire/audio/lightning.mp3?url';
import fireRavens from '../assets/fire/audio/raven.mp3?url';
import ravenFlyby from '../assets/fire/audio/raven-flyby.mp3?url';
import ravenDrop from '../assets/fire/audio/poop-falling.mp3?url';
import wickScared from '../assets/fire/audio/scared.mp3?url';

// earth
import earthMusic from '../assets/earth/audio/music.mp3?url';
import earthDesert from '../assets/earth/audio/desert.mp3?url';
import camels from '../assets/earth/audio/camels.mp3?url';
import vultures from '../assets/earth/audio/vultures.mp3?url';
import potIgnition from '../assets/earth/audio/ignition.mp3?url';
import bobTouch from '../assets/earth/audio/bob-touch.mp3?url';
import bobDrop from '../assets/earth/audio/bob-drop.mp3?url';
import spinner from '../assets/earth/audio/spinner.mp3?url';
import tumbleweed from '../assets/earth/audio/tumbleweed.mp3?url';

// water
import waterMusic from '../assets/water/audio/music.mp3?url';
import waterWaves from '../assets/water/audio/waves.mp3?url';
import waterSeagulls from '../assets/water/audio/seagulls.mp3?url';
import seal from '../assets/water/audio/seal.mp3?url';
import sailBoat from '../assets/water/audio/boat.mp3?url';
import surfBoard from '../assets/water/audio/surf-board.mp3?url';
import faucetFill from '../assets/water/audio/water-fill.mp3?url';
import clamBubble from '../assets/water/audio/bubbles.mp3?url';
import tealWhistle from '../assets/water/audio/whistle.mp3?url';
import tealExposed from '../assets/water/audio/teal-exposed.mp3?url';
import tealHeartbeat from '../assets/shared/audio/heartbeat.mp3?url';

// wood
import woodMusic from '../assets/wood/audio/music.mp3?url';
import woodBirds from '../assets/wood/audio/birds.mp3?url';
import woodCrickets from '../assets/wood/audio/crickets.mp3?url';
import woodFireflies from '../assets/wood/audio/fireflies.mp3?url';
import woodFrogs from '../assets/wood/audio/frogs.mp3?url';
import woodWind from '../assets/wood/audio/wind.mp3?url';
import woodHitSucceed from '../assets/wood/audio/hit-succeed.mp3?url';
import woodHitFailed from '../assets/wood/audio/hit-failed.mp3?url';

// void
import voidMusic from '../assets/void/audio/music.mp3?url';
import voidPlanet from '../assets/void/audio/planet.mp3?url';
import playerUltimate from '../assets/void/audio/player-ultimate.mp3?url';
import minionsSwarm from '../assets/void/audio/minions-swarm.mp3?url';
import minionsSpread from '../assets/void/audio/minions-spread.mp3?url';
import minionsSpin from '../assets/void/audio/minions-spin.mp3?url';
import minionsHit from '../assets/void/audio/minions-hit.mp3?url';
import frogJump from '../assets/void/audio/frog-jump.mp3?url';
import frogStomp from '../assets/void/audio/frog-stomp.mp3?url';
import frogBurst from '../assets/void/audio/frog-burst.mp3?url';
import frogTongue from '../assets/void/audio/frog-tongue.mp3?url';
import frogTeleport from '../assets/void/audio/frog-teleport.mp3?url';
import frogUltimateCharge from '../assets/void/audio/frog-ultimate-charge.mp3?url';

// shared
import selection from '../assets/shared/audio/selection.mp3?url';
import jump from '../assets/shared/audio/jump.mp3?url';
import swordSwing from '../assets/shared/audio/sword-swing.mp3?url';
import playerHit from '../assets/shared/audio/player-hit.mp3?url';
import obtain from '../assets/shared/audio/obtain.mp3?url';
import campfire from '../assets/shared/audio/campfire.mp3?url';
import campfireLitUp from '../assets/shared/audio/campfire-litup.mp3?url';
import river from '../assets/shared/audio/river.mp3?url';

// File-backed cue volume uses 1 for the original level. Values above 1 boost it.
const overworldManifest = {
  'overworld.music': { category: 'music', volume: 1.14, file: overworldMusic },
  'overworld.ambience.wind': { category: 'ambience', volume: 2.2, file: overworldWind },
  'overworld.ambience.grass': { category: 'ambience', volume: 1.5, file: overworldGrass },
  'overworld.ambience.fountain': { category: 'effects', volume: 0.72, file: overworldFountain },
  'overworld.chimes': { category: 'effects', file: overworldChimes },
  'soup.boil': { category: 'effects', file: overworldSoup },
  'soup.stir': { category: 'effects', volume: 1.89, file: overworldSoupStir },
  'hammock.sleep': { category: 'effects', file: overworldSleep },
};

const fireManifest = {
  'fire.music': { category: 'music', volume: 0.6, file: fireMusic },
  'fire.ambience.lava': { category: 'ambience', volume: 0.95, file: fireLava },
  'fire.ambience.lightning': { category: 'ambience', volume: 0.9, file: fireLightning },
  'fire.ambience.ravens': { category: 'ambience', file: fireRavens },
  'fire.heartbeat': { category: 'effects', volume: 4.7, file: fireHeartbeat },
  'fire.campfire': { category: 'effects', volume: 0.6, file: fireCampfire },
  'fire.raven.flyby': { category: 'effects', file: ravenFlyby },
  'fire.raven.drop': { category: 'effects', file: ravenDrop },
  'wick.scared': { category: 'effects', volume: 0.9, file: wickScared },
};

const earthManifest = {
  'earth.music': { category: 'music', volume: 1.18, file: earthMusic },
  'earth.ambience.desert': { category: 'ambience', volume: 2, file: earthDesert },
  'earth.ambience.camels': { category: 'ambience', file: camels },
  'earth.ambience.vultures': { category: 'ambience', file: vultures },
  'spinner.spin': { category: 'effects', file: spinner },
  'tumbleweed.move': { category: 'effects', file: tumbleweed },
  'bob.touch': { category: 'effects', volume: 1.3, file: bobTouch },
  'bob.drop': { category: 'effects', volume: 0.85, file: bobDrop },
  'pot.ignite': { category: 'effects', volume: 1.3, file: potIgnition },
}

const waterManifest = {
  'water.music': { category: 'music', volume: 0.8, file: waterMusic },
  'water.ambience.waves': { category: 'ambience', volume: 0.63, file: waterWaves },
  'water.ambience.seagulls': { category: 'ambience', file: waterSeagulls },
  'water.ambience.seal': { category: 'ambience', file: seal },
  'water.ambience.sail-boat': { category: 'ambience', file: sailBoat },
  'water.ambience.surf-board': { category: 'ambience', file: surfBoard },
  'faucet.fill': { category: 'effects', file: faucetFill },
  'clam.bubble': { category: 'effects', file: clamBubble },
  'teal.whistle': { category: 'effects', volume: 2, file: tealWhistle },
  'teal.heartbeat': { category: 'effects', volume: 1.7, file: tealHeartbeat },
  'teal.exposed': { category: 'effects', volume: 1.3, file: tealExposed },
}

const woodManifest = {
  'wood.music': { category: 'music', volume: 0.75, file: woodMusic },
  'wood.ambience.birds': { category: 'ambience', volume: 0.45, file: woodBirds },
  'wood.ambience.crickets': { category: 'ambience', volume: 0.6, file: woodCrickets },
  'wood.ambience.fireflies': { category: 'ambience', volume: 0.5, file: woodFireflies },
  'wood.ambience.frogs': { category: 'ambience', volume: 0.65, file: woodFrogs },
  'wood.ambience.wind': { category: 'ambience', volume: 0.8, file: woodWind },
  'wood.game.hit.succeed': { category: 'effects', volume: 1, file: woodHitSucceed },
  'wood.game.hit.failed': { category: 'effects', volume: 0.75, file: woodHitFailed },
};

const metalManifest = {
  'metal.music': { category: 'music', volume: 0.9, file: metalMusic },
  'metal.ambience.growl': { category: 'ambience', file: metalGrowl },
  'metal.ambience.rockfall': { category: 'ambience', file: metalRockfall },
  'metal.ambience.waterdrops': { category: 'ambience', file: metalWaterdrops },
  'bat.swarm': { category: 'effects', volume: 3, file: metalBats },
  'gold.flow': { category: 'effects', volume: 6.76, file: metalLava },
  'statue.glow': { category: 'effects', volume: 4.4, file: metalStatue },
  'pipe.move': { category: 'effects', file: metalPipe },
};

const voidManifest = {
  'void.music': { category: 'music', volume: 0.6, file: voidMusic },
  'void.ambience.planet': { category: 'ambience', file: voidPlanet },
  'minions.spread': { category: 'effects', volume: 1.2, file: minionsSpread },
  'minions.swarm': { category: 'effects', volume: 0.8, file: minionsSwarm },
  'minions.spin': { category: 'effects', file: minionsSpin },
  'minions.hit': { category: 'effects', volume: 1, file: minionsHit },
  'frog.jump': { category: 'effects', volume: 2, file: frogJump },
  'frog.stomp': { category: 'effects', volume: 2.5, file: frogStomp },
  'frog.burst': { category: 'effects', volume: 4, file: frogBurst },
  'frog.tongue': { category: 'effects', volume: 1.4, file: frogTongue },
  'frog.teleport': { category: 'effects', volume: 3.46, file: frogTeleport },
  'frog.ult.charge': { category: 'effects', volume: 2.4, file: frogUltimateCharge },
  'void.finisher': { category: 'effects', volume: 1.15, file: playerUltimate },
};

const sharedManifest = {
  'shared.interaction': { category: 'effects', volume: 0.8, file: selection },
  'shared.jump': { category: 'effects', volume: 1, file: jump },
  'shared.sword.swing': { category: 'effects', volume: 1.2, file: swordSwing },
  'shared.player.hit': { category: 'effects', volume: 2, file: playerHit },
  'shared.obtain': { category: 'effects', file: obtain },
  'shared.campfire': { category: 'effects', volume: 1.26, file: campfire },
  'shared.campfire.lit-up': { category: 'effects', file: campfireLitUp },
  'shared.river': { category: 'ambience', file: river },
};

export const audioManifest = {
  ...overworldManifest,
  ...fireManifest,
  ...earthManifest,
  ...waterManifest,
  ...woodManifest,
  ...metalManifest,
  ...voidManifest,
  ...sharedManifest,
};
