import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createClayMaterial } from './MaterialFactory.js';

/**
 * Player - The "Clay Sprite" character with Stumpy Legs & Snappy Physics
 * 
 * Physics: Quake/Source-style movement (Air control, friction, acceleration)
 * Visuals: Teardrop body, floating arms, stumpy walking legs.
 */
export class Player {
    constructor(scene, atmosphere, camera, renderer, terrain = null) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.atmosphere = atmosphere;
        this.terrain = terrain;

        // Physics Constants (Quake-like)
        this.CONSTANTS = {
            MAX_SPEED: 20.0,
            ACCEL: 10.0,      // Ground acceleration
            AIR_ACCEL: 2.0,   // Low air control
            FRICTION: 6.0,    // High friction for snappy stops
            STOP_SPEED: 5.0,  // Snap to zero below this
            GRAVITY: 60.0,    // Snappy falling
            JUMP_FORCE: 25.0,
            GROUND_OFFSET: 0.8 // Height from origin to feet
        };

        // State
        this.position = new THREE.Vector3(0, 5, 8);
        this.prevPosition = new THREE.Vector3().copy(this.position); // For camera follow
        this.velocity = new THREE.Vector3();
        this.wishDir = new THREE.Vector3();
        this.isGrounded = false;

        // Raycasting
        this.raycaster = new THREE.Raycaster();
        this.downVector = new THREE.Vector3(0, -1, 0);

        // Animation State
        this.squashStretch = 1.0;
        this.targetSquash = 1.0;
        this.walkCycle = 0;

        // Input
        this.keys = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            jump: false
        };

        // Create Mesh with Legs
        this.mesh = this.createSpriteMesh();
        this.mesh.position.copy(this.position);
        this.scene.add(this.mesh);

        // Setup
        this.setupCamera();
        this.setupInputListeners();
    }

    /**
     * Creates the Clay Sprite with stumpy legs
     */
    createSpriteMesh() {
        const group = new THREE.Group();

        // Colors & Materials (Cute Aesthetic - Pink/Cream to stand out against Green)
        const bodyColor = '#FF9EAA'; // Pastel Pink
        const legColor = '#FFF0D4';  // Cream/Vanilla
        const eyeColor = '#2A2A2A';  // Soft Black

        const bodyMat = createClayMaterial(bodyColor, this.atmosphere);
        const legMat = createClayMaterial(legColor, this.atmosphere);
        const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
        const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

        // === BODY: Teardrop ===
        const bodyGeo = new THREE.SphereGeometry(0.5, 24, 24);
        const positions = bodyGeo.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const y = positions.getY(i);
            const x = positions.getX(i);
            const z = positions.getZ(i);
            // Teardrop shape (wider bottom)
            const t = (y + 0.5);
            const widthScale = 1.3 - t * 0.5; // Slightly fatter top than before
            positions.setX(i, x * widthScale);
            positions.setZ(i, z * widthScale);
            positions.setY(i, y * 0.85);
        }
        bodyGeo.computeVertexNormals();

        this.bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        this.bodyMesh.position.y = 0.6;
        this.bodyMesh.castShadow = true;
        group.add(this.bodyMesh);

        // === EYES (Attached to face) ===
        const eyeGeo = new THREE.SphereGeometry(0.09, 12, 12);

        // Left Eye
        const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
        leftEye.position.set(-0.2, 0.15, 0.42); // Lowered Y, pushed Z to surface
        leftEye.rotation.x = -0.2; // Tilt up slightly
        this.bodyMesh.add(leftEye);

        // Left Eye Shine (Cute)
        const shineGeo = new THREE.SphereGeometry(0.03, 8, 8);
        const leftShine = new THREE.Mesh(shineGeo, shineMat);
        leftShine.position.set(0.04, 0.04, 0.08);
        leftEye.add(leftShine);

        // Right Eye
        const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
        rightEye.position.set(0.2, 0.15, 0.42);
        rightEye.rotation.x = -0.2;
        this.bodyMesh.add(rightEye);

        // Right Eye Shine
        const rightShine = new THREE.Mesh(shineGeo, shineMat);
        rightShine.position.set(0.04, 0.04, 0.08);
        rightEye.add(rightShine);

        // === ARMS (Cream) ===
        const armGeo = new THREE.SphereGeometry(0.12, 12, 12);
        armGeo.scale(1.2, 0.8, 1.0);
        this.leftArm = new THREE.Mesh(armGeo, legMat); // Cream arms
        this.leftArm.castShadow = true;
        group.add(this.leftArm);
        this.rightArm = new THREE.Mesh(armGeo, legMat); // Cream arms
        this.rightArm.castShadow = true;
        group.add(this.rightArm);

        // === LEGS (Cream & Stumpy) ===
        const legGeo = new THREE.CapsuleGeometry(0.12, 0.2, 4, 8);

        this.leftLeg = new THREE.Mesh(legGeo, legMat);
        this.leftLeg.position.set(-0.2, 0.22, 0);
        this.leftLeg.castShadow = true;
        group.add(this.leftLeg);

        this.rightLeg = new THREE.Mesh(legGeo, legMat);
        this.rightLeg.position.set(0.2, 0.22, 0);
        this.rightLeg.castShadow = true;
        group.add(this.rightLeg);

        return group;
    }

    setupCamera() {
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.1; // Smooth camera
        this.controls.minDistance = 5;
        this.controls.maxDistance = 20;
        this.controls.maxPolarAngle = Math.PI * 0.6; // Don't go below ground

        // Custom Mouse Controls
        // Left: PAN (Was Rotate)
        // Right: ROTATE (Was Pan)
        this.controls.mouseButtons = {
            LEFT: THREE.MOUSE.PAN,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE
        };

        this.controls.target.copy(this.position);
    }

    setupInputListeners() {
        // Use a Set for cleaner input tracking? Standard boolean is faster.
        window.addEventListener('keydown', (e) => {
            switch (e.code) {
                case 'KeyW': this.keys.forward = true; break;
                case 'KeyS': this.keys.backward = true; break;
                case 'KeyA': this.keys.left = true; break;
                case 'KeyD': this.keys.right = true; break;
                case 'Space': this.keys.jump = true; break;
            }
        });
        window.addEventListener('keyup', (e) => {
            switch (e.code) {
                case 'KeyW': this.keys.forward = false; break;
                case 'KeyS': this.keys.backward = false; break;
                case 'KeyA': this.keys.left = false; break;
                case 'KeyD': this.keys.right = false; break;
                case 'Space': this.keys.jump = false; break;
            }
        });
    }

    // === PHYSICS ENGINE (Quake Style) ===

    /**
     * Applies friction to velocity (Ground only)
     */
    applyFriction(delta) {
        let speed = this.velocity.length();
        if (speed < 0.1) return;

        let control = (speed < this.CONSTANTS.STOP_SPEED) ? this.CONSTANTS.STOP_SPEED : speed;
        let drop = control * this.CONSTANTS.FRICTION * delta;

        let newSpeed = speed - drop;
        if (newSpeed < 0) newSpeed = 0;
        if (newSpeed > 0) newSpeed /= speed;

        this.velocity.multiplyScalar(newSpeed);
    }

    /**
     * Accelerates into wishDir without exceeding limits
     */
    accelerate(wishDir, wishSpeed, accel, delta) {
        let currentSpeed = this.velocity.dot(wishDir);
        let addSpeed = wishSpeed - currentSpeed;

        if (addSpeed <= 0) return;

        let accelSpeed = accel * wishSpeed * delta;
        if (accelSpeed > addSpeed) accelSpeed = addSpeed;

        this.velocity.x += accelSpeed * wishDir.x;
        this.velocity.z += accelSpeed * wishDir.z;
    }

    update(delta, elapsedTime) {
        // Safety cap on crazy delta
        delta = Math.min(delta, 0.1);

        // 1. Determine Wish Direction based on Camera
        const camDir = new THREE.Vector3();
        this.camera.getWorldDirection(camDir);
        camDir.y = 0; camDir.normalize();
        const camRight = new THREE.Vector3(-camDir.z, 0, camDir.x);

        this.wishDir.set(0, 0, 0);
        if (this.keys.forward) this.wishDir.add(camDir);
        if (this.keys.backward) this.wishDir.sub(camDir);

        // FIXED: Left subtracts Camera Right (moves left relative to cam)
        if (this.keys.left) this.wishDir.sub(camRight);
        if (this.keys.right) this.wishDir.add(camRight);

        this.wishDir.normalize();

        // 2. Physics Update
        if (this.isGrounded) {
            this.applyFriction(delta);
            this.accelerate(this.wishDir, this.CONSTANTS.MAX_SPEED, this.CONSTANTS.ACCEL, delta);

            // Jump (Instant Impulse)
            if (this.keys.jump) {
                this.velocity.y = this.CONSTANTS.JUMP_FORCE;
                this.isGrounded = false;
                this.targetSquash = 1.3; // Stretch on jump
            }
        } else {
            // Air Move
            this.accelerate(this.wishDir, this.CONSTANTS.MAX_SPEED, this.CONSTANTS.AIR_ACCEL, delta);
            this.velocity.y -= this.CONSTANTS.GRAVITY * delta;
        }

        // 3. Apply Velocity
        this.position.add(this.velocity.clone().multiplyScalar(delta));

        // 4. Ground Collision & Landing
        this.checkGroundCollision(delta);

        // 5. Visual Updates (Squash & Legs)
        this.updateVisuals(delta, elapsedTime);

        // 6. Camera Follow (ROBUST: Manual Translation)
        const playerDelta = this.position.clone().sub(this.prevPosition);
        if (playerDelta.lengthSq() > 0) {
            // Move camera AND target by the same amount to preserve relative offset
            this.camera.position.add(playerDelta);
            this.controls.target.add(playerDelta);
        }
        this.prevPosition.copy(this.position);

        this.controls.update();
    }

    checkGroundCollision(delta) {
        if (!this.terrain) return;

        const rayOrigin = this.position.clone();
        rayOrigin.y += 2.0;
        this.raycaster.set(rayOrigin, this.downVector);

        const intersects = this.raycaster.intersectObject(this.terrain);

        if (intersects.length > 0) {
            const groundHeight = intersects[0].point.y;
            // Check if we are close enough to be grounded
            const distToGround = this.position.y - groundHeight;

            // Landing tolerance
            if (this.velocity.y <= 0 && distToGround < 0.2) {
                this.position.y = groundHeight;
                this.velocity.y = 0;

                if (!this.isGrounded) {
                    this.isGrounded = true;
                    this.targetSquash = 0.7; // Squash on impact
                }
            } else if (distToGround < -0.1) {
                // Tunneled through ground? Snap up.
                this.position.y = groundHeight;
                this.velocity.y = 0;
                this.isGrounded = true;
            } else {
                // In air
                // Don't set isGrounded false here if we just jumped, logic handled in jump
                if (distToGround > 0.5) this.isGrounded = false;
            }
        } else {
            this.isGrounded = false;
        }
    }

    updateVisuals(delta, elapsedTime) {
        this.mesh.position.copy(this.position);

        // Squash/Stretch Animation
        this.squashStretch = THREE.MathUtils.lerp(this.squashStretch, this.targetSquash, delta * 15);
        // Relax to 1.0
        this.targetSquash = THREE.MathUtils.lerp(this.targetSquash, 1.0, delta * 5);

        const sx = 1 / Math.sqrt(this.squashStretch);
        this.bodyMesh.scale.set(sx, this.squashStretch, sx);

        // Leg Animation (Walk Cycle)
        const speed = new THREE.Vector2(this.velocity.x, this.velocity.z).length();

        if (this.isGrounded && speed > 0.5) {
            this.walkCycle += speed * delta * 2.0; // Speed-dependent cycle

            // Simple sin wave steps
            const legAmp = 0.3;
            // const legFreq = 2.0; // Already in cycle

            this.leftLeg.position.y = 0.22 + Math.max(0, Math.sin(this.walkCycle) * legAmp);
            this.leftLeg.position.z = Math.cos(this.walkCycle) * 0.2;

            this.rightLeg.position.y = 0.22 + Math.max(0, Math.sin(this.walkCycle + Math.PI) * legAmp);
            this.rightLeg.position.z = Math.cos(this.walkCycle + Math.PI) * 0.2;

            // Tilt body into run
            this.mesh.rotation.z = -this.velocity.x * 0.02;
            this.mesh.rotation.x = this.velocity.z * 0.02;
        } else {
            // Stand still
            this.leftLeg.position.lerp(new THREE.Vector3(-0.2, 0.22, 0), delta * 10);
            this.rightLeg.position.lerp(new THREE.Vector3(0.2, 0.22, 0), delta * 10);
            this.mesh.rotation.set(0, 0, 0);
        }

        // Arms (Floating) - Adjusted for lower body (0.6)
        const floatY = Math.sin(elapsedTime * 2) * 0.05;
        this.leftArm.position.y = 0.4 + floatY; // Lowered from 0.5
        this.rightArm.position.y = 0.4 + floatY * 0.9;

        // Face direction logic
        const angle = Math.atan2(this.wishDir.x, this.wishDir.z);
        if (this.wishDir.lengthSq() > 0.1) {
            this.bodyMesh.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
        }
    }
}
