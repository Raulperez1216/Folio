import * as THREE from 'three';
import { VibeConfig } from '../config/VibeConfig.js';
import { createClayMaterial } from './MaterialFactory.js';

/**
 * PoolGenerator - Crystal Clear Water per Design Guide v4.0
 * 
 * Uses MeshPhysicalMaterial with high transmission for glass-like water.
 * Includes fake caustics layer with Voronoi noise shader.
 */

// Voronoi caustics fragment shader
const causticFragmentShader = `
    uniform float uTime;
    uniform vec3 uCausticColor;
    uniform float uIntensity;
    varying vec2 vUv;

    // Simple Voronoi noise for caustics
    vec2 hash2(vec2 p) {
        return fract(sin(vec2(
            dot(p, vec2(127.1, 311.7)),
            dot(p, vec2(269.5, 183.3))
        )) * 43758.5453);
    }

    float voronoi(vec2 uv) {
        vec2 i = floor(uv);
        vec2 f = fract(uv);
        
        float minDist = 1.0;
        
        for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
                vec2 neighbor = vec2(float(x), float(y));
                vec2 point = hash2(i + neighbor);
                // Animate points
                point = 0.5 + 0.5 * sin(uTime * 0.5 + 6.2831 * point);
                vec2 diff = neighbor + point - f;
                float dist = length(diff);
                minDist = min(minDist, dist);
            }
        }
        
        return minDist;
    }

    void main() {
        // Scroll UVs for animation
        vec2 p = vUv * 5.0 + vec2(uTime * 0.15, uTime * 0.1);
        
        float noise = voronoi(p);
        
        // Sharpen to make thin lines (caustic effect)
        float caustics = 1.0 - smoothstep(0.0, 0.15, noise);
        caustics = pow(caustics, 1.5);
        
        // Additional layer for complexity
        vec2 p2 = vUv * 8.0 - vec2(uTime * 0.1, uTime * 0.12);
        float noise2 = voronoi(p2);
        float caustics2 = 1.0 - smoothstep(0.0, 0.12, noise2);
        
        float finalCaustics = (caustics + caustics2 * 0.5) * uIntensity;
        
        gl_FragColor = vec4(uCausticColor, finalCaustics * 0.6);
    }
`;

const causticVertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

export class PoolGenerator {
    constructor(scene, renderer = null) {
        this.scene = scene;
        this.renderer = renderer;
        this.pools = [];
        this.causticMaterials = [];
    }

    initPortalMaps(renderer) {
        // Not needed for crystal water, kept for API compatibility
        this.renderer = renderer;
    }

    /**
     * Creates a crystal clear pool with visible mossy bed
     */
    createPool(x, z, radius = 3.5) {
        const poolGroup = new THREE.Group();
        poolGroup.position.set(x, 0, z);

        // === 1. Pool Bed (Mossy ground visible through water) ===
        const bedGeo = new THREE.CircleGeometry(radius * 0.95, 48);
        const bedMat = createClayMaterial(VibeConfig.palette.ground, null);
        // Darken the bed for underwater look
        bedMat.color.multiplyScalar(0.4);

        const bed = new THREE.Mesh(bedGeo, bedMat);
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = -0.1; // Slightly below water surface but above terrain
        bed.receiveShadow = true;
        poolGroup.add(bed);

        // === 2. Caustics Layer (Fake dancing light) ===
        const causticGeo = new THREE.CircleGeometry(radius * 0.9, 48);
        const causticMat = new THREE.ShaderMaterial({
            vertexShader: causticVertexShader,
            fragmentShader: causticFragmentShader,
            uniforms: {
                uTime: { value: 0 },
                uCausticColor: { value: new THREE.Color('#FFFFEE') },
                uIntensity: { value: 1.0 }
            },
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const caustics = new THREE.Mesh(causticGeo, causticMat);
        caustics.rotation.x = -Math.PI / 2;
        caustics.position.y = 0; // Between pool bed and water surface
        poolGroup.add(caustics);

        this.causticMaterials.push(causticMat);

        // === 3. Water Surface (Crystal clear with transmission) ===
        const waterGeo = new THREE.CircleGeometry(radius, 64);
        const waterMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(VibeConfig.palette.waterSurface),
            transmission: 0.95,
            roughness: 0.05,
            thickness: 2.0,
            ior: 1.33, // Water index of refraction
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            envMapIntensity: 0.5,
            clearcoat: 0.3,
            clearcoatRoughness: 0.1
        });

        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.y = 0.1; // Above terrain level
        poolGroup.add(water);

        // === 4. Pool Rim (Mossy edge) ===
        const rimGeo = new THREE.TorusGeometry(radius, 0.15, 12, 48);
        const rimMat = createClayMaterial(VibeConfig.palette.ground, null);

        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.rotation.x = -Math.PI / 2;
        rim.position.y = 0.1; // Match water surface
        rim.castShadow = true;
        rim.receiveShadow = true;
        poolGroup.add(rim);

        // Add some pebbles/stones in pool
        this.addPoolDetails(poolGroup, radius);

        this.scene.add(poolGroup);
        this.pools.push(poolGroup);

        return poolGroup;
    }

    /**
     * Add small pebbles and details to pool bed
     */
    addPoolDetails(poolGroup, radius) {
        const pebbleCount = Math.floor(radius * 3);
        const pebbleGeo = new THREE.SphereGeometry(0.08, 8, 8);
        const pebbleMat = createClayMaterial('#4A5D4A', null);
        pebbleMat.color.multiplyScalar(0.5);

        for (let i = 0; i < pebbleCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * radius * 0.8;

            const pebble = new THREE.Mesh(pebbleGeo, pebbleMat);
            pebble.position.set(
                Math.cos(angle) * dist,
                -0.78 + Math.random() * 0.03,
                Math.sin(angle) * dist
            );
            // Random scale for variety
            const scale = 0.5 + Math.random() * 1.5;
            pebble.scale.set(scale, scale * 0.5, scale);
            pebble.rotation.y = Math.random() * Math.PI;

            poolGroup.add(pebble);
        }
    }

    update(time) {
        // Animate caustics
        for (const mat of this.causticMaterials) {
            mat.uniforms.uTime.value = time;
        }
    }
}
