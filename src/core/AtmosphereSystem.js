import * as THREE from 'three';
import { VibeConfig } from '../config/VibeConfig.js';
import { createNoise3D } from 'simplex-noise';

/**
 * AtmosphereSystem
 * Handles the "Green Box" lighting and the Volumetric Noise Fog.
 */
export class AtmosphereSystem {
    constructor(world) {
        this.world = world;
        this.scene = world.scene;

        // Setup Lights
        this.initLighting();

        // Setup Fog (Standard fallback + Uniforms for injection)
        this.initFog();

        // Noise function for potential CPU usage, though primarily we need it in GLSL.
        // For GLSL, we'll try to use a standard noise function snippet.
    }

    initLighting() {
        // 1. Hemisphere Light (The "Green Box")
        // Sky Color = Sleepy Green Haze
        // Ground Color = Mossy Polymer
        this.hemiLight = new THREE.HemisphereLight(
            new THREE.Color(VibeConfig.palette.sky),
            new THREE.Color(VibeConfig.palette.ground),
            VibeConfig.lighting.ambientIntensity
        );
        this.scene.add(this.hemiLight);

        // 2. Directional Light (The Key Light - "Soft Morning")
        this.dirLight = new THREE.DirectionalLight(
            new THREE.Color(VibeConfig.palette.light),
            VibeConfig.lighting.directionalIntensity
        );
        this.dirLight.position.set(20, 50, 20); // High noon-ish
        this.dirLight.castShadow = true;

        // Soft Shadows Configuration
        this.dirLight.shadow.mapSize.width = 1024;
        this.dirLight.shadow.mapSize.height = 1024;
        this.dirLight.shadow.camera.near = 0.5;
        this.dirLight.shadow.camera.far = 100;
        this.dirLight.shadow.camera.left = -50;
        this.dirLight.shadow.camera.right = 50;
        this.dirLight.shadow.camera.top = 50;
        this.dirLight.shadow.camera.bottom = -50;

        // PCFSoftShadowMap radius requires tweaking the radius property on the shadow object itself
        // (Note: three.js handling of this varies, but 'radius' is the standard prop for PCFSoft)
        this.dirLight.shadow.radius = VibeConfig.lighting.shadowSoftness;

        this.scene.add(this.dirLight);
    }

    initFog() {
        const bg = new THREE.Color(VibeConfig.palette.sky);
        this.scene.background = bg;
        // We use FogExp2 for the base, but we'll override it in shaders.
        this.scene.fog = new THREE.FogExp2(
            VibeConfig.palette.sky,
            VibeConfig.atmosphere.fogDensity
        );
    }

    /**
     * Injects the volumetric noise fog logic into a material.
     * @param {THREE.Material} material 
     */
    injectFog(material) {
        material.onBeforeCompile = (shader) => {
            // Add uniforms
            shader.uniforms.uTime = { value: 0 };
            shader.uniforms.uFogNoiseScale = { value: VibeConfig.atmosphere.fogNoiseScale };
            shader.uniforms.uFogNearColor = { value: new THREE.Color(VibeConfig.atmosphere.fogNearColor) };
            shader.uniforms.uFogFarColor = { value: new THREE.Color(VibeConfig.atmosphere.fogFarColor) };
            shader.uniforms.uFogDensity = { value: VibeConfig.atmosphere.fogDensity };

            // Register this shader to be updated
            if (!material.userData) material.userData = {};
            material.userData.shader = shader;

            // Header Injection: Simplex Noise Function
            // A simple reliable GLSL noise function
            const noiseGLSL = `
                vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
                vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
                vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
                vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

                float snoise(vec3 v) {
                    const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
                    const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

                    // First corner
                    vec3 i  = floor(v + dot(v, C.yyy) );
                    vec3 x0 = v - i + dot(i, C.xxx) ;

                    // Other corners
                    vec3 g = step(x0.yzx, x0.xyz);
                    vec3 l = 1.0 - g;
                    vec3 i1 = min( g.xyz, l.zxy );
                    vec3 i2 = max( g.xyz, l.zxy );

                    //   x0 = x0 - 0.0 + 0.0 * C.xxx;
                    //   x1 = x0 - i1  + 1.0 * C.xxx;
                    //   x2 = x0 - i2  + 2.0 * C.xxx;
                    //   x3 = x0 - 1.0 + 3.0 * C.xxx;
                    vec3 x1 = x0 - i1 + C.xxx;
                    vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
                    vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y

                    // Permutations
                    i = mod289(i); 
                    vec4 p = permute( permute( permute( 
                                i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                            + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
                            + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

                    // Gradients: 7x7 points over a square, mapped onto an octahedron.
                    // The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)
                    float n_ = 0.142857142857; // 1.0/7.0
                    vec3  ns = n_ * D.wyz - D.xzx;

                    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)

                    vec4 x_ = floor(j * ns.z);
                    vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,7.0)

                    vec4 x = x_ *ns.x + ns.yyyy;
                    vec4 y = y_ *ns.x + ns.yyyy;
                    vec4 h = 1.0 - abs(x) - abs(y);

                    vec4 b0 = vec4( x.xy, y.xy );
                    vec4 b1 = vec4( x.zw, y.zw );

                    //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;
                    vec4 s0 = floor(b0)*2.0 + 1.0;
                    vec4 s1 = floor(b1)*2.0 + 1.0;
                    vec4 sh = -step(h, vec4(0.0));

                    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
                    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

                    vec3 p0 = vec3(a0.xy,h.x);
                    vec3 p1 = vec3(a0.zw,h.y);
                    vec3 p2 = vec3(a1.xy,h.z);
                    vec3 p3 = vec3(a1.zw,h.w);

                    //Normalise gradients
                    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
                    p0 *= norm.x;
                    p1 *= norm.y;
                    p2 *= norm.z;
                    p3 *= norm.w;

                    // Mix final noise value
                    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
                    m = m * m;
                    return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                                dot(p2,x2), dot(p3,x3) ) );
                }

                uniform float uTime;
                uniform float uFogNoiseScale;
                uniform vec3 uFogNearColor;
                uniform vec3 uFogFarColor;
                uniform float uFogDensity;
                
                varying vec3 vWorldPosition;
            `;

            // Prefix vertex shader to pass world position
            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `
                #include <common>
                varying vec3 vWorldPosition;
                `
            );

            shader.vertexShader = shader.vertexShader.replace(
                '#include <worldpos_vertex>',
                `
                #include <worldpos_vertex>
                vWorldPosition = (modelMatrix * vec4( transformed, 1.0 )).xyz;
                `
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `
                #include <common>
                ${noiseGLSL}
                `
            );

            // Replace standard fog fragment logic
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <fog_fragment>',
                `
                #ifdef USE_FOG
                    // Calculate basic distance fog factor (Exponential)
                    float fogDepth = length(vWorldPosition - cameraPosition);
                    
                    // Generate Noise
                    // Animate the lookup with uTime
                    vec3 noiseCoord = vWorldPosition * uFogNoiseScale + vec3(uTime * 0.1, uTime * 0.05, 0.0);
                    float noise = snoise(noiseCoord);
                    
                    // Modulate density
                    float density = uFogDensity * (1.0 + noise * 0.5);
                    float fogFactor = 1.0 - exp( - density * density * fogDepth * fogDepth );
                    fogFactor = clamp( fogFactor, 0.0, 1.0 );
                    
                    // Colors
                    // Mix between Near and Far based on fog factor itself
                    vec3 fogColor = mix(uFogNearColor, uFogFarColor, fogFactor);
                    
                    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
                #endif
                `
            );
        };
    }

    update(time) {
        // Update all materials that have been injected
        this.scene.traverse((obj) => {
            if (obj.material && obj.material.userData && obj.material.userData.shader) {
                const shader = obj.material.userData.shader;
                shader.uniforms.uTime.value = time * VibeConfig.atmosphere.fogSpeed;
                shader.uniforms.uFogNoiseScale.value = VibeConfig.atmosphere.fogNoiseScale;
                shader.uniforms.uFogDensity.value = VibeConfig.atmosphere.fogDensity;
                shader.uniforms.uFogNearColor.value.set(VibeConfig.atmosphere.fogNearColor);
                shader.uniforms.uFogFarColor.value.set(VibeConfig.atmosphere.fogFarColor);
            }
        });
    }
}
