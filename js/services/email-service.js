/**
 * Email Service - Ultra-Premium Implementation
 */
import { CONFIG } from '../config.js';

class EmailService {
    constructor() {
        this.config = CONFIG.EMAILJS;
        this.adminEmail = 'jlgarcia198909@gmail.com';
    }

    /**
     * Envía correo de notificación al admin.
     * Estrategia:
     *   1. Proxy del backend (/api/send-email) - seguro para producción
     *   2. SDK EmailJS del navegador            - fallback si EmailJS bloquea non-browser
     *
     * Variables requeridas en el template de EmailJS:
     *   {{from_name}}, {{from_email}}, {{phone}}, {{message}}
     *
     * @param {Object} data - { name, email, phone, message }
     */
    async sendEmails(data) {
        const templateParams = {
            from_name: data.name,
            from_email: data.email,
            phone: data.phone || 'N/A',
            message: data.message,
            to_email: this.adminEmail
        };

        // Intento 1: Proxy del backend
        try {
            const res = await fetch('/api/send-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(templateParams)
            });

            if (res.ok) {
                console.log('[EmailService] Correo enviado vía proxy backend.');
                return true;
            }

            const errBody = await res.json().catch(() => ({ raw: res.status }));
            console.warn('[EmailService] Proxy backend falló - intentando SDK...', errBody);
        } catch (fetchErr) {
            console.warn('[EmailService] No se pudo alcanzar el proxy:', fetchErr.message);
        }

        // Intento 2: SDK de EmailJS (llamada desde el navegador, siempre permitida)
        if (typeof emailjs !== 'undefined' && this.config.PUBLIC_KEY && !this.config.PUBLIC_KEY.includes('TU_')) {
            try {
                await emailjs.send(
                    this.config.SERVICE_ID,
                    this.config.TEMPLATE_ID,
                    templateParams,
                    this.config.PUBLIC_KEY
                );
                console.log('[EmailService] Correo enviado vía SDK.');
                return true;
            } catch (sdkErr) {
                console.error('[EmailService] SDK falló:', sdkErr);
                throw sdkErr;
            }
        }

        throw new Error('No hay mecanismo disponible para enviar el correo. Revisa las credenciales de EmailJS.');
    }
}

export const emailService = new EmailService();
