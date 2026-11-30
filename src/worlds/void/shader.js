import { Vector2, Vector4 } from 'three';

export const FinalShader = {
    uniforms: {
        tDiffuse: { value: null },
        uAb: { value: 0.0012 },
        uAspect: { value: 1 },
        uSun: { value: new Vector2(0.5, 0.5) },
        uSunVis: { value: 0 },
        uBossFocus: { value: 0 },
        uFinisher: { value: new Vector4(0, 0, 0, 0) },
        uFinisherCenter: { value: new Vector2(0.5, 0.5) },
    },
    vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAb, uAspect, uSunVis, uBossFocus;
    uniform vec2 uSun, uFinisherCenter;
    uniform vec4 uFinisher;
    varying vec2 vUv;
    float h21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
    }
    vec3 flare(vec2 uv, vec2 sp) {
    vec3 f = vec3(0.0);
    vec2 dir = vec2(0.5) - sp;

    for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float t = 0.35 + fi * 0.3;
        vec2 gp = sp + dir * t;
        float size = 0.018 + 0.05 * fract(fi * 0.618 + 0.2);
        float d = length((uv - gp) * vec2(uAspect, 1.0));
        float disc = (1.0 - smoothstep(size * 0.75, size, d)) * smoothstep(size * 0.2, size, d);
        f += disc * 0.045 * mix(vec3(0.25, 0.6, 1.0), vec3(1.0, 0.45, 0.25), fract(fi * 0.37 + 0.1));
    }

    vec2 dd = (uv - sp) * vec2(uAspect, 1.0);
    float r = length(dd);

    f += vec3(0.3, 0.55, 1.0) * 0.35 * exp(-abs(dd.y) * 110.0) * exp(-abs(dd.x) * 2.4);

    float halo = 1.0 - smoothstep(0.0, 0.025, abs(r - 0.36));
    f += vec3(1.0, 0.75, 0.5) * 0.035 * halo;

    float ang = r > 0.0 ? atan(dd.y, dd.x) : 0.0;
    float star = pow(max(0.0, 1.0 - r * 2.2), 3.0) * (0.6 + 0.4 * sin(ang * 14.0) * sin(ang * 5.0 + 1.0));
    f += vec3(1.0, 0.9, 0.75) * 0.10 * star;

    return f;
    }

    void main() {
    vec2 c = vUv - 0.5;
    float r2 = dot(c, c);
    vec2 uv = vUv;
    vec2 impactOffset = (vUv - uFinisherCenter) * vec2(uAspect, 1.0);
    vec2 cutNormal = normalize(vec2(-0.47, 0.88));
    float cutSide = dot(impactOffset, cutNormal);
    if (uFinisher.y > 0.0) uv += cutNormal / vec2(uAspect, 1.0) * sign(cutSide) * 0.016 * uFinisher.y;

    vec2 off = c * uAb * (1.0 + 5.0 * r2);
    vec3 col = vec3(texture2D(tDiffuse, uv + off).r,
                    texture2D(tDiffuse, uv).g,
                    texture2D(tDiffuse, uv - off).b);
    if (uFinisher.w > 0.0) {
        vec2 trail = (uv - uFinisherCenter) * (0.29 * uFinisher.w);
        vec3 streak = vec3(0.0);
        for (int i = 1; i <= 7; i++) {
            streak += texture2D(tDiffuse, uv - trail * (float(i) / 7.0)).rgb;
        }
        col = mix(col, streak / 7.0, uFinisher.w * 0.83);
        vec2 split = trail * 0.11;
        col.r = mix(col.r, texture2D(tDiffuse, uv + split).r, uFinisher.w * 0.55);
        col.b = mix(col.b, texture2D(tDiffuse, uv - split).b, uFinisher.w * 0.55);
        float angle = atan(impactOffset.y, impactOffset.x + 0.00001);
        float ray = fract(angle * 16.0);
        float speedLines = (1.0 - smoothstep(0.12, 0.39, abs(ray - 0.5))) *
            smoothstep(0.2, 0.82, length(impactOffset)) * h21(vec2(floor(angle * 16.0), 3.9));
        col += vec3(0.69, 0.33, 0.09) * speedLines * uFinisher.w;
    }

    if (uSunVis > 0.0) {
        vec3 sc = texture2D(tDiffuse, uSun).rgb;
        float vis = uSunVis * smoothstep(1.5, 5.0, dot(sc, vec3(0.3, 0.6, 0.1)));
        col += flare(vUv, uSun) * vis;
    }

    col *= 1.0 - smoothstep(0.08, 0.75, r2) * 0.75;
    float focusEdge = smoothstep(0.17, 0.66, length(c * vec2(min(uAspect, 1.5), 1.0)));
    col *= 1.0 - uBossFocus * mix(0.16, 1.0, focusEdge);

    float grain = h21(gl_FragCoord.xy) - 0.5;
    col += vec3(grain * 0.025);

    if (uFinisher.x > 0.0) {
        float lightness = dot(col, vec3(0.25, 0.59, 0.16));
        vec3 solarGrade = col * mix(vec3(0.48, 0.28, 0.74), vec3(1.24, 0.83, 0.55),
            smoothstep(0.15, 1.5, lightness));
        col = mix(col, solarGrade, uFinisher.x * 0.78);
        col *= 1.0 - uFinisher.x * focusEdge * 0.48;
        if (uFinisher.y != 0.0) {
            float radius = length(impactOffset);
            float angle = atan(impactOffset.y, impactOffset.x + 0.00001);
            float spokes = pow(max(0.0, cos(angle * 15.0 + sin(angle * 7.0))), 20.0);
            spokes *= smoothstep(0.075, 0.24, radius) * (1.0 - smoothstep(0.24, 0.8, radius));
            float inkLight = smoothstep(0.23, 0.68, lightness);
            vec3 shadowFrame = mix(vec3(0.018, 0.008, 0.033), vec3(0.34, 0.19, 0.30), inkLight);
            vec3 goldFrame = mix(vec3(0.066, 0.019, 0.088), vec3(1.19, 0.87, 0.40), inkLight);
            vec3 impactFrame = mix(shadowFrame, goldFrame, step(0.0, uFinisher.y));
            impactFrame += vec3(0.47, 0.23, 0.08) * spokes;
            float cut = (1.0 - smoothstep(0.0015, 0.007, abs(cutSide))) * (1.0 - smoothstep(0.32, 0.62, radius));
            impactFrame += vec3(1.35, 0.68, 0.22) * cut * max(0.0, uFinisher.y);
            col = mix(col, impactFrame, abs(uFinisher.y));
        }
        col += vec3(0.15, 0.063, 0.013) * uFinisher.z * (1.0 - focusEdge);
        // Leave 80% of the full-height canvas visible at peak letterboxing.
        float bars = (1.0 - 0.80) * 0.5 * uFinisher.x;
        col *= smoothstep(bars - 0.001, bars + 0.001, min(vUv.y, 1.0 - vUv.y));
    }

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }
`
};
