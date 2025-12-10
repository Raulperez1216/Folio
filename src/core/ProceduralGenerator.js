import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * ProceduralGenerator
 * Generates stylized procedural trees with more height variety and natural branching.
 * Inspired by L-system concepts but simplified for the "Matte Clay" aesthetic.
 */

// Seeded random for consistent tree generation
function seededRandom(seed) {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
}

/**
 * Generates a tapered cylinder (cone-like) for more natural branch look
 */
function generateTaperedCylinder(bottomRadius, topRadius, height, segments = 12) {
    return new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments, 1, false);
}

/**
 * Generates a capsule geometry (cylinder with sphere caps).
 */
export function generateCapsule(radius = 0.5, height = 1, segments = 16) {
    const cylinder = new THREE.CylinderGeometry(radius, radius, height, segments, 1, true);
    const topSphere = new THREE.SphereGeometry(radius, segments, segments / 2, 0, Math.PI * 2, 0, Math.PI / 2);
    topSphere.translate(0, height / 2, 0);
    const bottomSphere = new THREE.SphereGeometry(radius, segments, segments / 2, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    bottomSphere.translate(0, -height / 2, 0);
    return BufferGeometryUtils.mergeGeometries([cylinder, topSphere, bottomSphere]);
}

/**
 * Tree Type Definitions - Different tree archetypes for forest variety
 */
const TREE_TYPES = {
    // Tall straight pine-like tree
    tall: {
        trunkSegments: 5,
        segmentHeight: { min: 1.8, max: 2.5 },
        baseRadius: { min: 0.4, max: 0.6 },
        topRadius: { min: 0.15, max: 0.25 },
        wobble: { min: 0.02, max: 0.08 },
        foliageRadius: { min: 1.5, max: 2.2 },
        foliageDensity: { min: 15, max: 25 },
        foliageYScale: 1.3  // Elongated foliage
    },
    // Medium sized oak-like tree
    medium: {
        trunkSegments: 3,
        segmentHeight: { min: 1.2, max: 1.8 },
        baseRadius: { min: 0.35, max: 0.5 },
        topRadius: { min: 0.2, max: 0.3 },
        wobble: { min: 0.08, max: 0.15 },
        foliageRadius: { min: 2.0, max: 3.0 },
        foliageDensity: { min: 20, max: 35 },
        foliageYScale: 0.8  // Wide, flat canopy
    },
    // Short bushy tree
    short: {
        trunkSegments: 2,
        segmentHeight: { min: 0.8, max: 1.2 },
        baseRadius: { min: 0.25, max: 0.4 },
        topRadius: { min: 0.15, max: 0.25 },
        wobble: { min: 0.1, max: 0.2 },
        foliageRadius: { min: 1.2, max: 1.8 },
        foliageDensity: { min: 12, max: 20 },
        foliageYScale: 1.0
    },
    // Very tall ancient tree
    ancient: {
        trunkSegments: 7,
        segmentHeight: { min: 2.0, max: 3.0 },
        baseRadius: { min: 0.6, max: 0.9 },
        topRadius: { min: 0.2, max: 0.35 },
        wobble: { min: 0.05, max: 0.12 },
        foliageRadius: { min: 2.5, max: 3.5 },
        foliageDensity: { min: 30, max: 45 },
        foliageYScale: 1.0
    },
    // Twisted gnarly tree
    twisted: {
        trunkSegments: 4,
        segmentHeight: { min: 1.0, max: 1.5 },
        baseRadius: { min: 0.3, max: 0.5 },
        topRadius: { min: 0.12, max: 0.2 },
        wobble: { min: 0.2, max: 0.35 },
        foliageRadius: { min: 1.5, max: 2.2 },
        foliageDensity: { min: 15, max: 25 },
        foliageYScale: 1.1
    }
};

/**
 * Interpolate between min and max using a random value
 */
function randomRange(range, seed) {
    const t = seededRandom(seed);
    return range.min + (range.max - range.min) * t;
}

/**
 * Generates a stylized trunk with more variety and natural tapering.
 */
export function generateTrunk(config = {}) {
    const {
        baseRadius = 0.4,
        topRadius = 0.25,
        segmentCount = 3,
        segmentHeight = 1.5,
        wobble = 0.15,
        segments = 12,
        seed = Math.random() * 1000
    } = config;

    const geometries = [];
    let currentY = 0;
    let currentRotation = seededRandom(seed) * Math.PI * 2;
    let currentX = 0;
    let currentZ = 0;

    for (let i = 0; i < segmentCount; i++) {
        const t = i / (segmentCount - 1 || 1);

        // Progressive tapering
        const bottomRad = THREE.MathUtils.lerp(baseRadius, topRadius, t);
        const topRad = THREE.MathUtils.lerp(baseRadius, topRadius, Math.min(1, t + 1 / segmentCount));

        // Vary height per segment
        const heightVariation = 0.8 + seededRandom(seed + i * 7) * 0.4;
        const height = segmentHeight * heightVariation * (1 - t * 0.2);

        // Create tapered cylinder for more natural look
        const cylinder = generateTaperedCylinder(bottomRad, topRad, height, segments);

        // Apply wobble rotation (more at top)
        const wobbleAmount = wobble * (1 + t * 0.5);
        const rotX = Math.sin(currentRotation) * wobbleAmount;
        const rotZ = Math.cos(currentRotation * 1.3) * wobbleAmount;

        cylinder.rotateX(rotX);
        cylinder.rotateZ(rotZ);

        // Translate with slight horizontal drift
        const drift = wobble * 0.3;
        currentX += Math.sin(currentRotation) * drift;
        currentZ += Math.cos(currentRotation) * drift;

        cylinder.translate(currentX, currentY + height / 2, currentZ);

        geometries.push(cylinder);

        currentY += height;
        currentRotation += Math.PI * (0.5 + seededRandom(seed + i * 13) * 0.4);
    }

    return BufferGeometryUtils.mergeGeometries(geometries);
}

/**
 * Golden angle distribution for foliage spheres
 */
function goldenSpherePoints(count, radius) {
    const points = [];
    const phi = Math.PI * (3.0 - Math.sqrt(5.0));

    for (let i = 0; i < count; i++) {
        const y = 1 - (i / (count - 1)) * 2;
        const radiusAtY = Math.sqrt(1 - y * y);
        const theta = phi * i;

        points.push(new THREE.Vector3(
            Math.cos(theta) * radiusAtY * radius,
            y * radius,
            Math.sin(theta) * radiusAtY * radius
        ));
    }

    return points;
}

/**
 * Generates a foliage "cloud" with more natural variation.
 */
export function generateFoliageCloud(config = {}) {
    const {
        cloudRadius = 2.0,
        sphereCount = 20,
        minSphereRadius = 0.4,
        maxSphereRadius = 0.9,
        sphereSegments = 10,
        yOffset = 0,
        yScale = 1.0,
        seed = Math.random() * 1000
    } = config;

    const geometries = [];

    // Surface points
    const surfacePoints = goldenSpherePoints(Math.floor(sphereCount * 0.7), cloudRadius * 0.75);

    // Interior points for fullness
    const interiorCount = Math.floor(sphereCount * 0.3);
    for (let i = 0; i < interiorCount; i++) {
        const r = seededRandom(seed + i * 17) * cloudRadius * 0.5;
        const theta = seededRandom(seed + i * 23) * Math.PI * 2;
        const phi = seededRandom(seed + i * 31) * Math.PI;
        surfacePoints.push(new THREE.Vector3(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.cos(phi),
            r * Math.sin(phi) * Math.sin(theta)
        ));
    }

    for (let i = 0; i < surfacePoints.length; i++) {
        const point = surfacePoints[i];

        // Vary sphere size based on position + randomness
        const distFromCenter = point.length() / cloudRadius;
        const sizeVariation = seededRandom(seed + i * 41) * 0.4 + 0.8;
        const radius = THREE.MathUtils.lerp(maxSphereRadius, minSphereRadius, distFromCenter) * sizeVariation;

        const sphere = new THREE.SphereGeometry(radius, sphereSegments, sphereSegments);

        // Apply Y scale for different foliage shapes
        const scaledY = point.y * yScale;
        sphere.translate(point.x, scaledY + yOffset, point.z);

        geometries.push(sphere);
    }

    const merged = BufferGeometryUtils.mergeGeometries(geometries);

    // Apply Normal Unification for smooth lighting
    unifyNormals(merged, new THREE.Vector3(0, yOffset, 0));

    return merged;
}

/**
 * Normal Unification Hack - makes merged spheres light as one smooth volume.
 */
export function unifyNormals(geometry, center) {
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
 * Generates a tree based on a specific type with randomized parameters.
 */
export function generateTreeByType(typeName, seed = Math.random() * 10000) {
    const type = TREE_TYPES[typeName] || TREE_TYPES.medium;

    const trunkConfig = {
        baseRadius: randomRange(type.baseRadius, seed),
        topRadius: randomRange(type.topRadius, seed + 1),
        segmentCount: type.trunkSegments,
        segmentHeight: randomRange(type.segmentHeight, seed + 2),
        wobble: randomRange(type.wobble, seed + 3),
        segments: 10,
        seed: seed
    };

    const trunk = generateTrunk(trunkConfig);

    // Calculate actual trunk height
    let trunkHeight = 0;
    for (let i = 0; i < trunkConfig.segmentCount; i++) {
        const t = i / (trunkConfig.segmentCount - 1 || 1);
        const heightVariation = 0.8 + seededRandom(seed + i * 7) * 0.4;
        trunkHeight += trunkConfig.segmentHeight * heightVariation * (1 - t * 0.2);
    }

    const foliageRadius = randomRange(type.foliageRadius, seed + 4);
    const foliageConfig = {
        cloudRadius: foliageRadius,
        sphereCount: Math.floor(randomRange(type.foliageDensity, seed + 5)),
        minSphereRadius: 0.3 + seededRandom(seed + 6) * 0.15,
        maxSphereRadius: 0.7 + seededRandom(seed + 7) * 0.3,
        sphereSegments: 8,
        yOffset: trunkHeight + foliageRadius * 0.5,
        yScale: type.foliageYScale,
        seed: seed + 10
    };

    const foliage = generateFoliageCloud(foliageConfig);

    return { trunk, foliage, trunkHeight, type: typeName };
}

/**
 * Generates a complete stylized tree with automatic type selection.
 */
export function generateTree(config = {}) {
    const seed = config.seed || Math.random() * 10000;

    // If specific config provided, use legacy behavior
    if (config.trunkBaseRadius || config.trunkSegments) {
        const trunkConfig = {
            baseRadius: config.trunkBaseRadius || 0.35,
            topRadius: config.trunkTopRadius || 0.2,
            segmentCount: config.trunkSegments || 3,
            segmentHeight: config.trunkSegmentHeight || 1.2,
            wobble: config.trunkWobble || 0.12,
            segments: 10,
            seed: seed
        };

        const trunk = generateTrunk(trunkConfig);
        const trunkHeight = trunkConfig.segmentCount * trunkConfig.segmentHeight * 0.85;

        const foliageConfig = {
            cloudRadius: config.foliageRadius || 1.8,
            sphereCount: config.foliageDensity || 18,
            minSphereRadius: 0.35,
            maxSphereRadius: 0.8,
            sphereSegments: 10,
            yOffset: trunkHeight + (config.foliageRadius || 1.8) * 0.6,
            yScale: 1.0,
            seed: seed + 100
        };

        const foliage = generateFoliageCloud(foliageConfig);

        return { trunk, foliage, trunkHeight };
    }

    // Random type selection with weighted distribution
    const typeRoll = seededRandom(seed);
    let typeName;
    if (typeRoll < 0.15) {
        typeName = 'ancient';  // 15% ancient
    } else if (typeRoll < 0.35) {
        typeName = 'tall';     // 20% tall
    } else if (typeRoll < 0.55) {
        typeName = 'medium';   // 20% medium
    } else if (typeRoll < 0.75) {
        typeName = 'short';    // 20% short
    } else {
        typeName = 'twisted';  // 25% twisted
    }

    return generateTreeByType(typeName, seed);
}

/**
 * Export tree types for external use
 */
export const TreeTypes = Object.keys(TREE_TYPES);
