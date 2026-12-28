/**
 * Punto de entrada principal de la aplicación.
 * Orquestador de los módulos de navegación y efectos visuales.
 * Encargado de inicializar la lógica una vez que el DOM está listo.
 */

import { ComponentLoader } from './component-loader.js';
import { Navigation } from './navigation.js';
import { ScrollEffect } from './scrollEffect.js';
import { CVGenerator } from './cv-generator.js';
import { ContactForm } from './contact.js';

/**
 * Main initialization once the document has loaded.
 */
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Load the shared components (DRY)
    await ComponentLoader.loadAll();

    // 2. Initialize the feature modules
    const nav = new Navigation();
    const scroll = new ScrollEffect('.reveal-on-scroll');
    const cv = new CVGenerator();
    const contact = new ContactForm('contact-form');
});
