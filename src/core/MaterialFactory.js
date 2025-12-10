import * as THREE from 'three';
import { VibeConfig } from '../config/VibeConfig.js';

/**
 * MaterialFactory
 * Creates standardized "Matte Clay" materials with custom shader injections.
 */

// Simplex Noise GLSL (reused from AtmosphereSystem, but self-contained here)
const noiseGLSL = `
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v) {
        const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
        const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy) );
        vec3 x0 = v - i + dot(i, C.xxx) ;
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min( g.xyz, l.zxy );
        vec3 i2 = max( g.xyz, l.zxy );
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i); 
        vec4 p = permute( permute( permute( 
                    i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
                + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
        float n_ = 0.142857142857;
        vec3  ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_ );
        vec4 x = x_ *ns.x + ns.yyyy;
        vec4 y = y_ *ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4( x.xy, y.xy );
        vec4 b1 = vec4( x.zw, y.zw );
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
        vec3 p0 = vec3(a0.xy,h.x);
        vec3 p1 = vec3(a0.zw,h.y);
        vec3 p2 = vec3(a1.xy,h.z);
        vec3 p3 = vec3(a1.zw,h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3) ) );
    }
`;

/**
 * Creates a "Matte Clay" material.
 * @param {string | number} color - The base color.
 * @param {object} atmosphereSystem - The AtmosphereSystem instance for fog injection.
 * @returns {THREE.MeshStandardMaterial}
 */
export function createClayMaterial(color, atmosphereSystem = null) {
    const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: VibeConfig.material.clayRoughness,
        metalness: VibeConfig.material.clayMetalness,
        flatShading: false,
    });

    // Store original onBeforeCompile if atmosphere injects first
    let baseOnBeforeCompile = null;
    if (atmosphereSystem) {
        atmosphereSystem.injectFog(mat);
        baseOnBeforeCompile = mat.onBeforeCompile;
    }

    mat.onBeforeCompile = (shader) => {
        // Call atmosphere's injection first if it exists
        if (baseOnBeforeCompile) {
            baseOnBeforeCompile(shader);
        }

        // Add our uniforms
        shader.uniforms.uRoughnessNoiseScale = { value: 50.0 };
        shader.uniforms.uRoughnessNoiseStrength = { value: VibeConfig.material.bumpScale };
        shader.uniforms.uShadowTintColor = { value: new THREE.Color(0x663322) }; // Warm brown
        shader.uniforms.uShadowTintStrength = { value: 0.3 };

        // Store shader reference for updates
        if (!mat.userData) mat.userData = {};
        mat.userData.clayShader = shader;

        // Inject noise function (if not already present from atmosphere)
        if (!shader.fragmentShader.includes('float snoise(vec3 v)')) {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `
                #include <common>
                ${noiseGLSL}
                uniform float uRoughnessNoiseScale;
                uniform float uRoughnessNoiseStrength;
                uniform vec3 uShadowTintColor;
                uniform float uShadowTintStrength;
                `
            );
        } else {
            // Just add the uniforms
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `
                #include <common>
                uniform float uRoughnessNoiseScale;
                uniform float uRoughnessNoiseStrength;
                uniform vec3 uShadowTintColor;
                uniform float uShadowTintStrength;
                `
            );
        }

        // Inject Roughness Noise (Fingerprint effect)
        // We modulate roughness based on world position noise
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            `
            #include <roughnessmap_fragment>
            // Apply noise to roughness
            float roughnessNoise = snoise(vWorldPosition * uRoughnessNoiseScale);
            roughnessFactor += roughnessNoise * uRoughnessNoiseStrength;
            roughnessFactor = clamp(roughnessFactor, 0.0, 1.0);
            `
        );

        // Inject Shadow Tinting (Fake SSS)
        // Tint the diffuse color based on how much the surface faces away from light
        // We use geometryNormal which is available in modern Three.js
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <lights_fragment_end>',
            `
            #include <lights_fragment_end>
            // Fake SSS: Tint based on normal direction (approximation)
            // Use geometryNormal which is the world-space normal
            float shadowAmount = 1.0 - abs(dot(geometryNormal, vec3(0.0, 1.0, 0.0)));
            vec3 sssTint = mix(vec3(1.0), uShadowTintColor, shadowAmount * uShadowTintStrength);
            reflectedLight.directDiffuse *= sssTint;
            reflectedLight.indirectDiffuse *= sssTint;
            `
        );
    };

    return mat;
}
