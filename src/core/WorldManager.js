import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { Loop } from './Loop.js';
import { VibeConfig } from '../config/VibeConfig.js';
import { AtmosphereSystem } from './AtmosphereSystem.js';
import { InstanceRegistry } from './InstanceRegistry.js';
import { createClayMaterial } from './MaterialFactory.js';
import { PoolGenerator } from './PoolGenerator.js';
import { EffectSystem } from './EffectSystem.js';
import { VibeController } from './VibeController.js';
import { Player } from './Player.js';

/**
 * WorldManager: The God Object
 */
export class WorldManager {
    constructor(container) {
        console.log("Initializing WorldManager...");
        this.container = container;

        // 1. Scene Setup
        this.scene = new THREE.Scene();

        // 2. Camera Setup (Player will take control after initialization)
        this.camera = new THREE.PerspectiveCamera(
            50,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        // Initial position - Player will override this
        this.camera.position.set(0, 8, 20);
        this.camera.lookAt(0, 0, 0);

        // 3. Renderer Setup
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: "high-performance"
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        this.container.appendChild(this.renderer.domElement);

        // 4. Atmosphere System
        this.atmosphere = new AtmosphereSystem(this);

        // 5. Terraced Terrain (Design Guide Section 5)
        this.createTerracedTerrain();

        // 6. Instance Registry - Populate Forest with variety
        this.instanceRegistry = new InstanceRegistry(this.scene, this.atmosphere);
        this.instanceRegistry.generateArchetypes(10);  // More archetypes for variety
        this.instanceRegistry.populateForest(100, 60); // More trees, larger area

        // 7. Magic Pools (Section 5 - Multiple Portal Pools)
        this.poolGenerator = new PoolGenerator(this.scene, this.renderer);
        this.poolGenerator.initPortalMaps(this.renderer);
        this.createMultiplePools();

        // 8. Player Character (Third-Person with OrbitControls)
        // Pass terrain for physics raycasting
        this.player = new Player(this.scene, this.atmosphere, this.camera, this.renderer, this.terrain);

        // 9. Post-Processing
        this.effectSystem = new EffectSystem(this);

        // 10. Vibe Controller (GUI)
        this.vibeController = new VibeController(this);

        // 11. Loop Setup
        this.loop = new Loop(this);

        // 12. Event Listeners
        window.addEventListener('resize', this.onWindowResize.bind(this));
    }

    start() {
        this.loop.start();
        console.log("World Started.");
    }

    update(delta, elapsedTime) {
        if (this.atmosphere) {
            this.atmosphere.update(elapsedTime);
        }
        if (this.poolGenerator) {
            this.poolGenerator.update(elapsedTime);
        }
        if (this.player) {
            this.player.update(delta, elapsedTime);
        }
    }

    render() {
        // Use EffectSystem for rendering
        if (this.effectSystem) {
            this.effectSystem.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        if (this.effectSystem) {
            this.effectSystem.setSize(window.innerWidth, window.innerHeight);
        }
    }

    /**
     * Creates terraced terrain with a FLAT CENTRAL CLEARING (Plateau).
     * This creates a natural forest floor for the pools to sit on.
     */
    createTerracedTerrain() {
        const size = 200;
        const segments = 256; // High resolution for smooth blending
        const noise2D = createNoise2D();

        // Terrain parameters
        const noiseScale = 0.02;
        const heightMultiplier = 3.0;
        const steps = 6;

        // Clearing (Plateau) Parameters
        const plateauRadius = 24.0; // Perfectly flat area containing all pools
        const blendRadius = 40.0;   // Area where terrain blends from flat to terraced hills
        const plateauHeight = 0.0;  // The "Forest Floor" level

        const planeGeo = new THREE.PlaneGeometry(size, size, segments, segments);
        const positions = planeGeo.attributes.position;

        // Modify heights
        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i);
            const y = positions.getY(i); // This is Z in world space
            const dist = Math.sqrt(x * x + y * y);

            // 1. Calculate Base Terraced Terrain Height
            const rawNoise = noise2D(x * noiseScale, y * noiseScale);
            const normalizedNoise = (rawNoise + 1) * 0.5;
            const terraced = Math.floor(normalizedNoise * steps) / steps;
            const terrainHeight = terraced * heightMultiplier;

            let finalHeight = terrainHeight;

            // 2. Blend into Central Plateau
            if (dist < plateauRadius) {
                // Strictly flat in the center
                finalHeight = plateauHeight;
            } else if (dist < blendRadius) {
                // Smooth ease-in-out blend from Plateau to Terrain
                const t = (dist - plateauRadius) / (blendRadius - plateauRadius);
                // Hermite interpolation (smoothstep): 3t^2 - 2t^3
                const blend = t * t * (3 - 2 * t);

                finalHeight = plateauHeight * (1 - blend) + terrainHeight * blend;
            }

            positions.setZ(i, finalHeight);
        }

        planeGeo.computeVertexNormals();

        const planeMat = createClayMaterial(VibeConfig.palette.ground, this.atmosphere);
        const terrain = new THREE.Mesh(planeGeo, planeMat);
        terrain.rotation.x = -Math.PI / 2;
        terrain.receiveShadow = true;

        this.scene.add(terrain);
        this.terrain = terrain;
    }

    /**
     * Creates crystal pools scattered on the central plateau.
     * With a flat floor, they don't need individual sinkholes.
     */
    createMultiplePools() {
        const poolCount = 8;
        const baseRadius = VibeConfig.geometry.poolRadius;
        const plateauHeight = 0.0;

        // Central pool
        const centerPool = this.poolGenerator.createPool(0, 0, baseRadius);
        centerPool.position.y = plateauHeight;

        // Ring of pools
        const ringRadius = 15;
        for (let i = 0; i < poolCount - 1; i++) {
            const angle = (i / (poolCount - 1)) * Math.PI * 2;
            const x = Math.cos(angle) * ringRadius;
            const z = Math.sin(angle) * ringRadius;

            const poolSize = baseRadius * 0.9;
            const pool = this.poolGenerator.createPool(x, z, poolSize);
            pool.position.y = plateauHeight;
        }
    }
}
