import { createMessage } from "./commmon.js";

export const managerMessages = {
    click: createMessage("/click", "GET"),
    status: createMessage("/status", "GET"),
    restart: createMessage("/restart", "POST"),
    registerClient: createMessage("/registerclient", "POST"),
    listDevices: createMessage("/devices", "GET"),
    deviceReadings: createMessage("/devices/:deviceid/readings", "GET"),
    listSimulations: createMessage("/simulations", "GET"),
    startSimulation: createMessage("/simulations", "POST"),
    stopSimulation: createMessage("/simulations/:id", "DELETE"),
};
