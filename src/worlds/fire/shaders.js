import { NOISE_GLSL } from '../../shared/helpers/shader.js';
export { exposeWorldPosition } from '../../shared/helpers/shader.js';

// Molten rock, shared by every lava surface
export const LAVA_GLSL = /* glsl */ `
${NOISE_GLSL}

vec2 hash22(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
}

// Crust plates. x: distance to the nearest seam between plates, y: a random value per plate.
vec2 plates(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    float nearest = 8.0;
    float second = 8.0;
    float id = 0.0;

    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 neighbor = vec2(float(i), float(j));
            vec2 jitter = hash22(cell + neighbor);
            vec2 offset = neighbor + jitter - f;
            float distanceSq = dot(offset, offset);

            if (distanceSq < nearest) {
                second = nearest;
                nearest = distanceSq;
                id = jitter.x;
            } else if (distanceSq < second) {
                second = distanceSq;
            }
        }
    }

    return vec2(sqrt(second) - sqrt(nearest), id);
}

// Heat to light: 0 is cold crust, 1 is bright yellow-orange and well past the bloom threshold.
vec3 blackbody(float heat) {
    heat = clamp(heat, 0.0, 1.15);
    return vec3(2.5 * pow(heat, 1.3), 1.05 * pow(heat, 2.6), 0.32 * pow(heat, 5.0));
}

// How hot the surface is at a point. 'melt' above zero opens more molten pools.
float lavaHeat(vec2 uv, float time, float melt) {
    vec2 warp = vec2(
        fbm(uv * 0.55 + vec2(0.0, time * 0.02)),
        fbm(uv * 0.55 + vec2(5.2, 1.3 - time * 0.02))
    );

    vec2 q = uv + (warp - 0.5) * 1.6;
    vec2 plate = plates(q);

    float seam = 1.0 - smoothstep(0.0, 0.1 + melt * 0.12, plate.x);
    float pool = smoothstep(0.56 - melt * 0.3, 0.8 - melt * 0.3, fbm(q * 0.4 + 3.7));
    float heat = max(seam * 0.85, pool * (0.75 + 0.35 * warp.x));

    return clamp(heat + plate.y * 0.16 + pool * seam * 0.3, 0.0, 1.15);
}
`;
