import GUI from 'lil-gui';
import { VibeConfig } from '../config/VibeConfig.js';
import * as THREE from 'three';

/**
 * VibeController
 * Connects VibeConfig to lil-gui for real-time tweaking.
 */
export class VibeController {
    constructor(world) {
        this.world = world;
        this.gui = new GUI({ title: 'Vibe Controller' });

        this.setupPalette();
        this.setupAtmosphere();
        this.setupLighting();
        this.setupMaterial();
        this.setupPostProcessing();
    }

    setupPalette() {
        const folder = this.gui.addFolder('Palette');
        const p = VibeConfig.palette;

        // Note: Changing palette colors at runtime is tricky because they are copied 
        // into materials/lights on creation. We'll update the global ones we can.

        folder.addColor(p, 'sky').onChange(val => {
            this.world.scene.background.set(val);
            if (this.world.atmosphere.hemiLight) this.world.atmosphere.hemiLight.color.set(val);
        });

        folder.addColor(p, 'ground').onChange(val => {
            if (this.world.atmosphere.hemiLight) this.world.atmosphere.hemiLight.groundColor.set(val);
            // Updating materials would require traversing the scene or using a signal system
            // For now, we focus on atmosphere
        });

        folder.addColor(p, 'light').onChange(val => {
            if (this.world.atmosphere.dirLight) this.world.atmosphere.dirLight.color.set(val);
        });
    }

    setupAtmosphere() {
        const folder = this.gui.addFolder('Atmosphere');
        const a = VibeConfig.atmosphere;

        folder.add(a, 'fogDensity', 0.0, 0.1).name('Fog Density');
        folder.add(a, 'fogNoiseScale', 0.0, 0.1).name('Noise Scale');
        folder.add(a, 'fogSpeed', 0.0, 2.0).name('Wind Speed');
        folder.addColor(a, 'fogNearColor').name('Fog Near');
        folder.addColor(a, 'fogFarColor').name('Fog Far');
    }

    setupLighting() {
        const folder = this.gui.addFolder('Lighting');
        const l = VibeConfig.lighting;

        folder.add(l, 'ambientIntensity', 0.0, 3.0).onChange(val => {
            if (this.world.atmosphere.hemiLight) this.world.atmosphere.hemiLight.intensity = val;
        });

        folder.add(l, 'directionalIntensity', 0.0, 3.0).onChange(val => {
            if (this.world.atmosphere.dirLight) this.world.atmosphere.dirLight.intensity = val;
        });
    }

    setupMaterial() {
        const folder = this.gui.addFolder('Material (Clay)');
        const m = VibeConfig.material;

        // These require shader uniform updates or material property updates
        // Since we didn't implement a global material manager signal, these might not update purely
        // unless we expose the materials in WorldManager. 
        // However, AtmosphereSystem updates uniforms every frame, so we can piggyback there if we wanted.
        // For now, let's just expose them for reference or reload.
        folder.add(m, 'clayRoughness', 0.0, 1.0);
        folder.add(m, 'bumpScale', 0.0, 0.1);
        folder.add(m, 'rimStrength', 0.0, 1.0);
    }

    setupPostProcessing() {
        const folder = this.gui.addFolder('Tilt Shift');
        const pp = VibeConfig.postProcessing;

        folder.add(pp, 'tiltShiftBlur', 0.0, 5.0).name('Blur Strength');
        folder.add(pp, 'tiltShiftCenter', 0.0, 1.0).name('Focus Center');
        folder.add(pp, 'tiltShiftSpread', 0.0, 1.0).name('Focus Width');
    }
}
