import * as THREE from 'three';
import { generateHullTree } from './ConvexHullTree.js';
import { createClayMaterial } from './MaterialFactory.js';
import { VibeConfig } from '../config/VibeConfig.js';

/**
 * InstanceRegistry
 * Manages tree archetypes and their instanced rendering.
 */
export class InstanceRegistry {
    constructor(scene, atmosphere) {
        this.scene = scene;
        this.atmosphere = atmosphere;
        this.archetypes = [];
        this.instancedMeshes = [];
    }

    /**
     * Generates tree archetypes using the new tree type system.
     * @param {number} count - Number of archetypes to generate.
     */
    generateArchetypes(count = 8) {
        // Use all 5 tree types plus additional variations
        const types = ['tall', 'medium', 'short', 'ancient', 'twisted'];

        for (let i = 0; i < count; i++) {
            const typeName = types[i % types.length];
            const seed = i * 1234 + 5678;

            const { trunk, foliage, trunkHeight, type } = generateHullTree({ seed });

            this.archetypes.push({
                trunkGeometry: trunk,
                foliageGeometry: foliage,
                trunkHeight,
                type: type || typeName
            });
        }

        console.log(`Generated ${count} tree archetypes with Convex Hull technique.`);
    }

    /**
     * Populates the scene with instanced trees.
     * @param {number} treeCount - Total number of trees.
     * @param {number} areaRadius - Radius of the area to populate.
     */
    populateForest(treeCount = 50, areaRadius = 40) {
        if (this.archetypes.length === 0) {
            this.generateArchetypes();
        }

        // Create materials - ensure distinct colors for trunk vs foliage
        console.log('Creating trunk material with color:', VibeConfig.palette.trunk);
        console.log('Creating foliage material with color:', VibeConfig.palette.foliage);

        const trunkMat = createClayMaterial(VibeConfig.palette.trunk, this.atmosphere);
        const foliageMat = createClayMaterial(VibeConfig.palette.foliage, this.atmosphere);

        // For each archetype, calculate how many instances
        const treesPerArchetype = Math.ceil(treeCount / this.archetypes.length);

        for (let a = 0; a < this.archetypes.length; a++) {
            const archetype = this.archetypes[a];

            // Trunk InstancedMesh
            const trunkInstanced = new THREE.InstancedMesh(
                archetype.trunkGeometry,
                trunkMat,
                treesPerArchetype
            );
            trunkInstanced.castShadow = true;
            trunkInstanced.receiveShadow = true;

            // Foliage InstancedMesh
            const foliageInstanced = new THREE.InstancedMesh(
                archetype.foliageGeometry,
                foliageMat,
                treesPerArchetype
            );
            foliageInstanced.castShadow = true;
            foliageInstanced.receiveShadow = true;

            // Place instances
            const matrix = new THREE.Matrix4();
            const position = new THREE.Vector3();
            const rotation = new THREE.Euler();
            const quaternion = new THREE.Quaternion();
            const scale = new THREE.Vector3();
            const color = new THREE.Color();
            const baseColor = new THREE.Color(VibeConfig.palette.foliage);

            for (let i = 0; i < treesPerArchetype; i++) {
                // Random position using Poisson-like distribution (simple random for now)
                const angle = Math.random() * Math.PI * 2;
                const distance = Math.sqrt(Math.random()) * areaRadius; // sqrt for uniform distribution

                // Leave a clearing in the center for pools
                const minDistance = 5;
                const actualDistance = minDistance + distance * (areaRadius - minDistance) / areaRadius;

                position.set(
                    Math.cos(angle) * actualDistance,
                    0,
                    Math.sin(angle) * actualDistance
                );

                // Random rotation (only Y axis)
                rotation.set(0, Math.random() * Math.PI * 2, 0);
                quaternion.setFromEuler(rotation);

                // Random scale variation
                const scaleVal = 0.7 + Math.random() * 0.6;
                scale.set(scaleVal, scaleVal, scaleVal);

                matrix.compose(position, quaternion, scale);

                trunkInstanced.setMatrixAt(i, matrix);
                foliageInstanced.setMatrixAt(i, matrix);

                // Per-instance foliage color variation (Section 4.3)
                // Shift hue slightly: some more yellow-green, some more blue-green
                const hsl = { h: 0, s: 0, l: 0 };
                baseColor.getHSL(hsl);
                // Vary hue by ±0.05 (roughly ±18 degrees)
                hsl.h += (Math.random() - 0.5) * 0.1;
                // Slight saturation/lightness variation
                hsl.s = THREE.MathUtils.clamp(hsl.s + (Math.random() - 0.5) * 0.1, 0.3, 1.0);
                hsl.l = THREE.MathUtils.clamp(hsl.l + (Math.random() - 0.5) * 0.1, 0.2, 0.6);
                color.setHSL(hsl.h, hsl.s, hsl.l);
                foliageInstanced.setColorAt(i, color);
            }

            trunkInstanced.instanceMatrix.needsUpdate = true;
            foliageInstanced.instanceMatrix.needsUpdate = true;
            foliageInstanced.instanceColor.needsUpdate = true;

            this.scene.add(trunkInstanced);
            this.scene.add(foliageInstanced);

            this.instancedMeshes.push(trunkInstanced, foliageInstanced);
        }

        console.log(`Populated forest with ${treeCount} trees using ${this.archetypes.length} archetypes.`);
    }
}
