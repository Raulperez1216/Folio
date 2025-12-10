import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VibeConfig } from '../config/VibeConfig.js';

/**
 * EffectSystem
 * Handles post-processing effects: SSAO, UnrealBloom, and Tilt-Shift.
 */

const TiltShiftShader = {
    uniforms: {
        'tDiffuse': { value: null },
        'uBluriness': { value: 1.0 },
        'uCenter': { value: 0.5 }, // UV.y center of focus
        'uSpread': { value: 0.1 }, // Width of clear area
        'uResolution': { value: new THREE.Vector2() }
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uBluriness;
        uniform float uCenter;
        uniform float uSpread;
        uniform vec2 uResolution;
        varying vec2 vUv;

        void main() {
            vec4 color = texture2D( tDiffuse, vUv );
            
            // Calculate blur amount based on vertical distance from center
            float dist = abs(vUv.y - uCenter);
            // Smoothstep for softer transition
            float blurAmount = smoothstep(uSpread, 0.5, dist) * uBluriness;
            
            // Simple box blur (performant enough for this style)
            // For higher quality, we'd use Gaussian, but this gritty blur fits the "clay" vibe
            vec4 sum = vec4(0.0);
            float total = 0.0;
            
            // Blur in Y axis (vertical tilt-shift)
            for(float y = -2.0; y <= 2.0; y++) {
                 // Blur in X axis
                 for(float x = -2.0; x <= 2.0; x++) {
                     vec2 offset = vec2(x, y) * blurAmount * 0.003; // Scale blur
                     sum += texture2D(tDiffuse, vUv + offset);
                     total += 1.0;
                 }
            }
            
            gl_FragColor = sum / total;
        }
    `
};

export class EffectSystem {
    constructor(world) {
        this.world = world;
        this.renderer = world.renderer;
        this.scene = world.scene;
        this.camera = world.camera;

        this.composer = new EffectComposer(this.renderer);

        // 1. Render Pass
        const renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(renderPass);

        // 2. SSAO Pass (Contact shadows)
        this.ssaoPass = new SSAOPass(this.scene, this.camera, window.innerWidth, window.innerHeight);
        this.ssaoPass.kernelRadius = 16;
        this.ssaoPass.minDistance = 0.005;
        this.ssaoPass.maxDistance = 0.1;
        this.composer.addPass(this.ssaoPass);

        // 3. UnrealBloom Pass (Softens clay tree edges)
        const bloomStrength = VibeConfig.postProcessing.bloomStrength || 0.3;
        const bloomRadius = VibeConfig.postProcessing.bloomRadius || 0.4;
        const bloomThreshold = VibeConfig.postProcessing.bloomThreshold || 0.85;

        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            bloomStrength,
            bloomRadius,
            bloomThreshold
        );
        this.composer.addPass(this.bloomPass);

        // 4. Tilt-Shift Pass
        this.tiltShiftPass = new ShaderPass(TiltShiftShader);
        this.tiltShiftPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
        this.tiltShiftPass.uniforms.uBluriness.value = VibeConfig.postProcessing.tiltShiftBlur;
        this.tiltShiftPass.uniforms.uCenter.value = VibeConfig.postProcessing.tiltShiftCenter;
        this.tiltShiftPass.uniforms.uSpread.value = VibeConfig.postProcessing.tiltShiftSpread;
        this.composer.addPass(this.tiltShiftPass);
    }

    setSize(width, height) {
        this.composer.setSize(width, height);
        this.ssaoPass.setSize(width, height);
        this.bloomPass.setSize(width, height);
        this.tiltShiftPass.uniforms.uResolution.value.set(width, height);
    }

    render() {
        // Update uniforms from config in case they changed via GUI
        this.tiltShiftPass.uniforms.uBluriness.value = VibeConfig.postProcessing.tiltShiftBlur;
        this.tiltShiftPass.uniforms.uCenter.value = VibeConfig.postProcessing.tiltShiftCenter;
        this.tiltShiftPass.uniforms.uSpread.value = VibeConfig.postProcessing.tiltShiftSpread;

        this.composer.render();
    }
}
