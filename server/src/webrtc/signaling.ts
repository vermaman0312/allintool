import type { RtcSignal } from "../../../src/games/name-sudoku/shared/events";
import { isObject } from "../utils/validate";

const MAX_SIGNAL_BYTES = 20_000;

/**
 * Checks a WebRTC signaling message (SDP offer/answer or ICE candidate)
 * before it is relayed to another player in the same room. The server only
 * forwards it — game decisions never travel peer-to-peer.
 */
export function parseSignal(raw: unknown): RtcSignal | null {
  if (!isObject(raw) || typeof raw.peerId !== "string" || !isObject(raw.data)) return null;
  const data = raw.data;
  if (data.type !== "description" && data.type !== "candidate") return null;
  if (data.type === "description" && !isObject(data.description)) return null;
  try {
    if (JSON.stringify(data).length > MAX_SIGNAL_BYTES) return null;
  } catch {
    return null;
  }
  return raw as unknown as RtcSignal;
}
