import * as THREE from 'three';
import { createRandom, valueNoise } from '../../shared/helpers/random.js';
import { createPaintedTexture } from '../../shared/helpers/assets.js';
import { LAVA_GLSL, exposeWorldPosition } from './shaders.js';
import { FIRE } from './settings.js';

const {
    caldera: CALDERA, fallLip: FALL_LIP, falls: FALLS, feedLength: FEED_LENGTH, islets: ISLETS,
    map: MAP, palette: TERRAIN_COLORS, rivers: RIVERS, segments, wallHeight: WALL_HEIGHT,
} = FIRE.terrain;
const { causeway, places: PLACES, temple: TEMPLE } = FIRE;
const { level: LAVA_LEVEL, crackFadeHeight } = FIRE.lava;
const TEMPLE_TOP = TEMPLE.tiers.at(-1).top;

const { lerp, smoothstep } = THREE.MathUtils;

/** A flat-topped mound: 1 within 'inner', 0 beyond 'outer'. */
function plateau(x, z, centerX, centerZ, inner, outer) {
    return 1 - smoothstep(Math.hypot(x - centerX, z - centerZ), inner, outer);
}

/** Noise with sharp crests, for crags. */
function ridged(x, z) {
    const broad = 1 - Math.abs(2 * valueNoise(x, z) - 1);
    const fine = 1 - Math.abs(2 * valueNoise(x * 2.3 + 7, z * 2.3) - 1);
    return (broad * 0.68 + fine * 0.32) ** 2;
}

/** Distance from a point to the nearest lava river's centre line. */
export function riverDistance(x, z) {
    let nearest = Infinity;

    for (const river of RIVERS) {
        for (let i = 0; i < river.length - 1; i++) {
            const [ax, az] = river[i];
            const [bx, bz] = river[i + 1];
            const abx = bx - ax;
            const abz = bz - az;

            const along = THREE.MathUtils.clamp(
                ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz),
                0,
                1
            );

            nearest = Math.min(
                nearest,
                Math.hypot(
                    x - ax - abx * along,
                    z - az - abz * along
                )
            );
        }
    }

    return nearest;
}

/** How much a point lies behind the temple, where the ring becomes a wall: 0..1. */
export function wallness(x, z) {
    const dz = z - CALDERA.z;
    return smoothstep(
        -dz / Math.max(0.0001, Math.hypot(x - CALDERA.x, dz)),
        0.4,
        0.7
    );
}

export function calderaShoreRadius(northness) {
    return CALDERA.radius - CALDERA.northInset * smoothstep(northness, 0.3, 1);
}

/** How far a point lies inside one of the channels that feed the falls: 0 outside, 1 in the middle. */
function feederAt(x, z) {
    const dx = x - CALDERA.x;
    const dz = z - CALDERA.z;
    const fromCenter = Math.hypot(dx, dz);
    const shoreDistance = fromCenter - calderaShoreRadius(dz / Math.max(1e-6, fromCenter));

    if (shoreDistance < 0 || shoreDistance > FEED_LENGTH) return 0;

    const bearing = Math.atan2(dx, -dz);
    let inside = 0;

    for (const fall of FALLS) {
        const across = Math.abs(bearing - fall.bearing) * fromCenter;
        inside = Math.max(
            inside,
            1 - smoothstep(across, fall.width / 2, fall.width / 2 + 3)
        );
    }

    return inside * smoothstep(shoreDistance, FEED_LENGTH - 12, FEED_LENGTH);
}

/** Natural ground height, including the bed under the lava. */
export function groundAt(x, z) {
    const dx = x - CALDERA.x;
    const dz = z - CALDERA.z;
    const fromCenter = Math.hypot(dx, dz);
    let height;

    const shoreDistance = fromCenter - calderaShoreRadius(dz / Math.max(1e-6, fromCenter));

    if (shoreDistance < 0) {
        const mounds =
            (valueNoise(x * 0.05, z * 0.05) - 0.5) *
            2 *
            smoothstep(-shoreDistance, 6, 20);

        height = -7 * smoothstep(-shoreDistance, 0, 8) + mounds;
    } else {
        const wall = wallness(x, z);
        const shore = 8 * (1 - Math.exp(-shoreDistance / 6));

        // The road from the arrival terrace to the causeway stays smooth.
        const onRoad = Math.abs(x - causeway.x) < 9 && z > 0 ? 0 : 1;

        const rubble =
            (valueNoise(x * 0.11, z * 0.11) - 0.5) *
            1.6 *
            smoothstep(shoreDistance, 4, 18) *
            onRoad;

        const crags =
            smoothstep(shoreDistance, 40, 115) *
            (8 + 48 * ridged(x * 0.012, z * 0.012));

        height =
            shore +
            rubble +
            crags * (1 - 0.75 * wall) +
            wall * smoothstep(shoreDistance, 0, 9) * WALL_HEIGHT;

        // Notches in the wall's lip, each fed by a channel running back from the edge.
        if (wall > 0) {
            height = lerp(height, Math.min(height, FALL_LIP), feederAt(x, z));
        }
    }

    // The temple island, with a ragged edge.
    const islandEdge =
        fromCenter +
        (valueNoise(x * 0.08 + 9, z * 0.08) - 0.5) * 8;

    const island = 1 - smoothstep(
        islandEdge,
        TEMPLE.islandRadius,
        TEMPLE.islandRadius + 9
    );

    height = lerp(height, TEMPLE.ground, island);

    // Overflow leaves by the corners, clear of the four stairs.
    const outside = Math.max(Math.abs(dx), Math.abs(dz)) > TEMPLE.tiers[0].half;

    const inGroove = outside && Math.abs(Math.abs(dx) - Math.abs(dz)) * Math.SQRT1_2 < TEMPLE.overflow.width / 2 &&
        TEMPLE.overflow.directions.some(([dirX, dirZ]) => dx * dirX > 0 && dz * dirZ > 0);

    if (inGroove) {
        const groove = 1 - smoothstep(fromCenter, TEMPLE.islandRadius + 9, TEMPLE.islandRadius + 14);
        height = lerp(height, 0.8 * island, groove);
    }

    for (const [isletX, isletZ, radius, top] of ISLETS) {
        height = lerp(
            height,
            top,
            plateau(x, z, isletX, isletZ, radius * 0.55, radius)
        );
    }

    const [spawnX, spawnZ] = PLACES.spawn;
    height = lerp(height, 8, plateau(x, z, spawnX, spawnZ, 10, 22));

    const { x: crossingX, startZ, endZ, banks } = causeway;
    const acrossBank = Math.abs(x - crossingX);
    if (acrossBank < banks.halfWidth + banks.edgeFade) {
        const width = 1 - smoothstep(acrossBank, banks.halfWidth, banks.halfWidth + banks.edgeFade);
        // Positive distance is landward from each end of the deck.
        const fromShore = z - startZ;
        const fromIsland = endZ - z;
        const shoreWeight = smoothstep(fromShore, -banks.lip, 0) *
            (1 - smoothstep(fromShore, banks.reach - banks.edgeFade, banks.reach));
        const islandWeight = smoothstep(fromIsland, -banks.lip, 0) *
            (1 - smoothstep(fromIsland, banks.reach - banks.edgeFade, banks.reach));
        height = Math.max(height,
            lerp(height, banks.shoreHeight, width * shoreWeight),
            lerp(height, banks.islandHeight, width * islandWeight));
    }

    const toRiver = riverDistance(x, z);
    if (toRiver < 12) {
        height = lerp(
            height,
            Math.min(height, -5),
            1 - smoothstep(toRiver, 3.5, 12)
        );
    }

    // The ring sinks into the lava sea before the map ends.
    return lerp(height, -9, smoothstep(fromCenter, 250, 300));
}

const causewayStart = groundAt(causeway.x, causeway.startZ) - causeway.bankInset;
const causewayEnd = groundAt(causeway.x, causeway.endZ) - causeway.bankInset;

export function causewayDeckAt(z) {
    return lerp(causewayStart, causewayEnd, (causeway.startZ - z) / (causeway.startZ - causeway.endZ));
}

/** Stone bridges over the rivers. Each crosses its river at right angles. */
export const BRIDGES = [
    [RIVERS[0], 2],
    [RIVERS[1], 2],
].map(([river, segment]) => {
    const [ax, az] = river[segment];
    const [bx, bz] = river[segment + 1];
    const length = Math.hypot(bx - ax, bz - az);

    // The deck runs across the river, so its direction is the river's normal.
    const bridge = {
        x: (ax + bx) / 2,
        z: (az + bz) / 2,
        dirX: -(bz - az) / length,
        dirZ: (bx - ax) / length,
        length: 28,
        halfWidth: 2.6,
        rise: 1.3,
    };

    const end = (side) =>
        groundAt(
            bridge.x + (bridge.dirX * side * bridge.length) / 2,
            bridge.z + (bridge.dirZ * side * bridge.length) / 2
        );

    bridge.startHeight = end(-1) - causeway.bankInset;
    bridge.endHeight = end(1) - causeway.bankInset;
    return bridge;
});

export function bridgeDeckAt(bridge, along) {
    const progress = along / bridge.length + 0.5;
    return lerp(bridge.startHeight, bridge.endHeight, progress) + bridge.rise * Math.sin(Math.PI * progress);
}

/** Deck height of a bridge at a point, or -Infinity off the bridge. */
function bridgeHeightAt(x, z) {
    for (const bridge of BRIDGES) {
        const dx = x - bridge.x;
        const dz = z - bridge.z;
        const along = dx * bridge.dirX + dz * bridge.dirZ;
        const across = dx * -bridge.dirZ + dz * bridge.dirX;

        if (
            Math.abs(along) < bridge.length / 2 &&
            Math.abs(across) < bridge.halfWidth
        ) {
            return bridgeDeckAt(bridge, along);
        }
    }

    return -Infinity;
}

/** Height of the temple's tiers and stairs at a point, or -Infinity off the temple. */
function templeHeightAt(x, z) {
    const dx = Math.abs(x - TEMPLE.x);
    const dz = Math.abs(z - TEMPLE.z);
    const reach = Math.max(dx, dz);
    const across = Math.min(dx, dz);

    let height = -Infinity;

    for (const tier of TEMPLE.tiers) {
        if (reach <= tier.half) height = tier.top;
    }

    const stairTop = TEMPLE.tiers.at(-1).half;
    const stairBottom =
        stairTop +
        (TEMPLE_TOP - TEMPLE.ground) * TEMPLE.stairRun;

    if (
        across <= TEMPLE.stairHalfWidth &&
        reach > stairTop &&
        reach < stairBottom
    ) {
        height = Math.max(
            height,
            TEMPLE_TOP - (reach - stairTop) / TEMPLE.stairRun
        );
    }

    const { radiusOffset, thickness, heightOffset } = TEMPLE.wellRim;
    const fromRimCenter = Math.hypot(dx, dz) - (TEMPLE.wellRadius + radiusOffset);
    if (Math.abs(fromRimCenter) <= thickness) {
        const rimHeight = TEMPLE_TOP + heightOffset + Math.sqrt(thickness ** 2 - fromRimCenter ** 2);
        height = Math.max(height, rimHeight);
    }

    return height;
}

/** Height of whatever the traveler can stand on: ground, temple, causeway, or bridge. */
export function heightAt(x, z) {
    let height = Math.max(
        groundAt(x, z),
        templeHeightAt(x, z),
        bridgeHeightAt(x, z)
    );

    const onCauseway =
        Math.abs(x - causeway.x) < causeway.halfWidth &&
        z < causeway.startZ &&
        z > causeway.endZ;

    if (onCauseway) height = Math.max(height, causewayDeckAt(z));

    return height;
}

/** Whether a point at standing height is in lava: the sea, a river, a feeder channel, or the temple's well. */
export function isLava(x, z, y) {
    if (y < LAVA_LEVEL - 0.4) return true;

    if (
        y < FALL_LIP + 1 &&
        y > FALL_LIP - 1 &&
        feederAt(x, z) > 0.9
    ) {
        return true;
    }

    const inWell =
        Math.hypot(x - TEMPLE.x, z - TEMPLE.z) <
        TEMPLE.wellRadius - 0.6;

    return inWell && y < TEMPLE_TOP + 1.5;
}

function colorAt(x, z, height, steepness, out) {
    if (height < LAVA_LEVEL) return out.copy(TERRAIN_COLORS.bed);

    out.copy(TERRAIN_COLORS.basalt).lerp(
        TERRAIN_COLORS.ash,
        valueNoise(x * 0.07, z * 0.07) * 0.8
    );

    out.lerp(
        TERRAIN_COLORS.rust,
        smoothstep(valueNoise(x * 0.03 + 40, z * 0.03), 0.55, 0.8) * 0.7
    );

    out.lerp(TERRAIN_COLORS.ash, smoothstep(height, 30, 70) * 0.5);
    out.lerp(TERRAIN_COLORS.scorch, 1 - smoothstep(height, 0.3, 3.5));

    return out.lerp(
        TERRAIN_COLORS.obsidian,
        smoothstep(steepness, 0.5, 0.95)
    );
}

// Reuse the rendered terrain's vertex heights for the lava shoreline mask.
function createHeightMap(positions) {
    const size = segments + 1;
    const data = new Float32Array(size * size);
    for (let i = 0; i < positions.count; i++) data[i] = positions.getY(i);

    const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return texture;
}

export function createTerrain(scene, time, anisotropy) {
    const geometry = new THREE.PlaneGeometry(
        MAP.size,
        MAP.size,
        segments,
        segments
    );

    geometry.rotateX(-Math.PI / 2);
    geometry.translate(
        MAP.minX + MAP.size / 2,
        0,
        MAP.minZ + MAP.size / 2
    );

    const positions = geometry.attributes.position;

    for (let i = 0; i < positions.count; i++) {
        positions.setY(
            i,
            groundAt(positions.getX(i), positions.getZ(i))
        );
    }

    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    const normals = geometry.attributes.normal;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();

    for (let i = 0; i < positions.count; i++) {
        const steepness = (1 - normals.getY(i)) * 2.2;

        colorAt(
            positions.getX(i),
            positions.getZ(i),
            positions.getY(i),
            steepness,
            color
        );

        color.toArray(colors, i * 3);
    }

    geometry.setAttribute(
        'color',
        new THREE.BufferAttribute(colors, 3)
    );

    const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        map: createPaintedTexture({
            base: '#d9d0cd',
            fleck: '#6b5f5c',
            repeat: 150,
            anisotropy,
            random: createRandom(13),
        }),
    });

    // Rock close to the lava glows from below, and its cracks run red-hot.
    material.onBeforeCompile = (shader) => {
        exposeWorldPosition(shader, time);

        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>\n${LAVA_GLSL}`
            )
            .replace(
                '#include <emissivemap_fragment>',
                `#include <emissivemap_fragment>

                float aboveLava = vWorld.y - ${LAVA_LEVEL.toFixed(1)};
                float nearLava = 1.0 - smoothstep(0.0, ${crackFadeHeight.toFixed(2)}, aboveLava);

                vec2 crackWarp = vec2(
                    fbm(vWorld.xz * 0.06),
                    fbm(vWorld.xz * 0.06 + 4.1)
                );

                vec2 crackPlate = plates(vWorld.xz * 0.2 + crackWarp * 2.0);
                float crack = 1.0 - smoothstep(0.0, 0.06, crackPlate.x);

                float throb = 0.72 + 0.28 * sin(
                    uTime * 0.9 + crackPlate.y * 30.0
                );

                totalEmissiveRadiance += blackbody(
                    crack * nearLava * throb * 0.85
                );

                float underglow = 1.0 - smoothstep(-1.0, 6.0, aboveLava);

                totalEmissiveRadiance +=
                    vec3(1.0, 0.2, 0.03) *
                    underglow *
                    underglow *
                    0.55;`
            );
    };

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    scene.add(mesh);

    return { heightMap: createHeightMap(positions) };
}
