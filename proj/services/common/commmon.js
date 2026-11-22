/**
 * @typedef {object} BaseMessage
 * @property {string} path - Route without the /api prefix.
 * @property {"GET" | "POST" | "PATCH" | "DELETE"} method
 */

/**
 * @param {BaseMessage["path"]} path
 * @param {BaseMessage["method"]} method
 * @returns {BaseMessage}
 */
export function createMessage(path, method) {
    return { path, method };
}

function messageUrl(root, message) {
    return `/${root}${message.path}`;
}

export async function request(root, message) {
    const response = await fetch(messageUrl(root, message), {
        method: message.method,
    });

    if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
    }

    return response.status === 204 ? null : response.json();
}

export function registerHandler(root, app, message, handler) {
    app[message.method.toLowerCase()](messageUrl(root, message), handler);
}

export const CLICK = createMessage("/click", "GET");
