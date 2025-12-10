import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { VibeConfig } from '../config/VibeConfig.js';

/**
 * ConvexHullTree - Generates stylized "Voronoi Blob" trees
 * 
 * Uses Convex Hull generation to create organic, lumpy "clay" foliage
 * instead of sphere stacking. Per Design Guide v4.0.
 */

// Seeded random for consistent tree generation
function seededRandom(seed) {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
}

/**
 * Generates random points inside an ellipsoid bounding volume
 */
function generatePointCloud(count, radiusX, radiusY, radiusZ, seed) {
    const points = [];
    for (let i = 0; i < count; i++) {
        // Use rejection sampling to ensure points are inside ellipsoid
        let x, y, z;
        let attempts = 0;
        do {
            x = (seededRandom(seed + i * 3 + attempts) - 0.5) * 2;
            y = (seededRandom(seed + i * 3 + 1 + attempts) - 0.5) * 2;
            z = (seededRandom(seed + i * 3 + 2 + attempts) - 0.5) * 2;
            attempts++;
        } while ((x * x + y * y + z * z) > 1 && attempts < 20);

        points.push(new THREE.Vector3(
            x * radiusX,
            y * radiusY,
            z * radiusZ
        ));
    }
    return points;
}

/**
 * Creates a single "Clay Lump" using Convex Hull
 */
function createClayLump(config = {}) {
    const {
        radiusX = 1.5,
        radiusY = 1.0,
        radiusZ = 1.5,
        pointCount = 40,
        seed = Math.random() * 10000
    } = config;

    // Generate point cloud inside ellipsoid
    const points = generatePointCloud(pointCount, radiusX, radiusY, radiusZ, seed);

    // Create Convex Hull geometry
    const hullGeo = new ConvexGeometry(points);

    // Smooth normals for clay-like appearance
    hullGeo.computeVertexNormals();

    return hullGeo;
}

/**
 * Creates a full tree canopy from multiple stacked "Clay Lumps"
 */
export function generateClayCanopy(config = {}) {
    const {
        baseRadius = 2.0,
        lumpCount = 3,
        pointsPerLump = 40,
        yOffset = 0,
        seed = Math.random() * 10000
    } = config;

    const geometries = [];

    for (let i = 0; i < lumpCount; i++) {
        // Vary size and shape per lump
        const t = i / (lumpCount - 1 || 1);
        const sizeVariation = 0.7 + seededRandom(seed + i * 17) * 0.6;

        const lump = createClayLump({
            radiusX: baseRadius * sizeVariation * (0.8 + seededRandom(seed + i * 23) * 0.4),
            radiusY: baseRadius * sizeVariation * 0.7, // Squatter
            radiusZ: baseRadius * sizeVariation * (0.8 + seededRandom(seed + i * 29) * 0.4),
            pointCount: pointsPerLump,
            seed: seed + i * 100
        });

        // Position lumps with slight overlap
        const offsetX = (seededRandom(seed + i * 31) - 0.5) * baseRadius * 0.5;
        const offsetY = i * baseRadius * 0.4; // Stack upward
        const offsetZ = (seededRandom(seed + i * 37) - 0.5) * baseRadius * 0.5;

        lump.translate(offsetX, yOffset + offsetY, offsetZ);

        geometries.push(lump);
    }

    // Merge all lumps into single geometry
    const merged = BufferGeometryUtils.mergeGeometries(geometries);

    // Unify normals for smooth lighting across merged geometry
    unifyNormalsToCenter(merged, new THREE.Vector3(0, yOffset + baseRadius * 0.6, 0));

    return merged;
}

/**
 * Normal unification - points all normals outward from center
 * Creates smooth lighting across merged geometry
 */
function unifyNormalsToCenter(geometry, center) {
    const positions = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const vertex = new THREE.Vector3();
    const normal = new THREE.Vector3();

    for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i);
        normal.copy(vertex).sub(center).normalize();
        normals.setXYZ(i, normal.x, normal.y, normal.z);
    }

    normals.needsUpdate = true;
}

/**
 * Generates a curved trunk using TubeGeometry along a spline
 */
export function generateSplineTrunk(config = {}) {
    const {
        baseRadius = 0.4,
        topRadius = 0.2,
        height = 4.0,
        wobble = 0.15,
        segments = 12,
        seed = Math.random() * 10000
    } = config;

    // Create spline control points with wobble
    const controlPoints = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(
            (seededRandom(seed) - 0.5) * wobble * height,
            height * 0.33,
            (seededRandom(seed + 1) - 0.5) * wobble * height
        ),
        new THREE.Vector3(
            (seededRandom(seed + 2) - 0.5) * wobble * height,
            height * 0.66,
            (seededRandom(seed + 3) - 0.5) * wobble * height
        ),
        new THREE.Vector3(
            (seededRandom(seed + 4) - 0.5) * wobble * height * 0.5,
            height,
            (seededRandom(seed + 5) - 0.5) * wobble * height * 0.5
        )
    ];

    const curve = new THREE.CatmullRomCurve3(controlPoints);

    // Custom radius function for tapering with "bulges"
    const radiusFunc = (t) => {
        // Base taper
        const taper = THREE.MathUtils.lerp(baseRadius, topRadius, t);
        // Add subtle pulsing for bark-like variation
        const pulse = 1 + Math.sin(t * Math.PI * 3) * 0.1 * seededRandom(seed + 10);
        return taper * pulse;
    };

    // Generate tube geometry with varying radius
    // TubeGeometry doesn't support varying radius directly, so we manually adjust
    const tubularSegments = 20;
    const radialSegments = segments;

    // Create points along curve
    const frames = curve.computeFrenetFrames(tubularSegments, false);
    const vertices = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= tubularSegments; i++) {
        const t = i / tubularSegments;
        const pos = curve.getPointAt(t);
        const radius = radiusFunc(t);

        const N = frames.normals[i];
        const B = frames.binormals[i];

        for (let j = 0; j <= radialSegments; j++) {
            const v = j / radialSegments * Math.PI * 2;
            const sin = Math.sin(v);
            const cos = Math.cos(v);

            const normal = new THREE.Vector3();
            normal.x = cos * N.x + sin * B.x;
            normal.y = cos * N.y + sin * B.y;
            normal.z = cos * N.z + sin * B.z;
            normal.normalize();
            normals.push(normal.x, normal.y, normal.z);

            const vertex = new THREE.Vector3();
            vertex.x = pos.x + radius * normal.x;
            vertex.y = pos.y + radius * normal.y;
            vertex.z = pos.z + radius * normal.z;
            vertices.push(vertex.x, vertex.y, vertex.z);

            uvs.push(j / radialSegments, t);
        }
    }

    // Build indices
    for (let i = 0; i < tubularSegments; i++) {
        for (let j = 0; j < radialSegments; j++) {
            const a = i * (radialSegments + 1) + j;
            const b = (i + 1) * (radialSegments + 1) + j;
            const c = (i + 1) * (radialSegments + 1) + j + 1;
            const d = i * (radialSegments + 1) + j + 1;

            indices.push(a, b, d);
            indices.push(b, c, d);
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    return { geometry, height };
}

/**
 * Tree type definitions for variety
 */
const TREE_TYPES = {
    tall: {
        trunkHeight: { min: 5, max: 8 },
        trunkBase: { min: 0.3, max: 0.5 },
        trunkTop: { min: 0.15, max: 0.25 },
        wobble: { min: 0.08, max: 0.15 },
        canopyRadius: { min: 1.8, max: 2.5 },
        canopyLumps: 3,
        canopyPoints: 45
    },
    medium: {
        trunkHeight: { min: 3, max: 5 },
        trunkBase: { min: 0.25, max: 0.4 },
        trunkTop: { min: 0.12, max: 0.2 },
        wobble: { min: 0.1, max: 0.2 },
        canopyRadius: { min: 2.0, max: 3.0 },
        canopyLumps: 3,
        canopyPoints: 40
    },
    short: {
        trunkHeight: { min: 1.5, max: 3 },
        trunkBase: { min: 0.2, max: 0.35 },
        trunkTop: { min: 0.1, max: 0.18 },
        wobble: { min: 0.15, max: 0.25 },
        canopyRadius: { min: 1.5, max: 2.2 },
        canopyLumps: 2,
        canopyPoints: 35
    },
    ancient: {
        trunkHeight: { min: 7, max: 12 },
        trunkBase: { min: 0.5, max: 0.8 },
        trunkTop: { min: 0.2, max: 0.35 },
        wobble: { min: 0.05, max: 0.12 },
        canopyRadius: { min: 2.5, max: 4.0 },
        canopyLumps: 4,
        canopyPoints: 50
    },
    twisted: {
        trunkHeight: { min: 2.5, max: 4.5 },
        trunkBase: { min: 0.25, max: 0.4 },
        trunkTop: { min: 0.1, max: 0.2 },
        wobble: { min: 0.25, max: 0.4 },
        canopyRadius: { min: 1.8, max: 2.5 },
        canopyLumps: 3,
        canopyPoints: 38
    }
};

function randomRange(range, seed) {
    const t = seededRandom(seed);
    return range.min + (range.max - range.min) * t;
}

/**
 * Generates a complete tree with hull-based canopy and spline trunk
 */
export function generateHullTree(config = {}) {
    const seed = config.seed || Math.random() * 10000;

    // Random type selection
    const typeRoll = seededRandom(seed);
    let typeName;
    if (typeRoll < 0.15) {
        typeName = 'ancient';
    } else if (typeRoll < 0.35) {
        typeName = 'tall';
    } else if (typeRoll < 0.55) {
        typeName = 'medium';
    } else if (typeRoll < 0.75) {
        typeName = 'short';
    } else {
        typeName = 'twisted';
    }

    const type = TREE_TYPES[typeName];

    // Generate trunk
    const trunkHeight = randomRange(type.trunkHeight, seed + 1);
    const { geometry: trunk, height: actualHeight } = generateSplineTrunk({
        baseRadius: randomRange(type.trunkBase, seed + 2),
        topRadius: randomRange(type.trunkTop, seed + 3),
        height: trunkHeight,
        wobble: randomRange(type.wobble, seed + 4),
        seed: seed + 10
    });

    // Generate canopy
    const canopyRadius = randomRange(type.canopyRadius, seed + 5);
    const foliage = generateClayCanopy({
        baseRadius: canopyRadius,
        lumpCount: type.canopyLumps,
        pointsPerLump: type.canopyPoints,
        yOffset: actualHeight + canopyRadius * 0.3,
        seed: seed + 100
    });

    return {
        trunk,
        foliage,
        trunkHeight: actualHeight,
        type: typeName
    };
}

export const TreeTypes = Object.keys(TREE_TYPES);
