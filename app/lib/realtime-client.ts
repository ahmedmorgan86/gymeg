'use client';

/**
 * Minimal Supabase Realtime client for broadcast messages only.
 *
 * Why this exists: the club dashboard must learn that there is new work while the
 * window is hidden (minimized Windows app, background tab) without polling on a
 * timer. The server already broadcasts a revision-only message to
 * `club:<tenant>:workspace` after every saved change; this client keeps one
 * WebSocket open per tab and reports the moment that message arrives.
 *
 * Deliberately not @supabase/supabase-js: we need one channel type, no auth
 * client, no postgres_changes and no storage, so a small Phoenix-protocol
 * implementation keeps the dashboard bundle light.
 */

export type RealtimeStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

export type BroadcastFrame =
  | {kind: 'reply'; ref: string; status: string; topic: string}
  | {kind: 'broadcast'; topic: string; event: string; payload: unknown}
  | {kind: 'other'};

/**
 * The message handed to a channel handler. The wrapper (type/event/payload) matches the
 * Supabase client shape so the workspace sync manager reads `payload.payload.revision`
 * unchanged; nothing else about the protocol leaks into app code.
 */
export type BroadcastMessage = {type: 'broadcast'; event: string; payload?: {revision?: unknown}};

export type BroadcastHandler = (message: BroadcastMessage) => void;

export interface RealtimeChannelLike {
  on(type: string, filter: {event?: string}, callback: BroadcastHandler): RealtimeChannelLike;
  subscribe(callback: (status: RealtimeStatus) => void): unknown;
  unsubscribe(): unknown;
}

export interface RealtimeClientLike {
  channel(topic: string, options?: unknown): RealtimeChannelLike;
}

/** `https://ref.supabase.co` + publishable key -> `wss://ref.supabase.co/realtime/v1/websocket?apikey=...&vsn=1.0.0` */
export function realtimeWebSocketUrl(baseUrl: string, apiKey: string): string {
  const url = new URL(baseUrl.trim());
  url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
  url.pathname = url.pathname.replace(/\/+$/, '') + '/realtime/v1/websocket';
  url.search = new URLSearchParams({apikey: apiKey, vsn: '1.0.0'}).toString();
  return url.toString();
}

export function joinFrame(topic: string, ref: string): string {
  return JSON.stringify({
    topic: 'realtime:' + topic,
    event: 'phx_join',
    payload: {config: {broadcast: {ack: false, self: false}, presence: {enabled: false}, postgres_changes: []}},
    ref,
  });
}

export function leaveFrame(topic: string, ref: string): string {
  return JSON.stringify({topic: 'realtime:' + topic, event: 'phx_leave', payload: {}, ref});
}

export function heartbeatFrame(ref: string): string {
  return JSON.stringify({topic: 'phoenix', event: 'heartbeat', payload: {}, ref});
}

export function parseRealtimeFrame(raw: string): BroadcastFrame {
  let frame: unknown;
  try {
    frame = JSON.parse(raw);
  } catch {
    return {kind: 'other'};
  }
  if (!frame || typeof frame !== 'object') return {kind: 'other'};
  const message = frame as {topic?: unknown; event?: unknown; payload?: unknown; ref?: unknown};
  const topic = typeof message.topic === 'string' ? message.topic : '';
  const event = typeof message.event === 'string' ? message.event : '';
  if (event === 'phx_reply') {
    const payload = (message.payload ?? {}) as {status?: unknown};
    return {kind: 'reply', ref: typeof message.ref === 'string' ? message.ref : '', status: typeof payload.status === 'string' ? payload.status : '', topic};
  }
  if (event === 'broadcast') {
    const payload = (message.payload ?? {}) as {event?: unknown; payload?: unknown};
    return {kind: 'broadcast', topic, event: typeof payload.event === 'string' ? payload.event : '', payload: payload.payload};
  }
  return {kind: 'other'};
}

/** Exponential backoff with jitter, capped at 30s, so a dropped socket never becomes a tight retry loop. */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30000, 500 * 2 ** Math.min(Math.max(attempt, 0), 6));
  return base + Math.floor(random() * 500);
}

type Channel = {
  topic: string;
  handlers: {event: string; callback: BroadcastHandler}[];
  statusCallback?: (status: RealtimeStatus) => void;
  joined: boolean;
};

const HEARTBEAT_MS = 25000;

/**
 * Creates one socket shared by every channel on this tab. Joins are replayed after a
 * reconnect, so a laptop sleeping or a network blip recovers without a page reload.
 */
export function createRealtimeClient(config: {url: string; key: string}): RealtimeClientLike {
  const channels = new Map<string, Channel>();
  const joinRefs = new Map<string, string>();
  let socket: WebSocket | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let reconnect: ReturnType<typeof setTimeout> | null = null;
  let attempts = 0;
  let ref = 0;
  let disposed = false;

  const nextRef = () => String(++ref);

  function report(channel: Channel, status: RealtimeStatus) {
    if (!channel.statusCallback) return;
    try {
      channel.statusCallback(status);
    } catch {}
  }

  function unref(timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>) {
    const handle = timer as unknown as {unref?: () => void};
    if (typeof handle.unref === 'function') handle.unref();
  }

  function clearHeartbeat() {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  }

  function scheduleReconnect() {
    if (disposed || reconnect || channels.size === 0) return;
    reconnect = setTimeout(() => {
      reconnect = null;
      open();
    }, reconnectDelay(attempts++));
    unref(reconnect);
  }

  function open() {
    if (disposed || typeof WebSocket === 'undefined' || channels.size === 0) return;
    let url: string;
    try {
      url = realtimeWebSocketUrl(config.url, config.key);
    } catch {
      for (const channel of channels.values()) report(channel, 'CHANNEL_ERROR');
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      for (const channel of channels.values()) report(channel, 'CHANNEL_ERROR');
      scheduleReconnect();
      return;
    }
    socket = ws;

    ws.onopen = () => {
      attempts = 0;
      for (const channel of channels.values()) {
        const joinRef = nextRef();
        joinRefs.set(channel.topic, joinRef);
        channel.joined = false;
        ws.send(joinFrame(channel.topic, joinRef));
      }
      clearHeartbeat();
      heartbeat = setInterval(() => {
        if (ws.readyState === 1) {
          try {
            ws.send(heartbeatFrame(nextRef()));
          } catch {}
        }
      }, HEARTBEAT_MS);
      unref(heartbeat);
    };

    ws.onmessage = (event: MessageEvent) => {
      const frame = parseRealtimeFrame(typeof event.data === 'string' ? event.data : '');
      if (frame.kind === 'reply') {
        const channel = [...channels.values()].find(item => joinRefs.get(item.topic) === frame.ref);
        if (!channel) return;
        if (frame.status === 'ok') {
          channel.joined = true;
          report(channel, 'SUBSCRIBED');
        } else {
          channel.joined = false;
          report(channel, 'CHANNEL_ERROR');
        }
        return;
      }
      if (frame.kind === 'broadcast') {
        const channel = channels.get(frame.topic.replace(/^realtime:/, ''));
        if (!channel) return;
        for (const handler of channel.handlers) {
          if (handler.event !== frame.event) continue;
          try {
            handler.callback({type: 'broadcast', event: frame.event, payload: frame.payload as {revision?: unknown} | undefined});
          } catch {}
        }
      }
    };

    const drop = (status: RealtimeStatus) => {
      clearHeartbeat();
      if (socket === ws) socket = null;
      for (const channel of channels.values()) {
        channel.joined = false;
        report(channel, status);
      }
      scheduleReconnect();
    };

    ws.onclose = () => drop('CLOSED');
    ws.onerror = () => drop('CHANNEL_ERROR');
  }

  function send(frame: string) {
    if (!socket || socket.readyState !== 1) return;
    try {
      socket.send(frame);
    } catch {}
  }

  function closeIfIdle() {
    if (channels.size > 0) return;
    disposed = true;
    clearHeartbeat();
    if (reconnect) clearTimeout(reconnect);
    reconnect = null;
    const ws = socket;
    socket = null;
    try {
      ws?.close();
    } catch {}
  }

  return {
    channel(topic: string): RealtimeChannelLike {
      disposed = false;
      let channel = channels.get(topic);
      if (!channel) {
        channel = {topic, handlers: [], joined: false};
        channels.set(topic, channel);
        if (socket && socket.readyState === 1) {
          const joinRef = nextRef();
          joinRefs.set(topic, joinRef);
          send(joinFrame(topic, joinRef));
        } else {
          open();
        }
      }
      const self = channel;
      return {
        on(_type: string, filter: {event?: string}, callback: BroadcastHandler) {
          if (filter?.event) self.handlers.push({event: filter.event, callback});
          return this;
        },
        subscribe(callback: (status: RealtimeStatus) => void) {
          self.statusCallback = callback;
          if (self.joined) callback('SUBSCRIBED');
          return this;
        },
        unsubscribe() {
          self.statusCallback = undefined;
          self.handlers = [];
          channels.delete(self.topic);
          send(leaveFrame(self.topic, nextRef()));
          closeIfIdle();
          return this;
        },
      };
    },
  };
}

let shared: RealtimeClientLike | null | undefined;

/**
 * The tab's realtime client, or null when the deployment has no public Realtime
 * configuration (then the dashboard keeps its revision poll as the only path).
 */
export function browserRealtimeClient(): RealtimeClientLike | null {
  if (shared !== undefined) return shared;
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  shared = url && key ? createRealtimeClient({url, key}) : null;
  return shared;
}
