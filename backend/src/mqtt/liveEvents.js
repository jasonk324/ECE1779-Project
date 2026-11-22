// Forwards ingester events to WebSocket clients. Each manager replica subscribes only to the
// event topics of users that currently have a WebSocket open on that replica, so live updates
// work no matter which replica a user's browser is connected to.
import mqtt from "mqtt";
import { userEventsTopic } from "./mqtt.js";

const EVENTS_TOPIC_PATTERN = /^events\/users\/([1-9]\d*)$/;

export function createLiveEvents({ mqttUrl, broadcastToUser }) {
  if (!mqttUrl) {
    console.warn("MQTT_URL is not configured; live telemetry events are disabled");
    return { addUser() {}, removeUser() {}, close: async () => {} };
  }

  const client = mqtt.connect(mqttUrl, { protocolVersion: 5 });
  const socketsPerUser = new Map();

  client.on("error", (error) => console.error("Live events MQTT error:", error.message));
  client.on("message", (topic, payload) => {
    const match = EVENTS_TOPIC_PATTERN.exec(topic);
    if (!match) return;
    try {
      broadcastToUser(Number(match[1]), JSON.parse(payload.toString()));
    } catch (error) {
      console.error("Invalid live event:", error.message);
    }
  });

  return {
    addUser(userId) {
      const count = socketsPerUser.get(userId) || 0;
      socketsPerUser.set(userId, count + 1);
      if (count === 0) {
        client.subscribe(userEventsTopic(userId), { qos: 0 }, (error) => {
          if (error) console.error("Live events subscribe failed:", error.message);
        });
      }
    },
    removeUser(userId) {
      const count = (socketsPerUser.get(userId) || 1) - 1;
      if (count > 0) {
        socketsPerUser.set(userId, count);
        return;
      }
      socketsPerUser.delete(userId);
      client.unsubscribe(userEventsTopic(userId));
    },
    close: () => client.endAsync(true),
  };
}
