/**
 * Browser configuration: validation rules and placeholders only.
 * Never put a credential here: every visitor downloads this file.
 */
export const CONFIG = {
    AIRTABLE: {
        TABLE_ID: "TU_TABLE_ID"
    },
    EMAILJS: {
        PUBLIC_KEY: "TU_EMAILJS_PUBLIC_KEY",
        SERVICE_ID: "TU_EMAILJS_SERVICE_ID",
        TEMPLATE_ID: "TU_EMAILJS_TEMPLATE_ID"
    },
    VALIDATION: {
        NAME_REGEX: /^[A-Za-zÀ-ÿñÑ\s]{2,80}$/,
        EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
        PHONE_REGEX: /^\d{7,15}$/,
        MAX_MESSAGE_LENGTH: 500
    }
};
