import { isRecord, type RoomMove, type RoomPlayer } from "@/lib/rooms/types";
import { getSupabaseBrowserClient } from "./client";

/**
 * Room transport. No 'use server' here — this is safe to import from Client
 * Components. API routes also use it (server-side) for best-effort broadcasts;
 * all browser globals are guarded so that remains safe.
 */

export type RoomChannelMessage = {
  kind: "state" | "move" | "presence";
  senderId: string;
  state?: unknown;
  version?: number;
  move?: RoomMove;
  players?: RoomPlayer[];
  text?: string;
};

export interface RoomChannel {
  send: (message: RoomChannelMessage) => Promise<void>;
  unsubscribe: () => Promise<void>;
  transport: "supabase" | "local";
}

function asMessage(value: unknown): RoomChannelMessage | null {
  if (!isRecord(value)) return null;
  if (value.kind !== "state" && value.kind !== "move" && value.kind !== "presence") return null;
  if (typeof value.senderId !== "string") return null;
  return value as unknown as RoomChannelMessage;
}

export function subscribeToRoom(
  code: string,
  onMessage: (message: RoomChannelMessage) => void,
): RoomChannel {
  const supabase = getSupabaseBrowserClient();

  if (supabase) {
    const channel = supabase.channel(`room:${code}`, { config: { broadcast: { self: false } } });
    channel.on<RoomChannelMessage>("broadcast", { event: "room_event" }, ({ payload }) => {
      const message = asMessage(payload);
      if (message) onMessage(message);
    });

    // Wait for the channel to join before sending; a send on an unjoined
    // channel is dropped by Realtime.
    const ready = new Promise<void>((resolve) => {
      channel.subscribe((status) => {
        if (
          status === "SUBSCRIBED" ||
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) resolve();
      });
    });

    return {
      transport: "supabase",
      send: async (message) => {
        await ready;
        const status = await channel.send({
          type: "broadcast",
          event: "room_event",
          payload: message,
        });
        if (status === "error" || status === "timed out") {
          throw new Error(`Room broadcast failed: ${status}`);
        }
      },
      unsubscribe: async () => {
        await supabase.removeChannel(channel);
      },
    };
  }

  // No Supabase: BroadcastChannel connects tabs in this browser, and the
  // storage key acts as a durable relay for the same origin.
  const storageKey = `shufflex:room:${code}`;
  let relay: BroadcastChannel | null = null;

  const deliver = (value: unknown): void => {
    let parsed: unknown = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value) as unknown;
      } catch {
        return;
      }
    }
    const message = asMessage(parsed);
    if (message) onMessage(message);
  };

  if (typeof BroadcastChannel !== "undefined") {
    relay = new BroadcastChannel(`shufflex:${code}`);
    relay.onmessage = (event: MessageEvent<unknown>) => deliver(event.data);
  }

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== storageKey || !event.newValue) return;
    deliver(event.newValue);
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);

  return {
    transport: "local",
    send: async (message) => {
      try {
        relay?.postMessage(message);
      } catch {
        // Channel may have been closed by a concurrent unsubscribe.
      }
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(message));
        } catch {
          // Storage can be disabled; BroadcastChannel still works.
        }
      }
    },
    unsubscribe: async () => {
      if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      if (relay) {
        relay.onmessage = null;
        relay.close();
        relay = null;
      }
    },
  };
}
