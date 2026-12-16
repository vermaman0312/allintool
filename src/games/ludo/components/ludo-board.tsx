"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

const CLUSTER_OFFSETS: readonly [number, number][] = [
  [-0.16, -0.16],
  [0.16, -0.16],
  [-0.16, 0.16],
  [0.16, 0.16],
  [0, 0],
];

const HOP_STEP_MS = 190;

interface RenderedToken {
  key: string;
  playerId: string;
  color: LudoColor;
  tokenIndex: number;
  progress: number;
  row: number;
  col: number;
  playable: boolean;
  hopTick: number;
}

interface BurstEffect {
  id: string;
  row: number;
  col: number;
  color: string;
}

export function LudoBoard({
  state,
  canControlTurn,
  diceRolling = false,
  onMoveToken,
  onAnimatingChange,
}: {
  state: LudoGameState;
  canControlTurn: boolean;
  diceRolling?: boolean;
  onMoveToken: (tokenIndex: number) => void;
  onAnimatingChange?: (animating: boolean) => void;
}) {
  const activePlayer = state.players[state.turnIndex];

  // Visual token positions so moves step square-by-square with zero initial teleport.
  const [shownTokens, setShownTokens] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const p of state.players) {
      p.tokens.forEach((pos, idx) => {
        init[`${p.color}-${idx}`] = pos;
      });
    }
    return init;
  });
  const [hoppingInfo, setHoppingInfo] = useState<{
    key: string;
    step: number;
    total: number;
    tick: number;
  } | null>(null);
  const [bursts, setBursts] = useState<BurstEffect[]>([]);
  const [isHopping, setIsHopping] = useState(false);

  const shownRef = useRef<Record<string, number>>(shownTokens);
  const animTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    shownRef.current = shownTokens;
  }, [shownTokens]);

  useEffect(() => {
    onAnimatingChange?.(isHopping);
  }, [isHopping, onAnimatingChange]);

  useEffect(() => {
    const clearPending = () => {
      for (const t of animTimersRef.current) clearTimeout(t);
      animTimersRef.current = [];
    };

    const targetMap: Record<string, number> = {};
    for (const p of state.players) {
      p.tokens.forEach((pos, idx) => {
        targetMap[`${p.color}-${idx}`] = pos;
      });
    }

    // Match reset / play-again (every piece returned to yard): snap cleanly.
    const isFreshReset =
      state.turnCount <= 1 && state.players.every((p) => p.tokens.every((t) => t === -1));
    if (isFreshReset) {
      clearPending();
      const t = setTimeout(() => {
        shownRef.current = targetMap;
        setShownTokens(targetMap);
        setHoppingInfo(null);
        setIsHopping(false);
      }, 0);
      animTimersRef.current.push(t);
      return () => clearPending();
    }

    const cur = shownRef.current;
    let movedKey: string | null = null;
    let movedFrom = -1;
    let movedTo = -1;
    const capturedDrops: { key: string; row: number; col: number; color: string }[] = [];

    for (const p of state.players) {
      p.tokens.forEach((nextPos, idx) => {
        const key = `${p.color}-${idx}`;
        const prevPos = cur[key];
        if (prevPos === undefined || prevPos === nextPos) return;

        if (nextPos > prevPos) {
          movedKey = key;
          movedFrom = prevPos;
          movedTo = nextPos;
        } else if (prevPos >= 0 && nextPos === -1) {
          const [r, c] = getTokenGridCoord(p.color, prevPos, idx);
          capturedDrops.push({ key, row: r, col: c, color: COLOR_STYLE[p.color].fill });
        }
      });
    }

    if (!movedKey) {
      // Handle new players / sync fallback without skipping hops
      const keysDiffer = Object.keys(targetMap).some((k) => cur[k] !== targetMap[k]);
      if (keysDiffer) {
        const t = setTimeout(() => {
          shownRef.current = targetMap;
          setShownTokens(targetMap);
        }, 0);
        animTimersRef.current.push(t);
        return () => clearPending();
      }
      return;
    }

    clearPending();

    const activeKey = movedKey;
    const steps: number[] =
      movedFrom === -1
        ? [movedTo]
        : Array.from({ length: movedTo - movedFrom }, (_, i) => movedFrom + i + 1);

    const startTimer = setTimeout(() => {
      setIsHopping(true);

      steps.forEach((stepPos, stepIdx) => {
        const stepNum = stepIdx + 1;
        const t = setTimeout(() => {
          const nextMap: Record<string, number> = { ...shownRef.current, [activeKey]: stepPos };
          const isFinalStep = stepIdx === steps.length - 1;

          // Only drop captured tokens back to yard once the moving piece lands on them!
          if (isFinalStep && capturedDrops.length > 0) {
            for (const cap of capturedDrops) {
              nextMap[cap.key] = -1;
              const burstId = `${cap.key}-${Date.now()}`;
              setBursts((prev) => [
                ...prev.slice(-4),
                { id: burstId, row: cap.row, col: cap.col, color: cap.color },
              ]);
              const bt = setTimeout(() => {
                setBursts((prev) => prev.filter((item) => item.id !== burstId));
              }, 520);
              animTimersRef.current.push(bt);
            }
          }

          shownRef.current = nextMap;
          setShownTokens(nextMap);
          setHoppingInfo({
            key: activeKey,
            step: stepNum,
            total: steps.length,
            tick: Date.now() + stepIdx,
          });

          if (isFinalStep) {
            const doneTimer = setTimeout(() => {
              shownRef.current = targetMap;
              setShownTokens(targetMap);
              setHoppingInfo(null);
              setIsHopping(false);
            }, HOP_STEP_MS);
            animTimersRef.current.push(doneTimer);
          }
        }, stepIdx * HOP_STEP_MS);

        animTimersRef.current.push(t);
      });
    }, 15);
    animTimersRef.current.push(startTimer);

    return () => clearPending();
  }, [state.players, state.turnCount]);

  const canPickToken =
    canControlTurn && state.phase === "playing" && !state.canRoll && !isHopping && !diceRolling;

  const tokens = useMemo(() => {
    const raw: RenderedToken[] = [];
    for (const player of state.players) {
      for (let t = 0; t < player.tokens.length; t++) {
        const key = `${player.color}-${t}`;
        const progress = shownTokens[key] ?? player.tokens[t];
        const [row, col] = getTokenGridCoord(player.color, progress, t);
        const playable =
          canPickToken && activePlayer?.id === player.id && state.validMoves.includes(t);
        raw.push({
          key,
          playerId: player.id,
          color: player.color,
          tokenIndex: t,
          progress,
          row,
          col,
          playable,
          hopTick: hoppingInfo?.key === key ? hoppingInfo.tick : 0,
        });
      }
    }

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
  }, [state.players, state.validMoves, canPickToken, activePlayer?.id, shownTokens, hoppingInfo]);

  // Highlight the square currently being stepped onto so the path is unmistakable.
  const activeHopTok = hoppingInfo ? tokens.find((t) => t.key === hoppingInfo.key) : null;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px] select-none overflow-hidden rounded-3xl border-2 border-sidebar-border bg-white shadow-lg">
      {/* 15x15 classic Ludo SVG backdrop */}
      <svg viewBox="0 0 15 15" className="h-full w-full" aria-hidden>
        <rect x={0} y={0} width={15} height={15} fill="#ffffff" />

        {OUTER_TRACK_COORDS.map(([r, c], idx) => {
          const startColor = START_TRACK_COLOR[idx];
          const fill = startColor ? COLOR_STYLE[startColor].fill : "#f8fafc";
          return (
            <rect
              key={`track-${idx}`}
              x={c}
              y={r}
              width={1}
              height={1}
              fill={fill}
              stroke="#cbd5e1"
              strokeWidth={0.04}
            />
          );
        })}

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

      {/* Capture collision ripples */}
      {bursts.map((b) => (
        <span
          key={b.id}
          aria-hidden
          style={{
            left: `${((b.col + 0.5) / 15) * 100}%`,
            top: `${((b.row + 0.5) / 15) * 100}%`,
            borderColor: b.color,
          }}
          className="ludo-capture-burst pointer-events-none absolute z-30 size-[6%] rounded-full border-4"
        />
      ))}

      {/* Live step counter pill ("1/5 .. 5/5") floating neatly above hopping piece */}
      {hoppingInfo && activeHopTok && hoppingInfo.total > 1 && (
        <span
          aria-hidden
          style={{
            left: `${((activeHopTok.col + 0.5) / 15) * 100}%`,
            top: `${((activeHopTok.row + 0.5) / 15) * 100}%`,
            background: COLOR_STYLE[activeHopTok.color].fill,
            color: COLOR_STYLE[activeHopTok.color].text,
          }}
          className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-[165%] rounded-full px-1.5 py-0.5 text-[10px] font-bold shadow-md transition-[left,top] duration-150"
        >
          {hoppingInfo.step}/{hoppingInfo.total}
        </span>
      )}

      {/* Step-by-step Smoothly Hopping Glossy Tokens */}
      {tokens.map((tok) => {
        const st = COLOR_STYLE[tok.color];
        const leftPct = ((tok.col + 0.5 + tok.dx) / 15) * 100;
        const topPct = ((tok.row + 0.5 + tok.dy) / 15) * 100;
        const isCurrentHop = tok.hopTick > 0;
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
              transform: `translate(-50%, -50%) scale(${
                isCurrentHop ? tok.scale * 1.12 : tok.playable ? tok.scale * 1.15 : tok.scale
              })`,
              background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55) 0%, ${st.fill} 52%, ${st.border} 100%)`,
              borderColor: "#ffffff",
              boxShadow: isCurrentHop
                ? "0 12px 20px rgba(15,23,42,0.4)"
                : "0 4px 8px rgba(15,23,42,0.28)",
              color: st.text,
            }}
            className={cn(
              "absolute flex size-[5.4%] items-center justify-center rounded-full border-2 transition-[left,top,transform,box-shadow] duration-150 ease-out",
              isCurrentHop && "z-30",
              tok.playable
                ? "z-20 cursor-pointer ring-4 ring-slate-900/75 animate-pulse hover:scale-125"
                : "z-10 cursor-default",
            )}
          >
            <span
              key={tok.hopTick}
              className={cn(
                "flex size-full items-center justify-center rounded-full",
                isCurrentHop && "ludo-token-step-jump",
              )}
              style={
                isCurrentHop
                  ? { transformOrigin: "center" }
                  : undefined
              }
            >
              <span className="size-[44%] rounded-full border border-white/80 bg-white/30 shadow-inner" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
