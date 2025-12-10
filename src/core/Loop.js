import * as THREE from 'three';

/**
 * Loop: Manages the animation frame and time.
 */
export class Loop {
    constructor(world) {
        this.world = world;
        this.clock = new THREE.Clock();
        this.isRunning = false;

        // Use a bound function to preserve 'this' context
        this.update = this.update.bind(this);
    }

    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            this.clock.start();
            this.world.renderer.setAnimationLoop(this.update);
        }
    }

    stop() {
        this.isRunning = false;
        this.world.renderer.setAnimationLoop(null);
    }

    update() {
        if (!this.isRunning) return;

        const delta = this.clock.getDelta();
        const elapsedTime = this.clock.getElapsedTime();

        // Update World Logic
        if (this.world.update) {
            this.world.update(delta, elapsedTime);
        }

        // Render Frame
        this.world.render();
    }
}
