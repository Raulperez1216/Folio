import './style.css';
import { WorldManager } from './core/WorldManager.js';

// Entry Point
document.addEventListener('DOMContentLoaded', () => {
    const appContainer = document.querySelector('#app');

    // Initialize the 3D World
    const world = new WorldManager(appContainer);
    world.start();
});
