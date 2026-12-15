// Game server settings, read from environment variables.

type IceServer = { urls: string | string[]; username?: string; credential?: string };

function iceServers(): IceServer[] {
  if (process.env.ICE_SERVERS) {
    try {
      const parsed = JSON.parse(process.env.ICE_SERVERS) as IceServer[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      console.warn("[config] ICE_SERVERS is not valid JSON; using defaults");
    }
  }
  const servers: IceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  // A TURN relay lets players behind strict NATs still connect peer-to-peer.
  if (process.env.TURN_URL) {
    servers.push({
      urls: process.env.TURN_URL.split(","),
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
}

export interface Config {
  port: number;
  host: string;
  corsOrigins: string[] | true;
  iceServers: IceServer[];
  hostGraceMs: number;
  emptyRoomTtlMs: number;
  sweepIntervalMs: number;
}

export const config: Config = {
  port: Number(process.env.GAME_SERVER_PORT ?? 4001),
  /** 0.0.0.0 so phones on the same network can connect during development. */
  host: process.env.GAME_SERVER_HOST ?? "0.0.0.0",
  /** Comma-separated allowed origins; unset = allow any origin. */
  corsOrigins: process.env.GAME_CORS_ORIGINS
    ? process.env.GAME_CORS_ORIGINS.split(",").map((o) => o.trim())
    : true,
  iceServers: iceServers(),
  /** A disconnected host keeps the role this long before it passes on. */
  hostGraceMs: 30_000,
  /** Rooms with nobody connected are deleted after this long. */
  emptyRoomTtlMs: 15 * 60_000,
  sweepIntervalMs: 60_000,
};
