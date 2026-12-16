"use client";

import { useMemo } from "react";
import { Crown, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  COLOR_STYLE,
  getTokenGridCoord,
  HOME_STRETCH_COORDS,
  OUTER_TRACK_COORDS,
  STAR_TRACK_INDICES,
  START_TRACK_COLOR,
  YARD_SLOT_COORDS,
} from "../engine/ludo-board";
import type { LudoColor, LudoGameState } from "../engine/ludo-types";

const YARD_AREAS: { color: LudoColor; r: number; c: number }[] = [
  { color: "red", r: 0, c: 0 },
  { color: "green", r: 0, c: 9 },
  { color: "yellow", r: 9, c: 9 },
  { color: "blue", r: 9, c: 0 },
];

interface RenderedToken {
  key: string;
  playerId: string;
  color: LudoColor;
  tokenIndex: number;
  progress: number;
  row: number;
  col: number;
  playable: boolean;
}

const CLUSTER_OFFSETS: readonly [number, number][] = [
  [-0.16, -0.16],
  [0.16, -0.16],
  [-0.16, 0.16],
  [0.16, 0.16],
  [0, 0],
];

export function LudoBoard({
  state,
  canControlTurn,
  onMoveToken,
}: {
  state: LudoGameState;
  canControlTurn: boolean;
  onMoveToken: (tokenIndex: number) => void;
}) {
  const activePlayer = state.players[state.turnIndex];
  const canPickToken = canControlTurn && state.phase === "playing" && !state.canRoll;

  const tokens = useMemo(() => {
    const raw: RenderedToken[] = [];
    for (const player of state.players) {
      for (let t = 0; t < player.tokens.length; t++) {
        const progress = player.tokens[t];
        const [row, col] = getTokenGridCoord(player.color, progress, t);
        const playable =
          canPickToken && activePlayer?.id === player.id && state.validMoves.includes(t);
        raw.push({
          key: `${player.color}-${t}`,
          playerId: player.id,
          color: player.color,
          tokenIndex: t,
          progress,
          row,
          col,
          playable,
        });
      }
    }

    // Group tokens sharing almost the same coordinate so stacked pieces fan neatly.
    const groups = new Map<string, RenderedToken[]>();
    for (const tok of raw) {
      const cellKey = `${tok.row.toFixed(2)},${tok.col.toFixed(2)}`;
      const list = groups.get(cellKey);
      if (list) list.push(tok);
      else groups.set(cellKey, [tok]);
    }

    const positioned: (RenderedToken & { scale: number; dx: number; dy: number })[] = [];
    for (const group of groups.values()) {
      if (group.length === 1) {
        positioned.push({ ...group[0], scale: 1, dx: 0, dy: 0 });
      } else {
        const scale = group.length === 2 ? 0.8 : 0.72;
        group.forEach((tok, idx) => {
          const [dx, dy] = CLUSTER_OFFSETS[idx % CLUSTER_OFFSETS.length];
          positioned.push({ ...tok, scale, dx, dy });
        });
      }
    }
    return positioned;
  }, [state.players, state.validMoves, canPickToken, activePlayer?.id]);

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px] select-none overflow-hidden rounded-3xl border-2 border-sidebar-border bg-white shadow-lg">
      {/* 15x15 classic Ludo SVG backdrop */}
      <svg viewBox="0 0 15 15" className="h-full w-full" aria-hidden>
        <rect x={0} y={0} width={15} height={15} fill="#ffffff" />

        {/* Outer track squares */}
        {OUTER_TRACK_COORDS.map(([r, c], idx) => {
          const startColor = START_TRACK_COLOR[idx];
          const fill = startColor ? COLOR_STYLE[startColor].fill : "#f8fafc";
          return (
            <g key={`track-${idx}`}>
              <rect
                x={c}
                y={r}
                width={1}
                height={1}
                fill={fill}
                stroke="#cbd5e1"
                strokeWidth={0.04}
              />
            </g>
          );
        })}

        {/* Colored home stretch columns (indices 0..4) */}
        {(Object.keys(HOME_STRETCH_COORDS) as LudoColor[]).map((color) =>
          HOME_STRETCH_COORDS[color].slice(0, 5).map(([r, c], idx) => (
            <rect
              key={`home-${color}-${idx}`}
              x={c}
              y={r}
              width={1}
              height={1}
              fill={COLOR_STYLE[color].fill}
              fillOpacity={0.85}
              stroke="#cbd5e1"
              strokeWidth={0.04}
            />
          )),
        )}

        {/* 4 Corner Yards */}
        {YARD_AREAS.map(({ color, r, c }) => {
          const st = COLOR_STYLE[color];
          return (
            <g key={`yard-${color}`}>
              <rect x={c} y={r} width={6} height={6} fill={st.fill} stroke="#94a3b8" strokeWidth={0.05} />
              <rect
                x={c + 0.75}
                y={r + 0.75}
                width={4.5}
                height={4.5}
                rx={0.55}
                fill="#ffffff"
                stroke={st.border}
                strokeWidth={0.06}
              />
              {YARD_SLOT_COORDS[color].map(([sr, sc], sIdx) => (
                <circle
                  key={`pad-${color}-${sIdx}`}
                  cx={sc + 0.5}
                  cy={sr + 0.5}
                  r={0.52}
                  fill={st.soft}
                  stroke={st.fill}
                  strokeWidth={0.08}
                />
              ))}
            </g>
          );
        })}

        {/* Center 3x3 Home Goal triangles */}
        <g>
          <polygon points="6,6 7.5,7.5 6,9" fill={COLOR_STYLE.red.fill} stroke="#ffffff" strokeWidth={0.06} />
          <polygon points="6,6 9,6 7.5,7.5" fill={COLOR_STYLE.green.fill} stroke="#ffffff" strokeWidth={0.06} />
          <polygon points="9,6 9,9 7.5,7.5" fill={COLOR_STYLE.yellow.fill} stroke="#ffffff" strokeWidth={0.06} />
          <polygon points="6,9 9,9 7.5,7.5" fill={COLOR_STYLE.blue.fill} stroke="#ffffff" strokeWidth={0.06} />
          <circle cx={7.5} cy={7.5} r={0.55} fill="#ffffff" fillOpacity={0.92} />
        </g>
      </svg>

      {/* Center crown */}
      <div
        className="pointer-events-none absolute flex items-center justify-center"
        style={{ left: "46.5%", top: "46.5%", width: "7%", height: "7%" }}
      >
        <Crown className="size-4 text-slate-700" aria-hidden />
      </div>

      {/* Star icons on safe outer tiles */}
      {[...STAR_TRACK_INDICES].map((idx) => {
        const [r, c] = OUTER_TRACK_COORDS[idx];
        return (
          <div
            key={`star-${idx}`}
            className="pointer-events-none absolute flex items-center justify-center"
            style={{
              left: `${(c / 15) * 100}%`,
              top: `${(r / 15) * 100}%`,
              width: `${100 / 15}%`,
              height: `${100 / 15}%`,
            }}
          >
            <Star className="size-3.5 fill-slate-300 text-slate-400 sm:size-4" aria-hidden />
          </div>
        );
      })}

      {/* Start square markers */}
      {([0, 13, 26, 39] as const).map((idx) => {
        const [r, c] = OUTER_TRACK_COORDS[idx];
        return (
          <div
            key={`start-star-${idx}`}
            className="pointer-events-none absolute flex items-center justify-center"
            style={{
              left: `${(c / 15) * 100}%`,
              top: `${(r / 15) * 100}%`,
              width: `${100 / 15}%`,
              height: `${100 / 15}%`,
            }}
          >
            <Star className="size-3.5 fill-white/40 text-white sm:size-4" aria-hidden />
          </div>
        );
      })}

      {/* Animated Interactive Tokens */}
      {tokens.map((tok) => {
        const st = COLOR_STYLE[tok.color];
        const leftPct = ((tok.col + 0.5 + tok.dx) / 15) * 100;
        const topPct = ((tok.row + 0.5 + tok.dy) / 15) * 100;
        return (
          <button
            key={tok.key}
            type="button"
            disabled={!tok.playable}
            onClick={() => tok.playable && onMoveToken(tok.tokenIndex)}
            aria-label={`${st.label} token ${tok.tokenIndex + 1}`}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: `translate(-50%, -50%) scale(${tok.playable ? tok.scale * 1.15 : tok.scale})`,
              background: st.fill,
              borderColor: st.border,
              color: st.text,
            }}
            className={cn(
              "absolute flex size-[5.3%] items-center justify-center rounded-full border-2 shadow-md transition-all duration-200",
              tok.playable
                ? "z-20 cursor-pointer ring-4 ring-slate-900/75 animate-bounce hover:scale-125"
                : "z-10 cursor-default",
            )}
          >
            <span className="size-[46%] rounded-full border border-white/80 bg-white/30" />
          </button>
        );
      })}
    </div>
  );
}
