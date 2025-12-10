/**
 * VibeConfig: The Central Controller for Aesthetics
 * 
 * This object contains all the tunable parameters for the "Wood Between the Worlds" experience.
 * It is designed to be connected to a GUI (lil-gui) for real-time tweaking.
 */
export const VibeConfig = {
    palette: {
        sky: '#ACD1AF',       // Sleepy Green Haze
        ground: '#4A6B49',    // Mossy Polymer
        trunk: '#8B4513',     // Saddle Brown - more saturated to stand out against green
        foliage: '#228B22',   // Ethereal Emerald
        light: '#FAF8DF',     // Soft Morning (Sun)
        waterDeep: '#271810', // Abyssal Portal
        waterSurface: '#DDF2FD' // Magic Mirror
    },
    atmosphere: {
        fogDensity: 0.015,       // Reduced from 0.025 so trunk colors show better
        fogNoiseScale: 0.02,
        fogSpeed: 0.5,
        fogNearColor: '#E8FBE1',
        fogFarColor: '#228B22'
    },
    lighting: {
        ambientIntensity: 1.2,
        directionalIntensity: 0.8,
        shadowSoftness: 5, // Radius of PCF Shadow
    },
    material: {
        clayRoughness: 0.85,
        clayMetalness: 0.0,
        bumpScale: 0.015,
        rimStrength: 0.4
    },
    geometry: {
        treeRoundness: 4,      // Subdivisions for capsules
        trunkWobble: 0.1,      // Amount of curve in tree trunks
        foliageDensity: 20,    // Number of spheres per cloud
        poolRadius: 3.5
    },
    postProcessing: {
        tiltShiftBlur: 0.5,    // Strength of vertical blur
        tiltShiftCenter: 0.5,  // Center of focus (0.0 - 1.0)
        tiltShiftSpread: 0.1,  // Width of the focused area
        bloomStrength: 0.3,    // UnrealBloom intensity (softens clay edges)
        bloomRadius: 0.4,      // Bloom spread radius
        bloomThreshold: 0.85   // Brightness threshold for bloom
    }
};
