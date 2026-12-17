"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crown,
  Flame,
  Gamepad2,
  Pause,
  Play,
  RefreshCw,
  Trophy,
  Volume2,
  VolumeX,
  Worm,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, OptionGroup, Panel, ToolHeader } from "@/tools/shared/ui";

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type GameMode = "classic" | "wrap" | "obstacles";
type SpeedPreset = "chill" | "normal" | "fast" | "hyper";
type SnakeThemeId = "emerald" | "berry" | "sunset" | "cyber";
type GameStatus = "ready" | "playing" | "paused" | "gameover";

interface Point {
  x: number;
  y: number;
}

interface BonusFood {
  x: number;
  y: number;
  expiresAt: number;
  totalMs: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

interface EngineState {
  gridSize: number;
  snake: Point[];
  prevSnake: Point[];
  dir: Direction;
  turnQueue: Direction[];
  food: Point;
  bonus: BonusFood | null;
  obstacles: Point[];
  particles: Particle[];
  popups: FloatingText[];
  score: number;
  eatenCount: number;
  lastTickAt: number;
  pauseStartedAt: number | null;
  status: GameStatus;
  heldDir: Direction | null;
  holdStartedAt: number;
  boosting: boolean;
}

const GRID = 20;
const BEST_KEY = "allintools:snakes:bests:v1";

const SPEED_MS: Record<SpeedPreset, { label: string; baseMs: number; minMs: number }> = {
  chill: { label: "Chill", baseMs: 165, minMs: 95 },
  normal: { label: "Normal", baseMs: 125, minMs: 70 },
  fast: { label: "Fast", baseMs: 92, minMs: 52 },
  hyper: { label: "Hyper", baseMs: 70, minMs: 42 },
};

const MODES: Record<GameMode, { label: string; hint: string }> = {
  classic: { label: "Classic Walls", hint: "Solid arena borders" },
  wrap: { label: "Wrap-Around", hint: "Teleport through edges" },
  obstacles: { label: "Obstacles", hint: "Dodge arena blocks" },
};

const THEMES: Record<
  SnakeThemeId,
  {
    label: string;
    bgA: string;
    bgB: string;
    head: string;
    tail: string;
    food: string;
    foodGlow: string;
    obstacle: string;
  }
> = {
  emerald: {
    label: "Emerald",
    bgA: "#0e1726",
    bgB: "#131f33",
    head: "#34d399",
    tail: "#059669",
    food: "#fb7185",
    foodGlow: "rgba(251, 113, 133, 0.5)",
    obstacle: "#475569",
  },
  berry: {
    label: "Neon Berry",
    bgA: "#161129",
    bgB: "#1e1638",
    head: "#f472b6",
    tail: "#8b5cf6",
    food: "#38bdf8",
    foodGlow: "rgba(56, 189, 248, 0.55)",
    obstacle: "#4c1d95",
  },
  sunset: {
    label: "Sunset",
    bgA: "#1c1317",
    bgB: "#26191f",
    head: "#fbbf24",
    tail: "#f97316",
    food: "#4ade80",
    foodGlow: "rgba(74, 222, 128, 0.5)",
    obstacle: "#57534e",
  },
  cyber: {
    label: "Cyber",
    bgA: "#091521",
    bgB: "#0f2030",
    head: "#22d3ee",
    tail: "#3b82f6",
    food: "#facc15",
    foodGlow: "rgba(250, 204, 21, 0.55)",
    obstacle: "#334155",
  },
};

const OPPOSITE: Record<Direction, Direction> = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};

const DELTA: Record<Direction, Point> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

function makeInitialSnake(): Point[] {
  return [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
    { x: 7, y: 10 },
  ];
}

function makeObstacles(mode: GameMode): Point[] {
  if (mode !== "obstacles") return [];
  const blocks: Point[] = [];
  const coords: Array<[number, number]> = [
    [4, 4], [5, 4], [4, 5],
    [15, 4], [14, 4], [15, 5],
    [4, 15], [5, 15], [4, 14],
    [15, 15], [14, 15], [15, 14],
  ];
  for (const [x, y] of coords) blocks.push({ x, y });
  return blocks;
}

function spawnEmptyCell(occupied: Point[], gridSize: number): Point {
  const blocked = new Set(occupied.map((p) => `${p.x}:${p.y}`));
  const candidates: Point[] = [];
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!blocked.has(`${x}:${y}`)) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return { x: 0, y: 0 };
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

type BestScores = Partial<Record<GameMode, number>>;

function loadBests(): BestScores {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? (JSON.parse(raw) as BestScores) : {};
  } catch {
    return {};
  }
}

export function SnakesGame() {
  const [mode, setMode] = useState<GameMode>("classic");
  const [speedPreset, setSpeedPreset] = useState<SpeedPreset>("normal");
  const [themeId, setThemeId] = useState<SnakeThemeId>("emerald");
  const [soundOn, setSoundOn] = useState(true);

  const [status, setStatus] = useState<GameStatus>("ready");
  const [score, setScore] = useState(0);
  const [length, setLength] = useState(4);
  const [boosting, setBoosting] = useState(false);
  const [bestScores, setBestScores] = useState<BestScores>({});
  const [newRecord, setNewRecord] = useState(false);
  const [joystickKnob, setJoystickKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const joystickCenterRef = useRef<HTMLDivElement>(null);

  const modeRef = useRef(mode);
  const speedRef = useRef(speedPreset);
  const themeRef = useRef(themeId);
  const soundRef = useRef(soundOn);
  const bestsRef = useRef(bestScores);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    speedRef.current = speedPreset;
  }, [speedPreset]);
  useEffect(() => {
    themeRef.current = themeId;
  }, [themeId]);
  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);
  useEffect(() => {
    bestsRef.current = bestScores;
  }, [bestScores]);

  const engineRef = useRef<EngineState>({
    gridSize: GRID,
    snake: makeInitialSnake(),
    prevSnake: makeInitialSnake(),
    dir: "RIGHT",
    turnQueue: [],
    food: { x: 15, y: 10 },
    bonus: null,
    obstacles: [],
    particles: [],
    popups: [],
    score: 0,
    eatenCount: 0,
    lastTickAt: 0,
    pauseStartedAt: null,
    status: "ready",
    heldDir: null,
    holdStartedAt: 0,
    boosting: false,
  });

  const playTone = useCallback((freq: number, duration = 0.08, type: OscillatorType = "sine", gainVal = 0.07) => {
    if (!soundRef.current || typeof window === "undefined") return;
    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // ignore audio errors
    }
  }, []);

  const resetGame = useCallback(
    (nextMode: GameMode = modeRef.current, autoStart = false) => {
      const initial = makeInitialSnake();
      const obstacles = makeObstacles(nextMode);
      const food = spawnEmptyCell([...initial, ...obstacles], GRID);
      const now = performance.now();

      engineRef.current = {
        gridSize: GRID,
        snake: initial,
        prevSnake: initial.map((p) => ({ ...p })),
        dir: "RIGHT",
        turnQueue: [],
        food,
        bonus: null,
        obstacles,
        particles: [],
        popups: [],
        score: 0,
        eatenCount: 0,
        lastTickAt: now,
        pauseStartedAt: null,
        status: autoStart ? "playing" : "ready",
        heldDir: null,
        holdStartedAt: 0,
        boosting: false,
      };
      setScore(0);
      setLength(initial.length);
      setBoosting(false);
      setNewRecord(false);
      setStatus(autoStart ? "playing" : "ready");
    },
    [],
  );

  // Client-only initial best score & random food spawn
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setBestScores(loadBests());
      resetGame("classic", false);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [resetGame]);

  const queueDirection = useCallback((nextDir: Direction) => {
    const eng = engineRef.current;
    if (eng.status === "gameover") return;
    if (eng.status === "ready") {
      eng.status = "playing";
      eng.lastTickAt = performance.now();
      setStatus("playing");
    } else if (eng.status === "paused") {
      return;
    }

    const lastPlanned = eng.turnQueue.at(-1) ?? eng.dir;
    if (nextDir === lastPlanned || nextDir === OPPOSITE[lastPlanned]) return;
    if (eng.turnQueue.length < 2) {
      eng.turnQueue.push(nextDir);
    }
  }, []);

  const startHoldMove = useCallback(
    (dir: Direction) => {
      const eng = engineRef.current;
      queueDirection(dir);
      if (eng.heldDir !== dir) {
        eng.heldDir = dir;
        eng.holdStartedAt = performance.now();
      }
    },
    [queueDirection],
  );

  const releaseHoldMove = useCallback((dir?: Direction) => {
    const eng = engineRef.current;
    if (!dir || eng.heldDir === dir) {
      eng.heldDir = null;
      eng.holdStartedAt = 0;
      if (eng.boosting) {
        eng.boosting = false;
        setBoosting(false);
      }
    }
  }, []);

  const togglePause = useCallback(() => {
    const eng = engineRef.current;
    const now = performance.now();
    if (eng.status === "playing") {
      eng.status = "paused";
      eng.pauseStartedAt = now;
      eng.heldDir = null;
      eng.boosting = false;
      setBoosting(false);
      setStatus("paused");
    } else if (eng.status === "paused") {
      const pausedFor = eng.pauseStartedAt ? now - eng.pauseStartedAt : 0;
      eng.lastTickAt += pausedFor;
      eng.pauseStartedAt = null;
      eng.status = "playing";
      setStatus("playing");
    } else if (eng.status === "ready") {
      eng.lastTickAt = now;
      eng.status = "playing";
      setStatus("playing");
    }
  }, []);

  // Desktop keyboard controls
  useEffect(() => {
    const dirMap: Record<string, Direction> = {
      ArrowUp: "UP",
      w: "UP",
      W: "UP",
      ArrowDown: "DOWN",
      s: "DOWN",
      S: "DOWN",
      ArrowLeft: "LEFT",
      a: "LEFT",
      A: "LEFT",
      ArrowRight: "RIGHT",
      d: "RIGHT",
      D: "RIGHT",
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      const d = dirMap[e.key];
      if (d) {
        e.preventDefault();
        if (e.repeat) {
          const eng = engineRef.current;
          if (eng.heldDir !== d) {
            eng.heldDir = d;
            eng.holdStartedAt = performance.now() - 180;
          }
          return;
        }
        startHoldMove(d);
        return;
      }

      if (e.key === " " || e.key.toLowerCase() === "p") {
        e.preventDefault();
        if (engineRef.current.status === "gameover") {
          resetGame(modeRef.current, true);
        } else {
          togglePause();
        }
        return;
      }

      if (e.key === "Enter" && engineRef.current.status === "gameover") {
        e.preventDefault();
        resetGame(modeRef.current, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const d = dirMap[e.key];
      if (d) releaseHoldMove(d);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [releaseHoldMove, resetGame, startHoldMove, togglePause]);

  // 60fps Game Loop + Interpolated Canvas Renderer
  useEffect(() => {
    let rafId = 0;
    let lastFrameAt = performance.now();

    const spawnBurst = (eng: EngineState, x: number, y: number, color: string, count = 14) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 1.6 + Math.random() * 3.4;
        eng.particles.push({
          x: x + 0.5,
          y: y + 0.5,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.2,
          color,
          size: 2.5 + Math.random() * 2.5,
        });
      }
    };

    const computeTickMs = (eng: EngineState, now: number): number => {
      const preset = SPEED_MS[speedRef.current];
      const ramp = Math.max(preset.minMs, preset.baseMs - Math.floor(eng.eatenCount * 1.4));
      const holdActive = Boolean(eng.heldDir && now - eng.holdStartedAt >= 170);
      if (holdActive !== eng.boosting && eng.status === "playing") {
        eng.boosting = holdActive;
        setBoosting(holdActive);
      }
      return holdActive ? Math.max(36, Math.round(ramp * 0.56)) : ramp;
    };

    const stepTick = (eng: EngineState, now: number) => {
      if (eng.bonus && now >= eng.bonus.expiresAt) {
        eng.bonus = null;
      }

      if (eng.turnQueue.length > 0) {
        eng.dir = eng.turnQueue.shift()!;
      }

      const d = DELTA[eng.dir];
      const head = eng.snake[0];
      let nx = head.x + d.x;
      let ny = head.y + d.y;

      if (modeRef.current === "wrap") {
        if (nx < 0) nx = eng.gridSize - 1;
        else if (nx >= eng.gridSize) nx = 0;
        if (ny < 0) ny = eng.gridSize - 1;
        else if (ny >= eng.gridSize) ny = 0;
      } else if (nx < 0 || nx >= eng.gridSize || ny < 0 || ny >= eng.gridSize) {
        eng.status = "gameover";
        eng.boosting = false;
        eng.heldDir = null;
        spawnBurst(eng, head.x, head.y, "#ef4444", 18);
        playTone(170, 0.22, "sawtooth", 0.08);
        setBoosting(false);
        setStatus("gameover");
        return;
      }

      if (eng.obstacles.some((o) => o.x === nx && o.y === ny)) {
        eng.status = "gameover";
        eng.boosting = false;
        eng.heldDir = null;
        spawnBurst(eng, head.x, head.y, "#ef4444", 18);
        playTone(170, 0.22, "sawtooth", 0.08);
        setBoosting(false);
        setStatus("gameover");
        return;
      }

      const ateFood = nx === eng.food.x && ny === eng.food.y;
      const ateBonus = Boolean(eng.bonus && nx === eng.bonus.x && ny === eng.bonus.y);
      const willGrow = ateFood || ateBonus;

      const bodyToCheck = willGrow ? eng.snake : eng.snake.slice(0, -1);
      if (bodyToCheck.some((seg) => seg.x === nx && seg.y === ny)) {
        eng.status = "gameover";
        eng.boosting = false;
        eng.heldDir = null;
        spawnBurst(eng, head.x, head.y, "#ef4444", 18);
        playTone(170, 0.22, "sawtooth", 0.08);
        setBoosting(false);
        setStatus("gameover");
        return;
      }

      eng.prevSnake = eng.snake.map((p) => ({ ...p }));
      if (willGrow) {
        eng.prevSnake.push({ ...eng.snake[eng.snake.length - 1] });
      }

      const nextSnake = [{ x: nx, y: ny }, ...eng.snake];
      if (!willGrow) nextSnake.pop();
      eng.snake = nextSnake;

      if (ateFood || ateBonus) {
        const theme = THEMES[themeRef.current];
        const pts = ateBonus ? 3 : 1;
        eng.score += pts;
        eng.eatenCount += 1;
        setScore(eng.score);
        setLength(eng.snake.length);

        const curBest = bestsRef.current[modeRef.current] ?? 0;
        if (eng.score > curBest) {
          const updated = { ...bestsRef.current, [modeRef.current]: eng.score };
          bestsRef.current = updated;
          setBestScores(updated);
          setNewRecord(true);
          try {
            localStorage.setItem(BEST_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
        }

        if (ateBonus) {
          spawnBurst(eng, nx, ny, "#facc15", 20);
          eng.popups.push({ x: nx + 0.5, y: ny + 0.2, text: "+3", life: 0, maxLife: 0.75, color: "#fde047" });
          eng.bonus = null;
          playTone(760, 0.12, "triangle", 0.09);
        } else {
          spawnBurst(eng, nx, ny, theme.food, 14);
          eng.popups.push({ x: nx + 0.5, y: ny + 0.2, text: "+1", life: 0, maxLife: 0.65, color: theme.head });
          eng.food = spawnEmptyCell([...eng.snake, ...eng.obstacles], eng.gridSize);
          playTone(540 + Math.min(240, eng.eatenCount * 6), 0.075, "sine", 0.07);

          if (eng.eatenCount % 5 === 0 && !eng.bonus) {
            const pos = spawnEmptyCell([...eng.snake, ...eng.obstacles, eng.food], eng.gridSize);
            eng.bonus = { x: pos.x, y: pos.y, expiresAt: now + 6500, totalMs: 6500 };
          }
        }
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
      lastFrameAt = now;

      const eng = engineRef.current;
      const tickMs = computeTickMs(eng, now);

      if (eng.status === "playing") {
        let guard = 0;
        while (now - eng.lastTickAt >= tickMs && eng.status === "playing" && guard < 3) {
          eng.lastTickAt += tickMs;
          stepTick(eng, now);
          guard++;
        }
        if (guard >= 3) eng.lastTickAt = now;
      }

      eng.particles = eng.particles.filter((p) => {
        p.life += dt;
        p.x += p.vx * dt * 2.2;
        p.y += p.vy * dt * 2.2;
        p.vx *= 0.94;
        p.vy *= 0.94;
        return p.life < p.maxLife;
      });
      eng.popups = eng.popups.filter((pop) => {
        pop.life += dt;
        pop.y -= dt * 1.4;
        return pop.life < pop.maxLife;
      });

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const cell = w / eng.gridSize;
          const theme = THEMES[themeRef.current];

          for (let y = 0; y < eng.gridSize; y++) {
            for (let x = 0; x < eng.gridSize; x++) {
              ctx.fillStyle = (x + y) % 2 === 0 ? theme.bgA : theme.bgB;
              ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
            }
          }

          for (const ob of eng.obstacles) {
            const pad = cell * 0.1;
            ctx.fillStyle = theme.obstacle;
            ctx.beginPath();
            ctx.roundRect(ob.x * cell + pad, ob.y * cell + pad, cell - pad * 2, cell - pad * 2, 6);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,0.14)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          const pulse = 0.88 + Math.sin(now * 0.007) * 0.12;
          const fx = (eng.food.x + 0.5) * cell;
          const fy = (eng.food.y + 0.5) * cell;
          ctx.save();
          ctx.shadowColor = theme.foodGlow;
          ctx.shadowBlur = 16;
          ctx.fillStyle = theme.food;
          ctx.beginPath();
          ctx.arc(fx, fy, cell * 0.34 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255,255,255,0.55)";
          ctx.beginPath();
          ctx.arc(fx - cell * 0.1, fy - cell * 0.1, cell * 0.09, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (eng.bonus) {
            const rem = Math.max(0, (eng.bonus.expiresAt - now) / eng.bonus.totalMs);
            const bx = (eng.bonus.x + 0.5) * cell;
            const by = (eng.bonus.y + 0.5) * cell;
            ctx.save();
            ctx.shadowColor = "rgba(250, 204, 21, 0.7)";
            ctx.shadowBlur = 18;
            ctx.fillStyle = "#facc15";
            ctx.beginPath();
            ctx.arc(bx, by, cell * 0.32 * (0.9 + Math.sin(now * 0.012) * 0.1), 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(bx, by, cell * 0.44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rem);
            ctx.stroke();
            ctx.restore();
          }

          const alpha =
            eng.status === "playing"
              ? Math.max(0, Math.min(1, (now - eng.lastTickAt) / Math.max(1, tickMs)))
              : 1;

          const coords: Point[] = eng.snake.map((seg, idx) => {
            const prev = eng.prevSnake[idx] ?? seg;
            const dist = Math.abs(seg.x - prev.x) + Math.abs(seg.y - prev.y);
            if (dist > 2) return { x: (seg.x + 0.5) * cell, y: (seg.y + 0.5) * cell };
            return {
              x: (prev.x + (seg.x - prev.x) * alpha + 0.5) * cell,
              y: (prev.y + (seg.y - prev.y) * alpha + 0.5) * cell,
            };
          });

          for (let i = coords.length - 1; i >= 0; i--) {
            const t = coords.length > 1 ? i / (coords.length - 1) : 0;
            const radius = cell * (0.43 - t * 0.13);
            const cur = coords[i];

            if (i > 0) {
              const next = coords[i - 1];
              const dx = next.x - cur.x;
              const dy = next.y - cur.y;
              if (Math.hypot(dx, dy) < cell * 2.2) {
                ctx.strokeStyle = lerpColor(theme.head, theme.tail, t);
                ctx.lineWidth = radius * 2;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(cur.x, cur.y);
                ctx.lineTo(next.x, next.y);
                ctx.stroke();
              }
            }

            ctx.fillStyle = lerpColor(theme.head, theme.tail, t);
            ctx.beginPath();
            ctx.arc(cur.x, cur.y, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          if (coords.length > 0) {
            const headPos = coords[0];
            const d = DELTA[eng.dir];
            const angle = Math.atan2(d.y, d.x);

            ctx.save();
            ctx.translate(headPos.x, headPos.y);
            ctx.rotate(angle);

            const flick = (Math.sin(now * 0.015) + 1) * 0.5;
            if (flick > 0.35 && eng.status === "playing") {
              const tongueLen = cell * (0.28 + flick * 0.22);
              ctx.strokeStyle = "#fb7185";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(cell * 0.38, 0);
              ctx.lineTo(cell * 0.38 + tongueLen, 0);
              ctx.stroke();
            }

            const eyeOffsetX = cell * 0.14;
            const eyeOffsetY = cell * 0.17;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(eyeOffsetX, -eyeOffsetY, cell * 0.11, 0, Math.PI * 2);
            ctx.arc(eyeOffsetX, eyeOffsetY, cell * 0.11, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#0f172a";
            ctx.beginPath();
            ctx.arc(eyeOffsetX + cell * 0.035, -eyeOffsetY, cell * 0.058, 0, Math.PI * 2);
            ctx.arc(eyeOffsetX + cell * 0.035, eyeOffsetY, cell * 0.058, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          for (const p of eng.particles) {
            const opacity = Math.max(0, 1 - p.life / p.maxLife);
            ctx.globalAlpha = opacity;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x * cell, p.y * cell, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          for (const pop of eng.popups) {
            const opacity = Math.max(0, 1 - pop.life / pop.maxLife);
            ctx.globalAlpha = opacity;
            ctx.fillStyle = pop.color;
            ctx.font = `700 ${Math.round(cell * 0.65)}px sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(pop.text, pop.x * cell, pop.y * cell);
          }
          ctx.globalAlpha = 1;
        }
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [playTone]);

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joystickCenterRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const maxR = rect.width * 0.32;
    const dist = Math.hypot(dx, dy);
    const clampedR = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    setJoystickKnob({
      x: dist > 0 ? Math.cos(angle) * clampedR : 0,
      y: dist > 0 ? Math.sin(angle) * clampedR : 0,
      active: true,
    });

    if (dist > 10) {
      const dir: Direction =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "RIGHT" : "LEFT") : dy > 0 ? "DOWN" : "UP";
      startHoldMove(dir);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    swipeOriginRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const origin = swipeOriginRef.current;
    if (!origin) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (Math.hypot(dx, dy) < 18) return;
    const dir: Direction =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "RIGHT" : "LEFT") : dy > 0 ? "DOWN" : "UP";
    startHoldMove(dir);
    swipeOriginRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCanvasPointerEnd = () => {
    swipeOriginRef.current = null;
    releaseHoldMove();
  };

  const currentBest = bestScores[mode] ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-8">
      <ToolHeader
        icon={Worm}
        tone="games"
        title="Snakes"
        description="Smooth 60fps arcade snake with hold-to-steer touch joystick, D-pad, and keyboard boost."
        privacyNote={null}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? "Mute sound effects" : "Unmute sound effects"}
          >
            {soundOn ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            {soundOn ? "SFX On" : "Muted"}
          </Button>
          <Button variant="outline" size="sm" disabled={status === "gameover"} onClick={togglePause}>
            {status === "paused" ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            {status === "paused" ? "Resume" : "Pause"}
          </Button>
          <Button variant="primary" size="sm" onClick={() => resetGame(mode, true)}>
            <RefreshCw className="size-4" aria-hidden />
            New Game
          </Button>
        </div>
      </ToolHeader>

      {/* Fixed-layout mode + live scoreboard bar (zero layout shift on boost or score change) */}
      <Panel className="flex flex-wrap items-center justify-between gap-4">
        <OptionGroup
          label="Game Mode"
          value={mode}
          onChange={(m: GameMode) => {
            setMode(m);
            resetGame(m, false);
          }}
          options={[
            { value: "classic", label: "Classic Walls" },
            { value: "wrap", label: "Wrap-Around" },
            { value: "obstacles", label: "Obstacles" },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
          <span
            className={cn(
              "inline-flex w-24 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 transition-colors",
              boosting
                ? "bg-warn-soft text-warn"
                : "bg-sidebar-accent/55 text-sidebar-label",
            )}
          >
            <Zap className="size-3.5 shrink-0" aria-hidden />
            {boosting ? "2x Boost" : "Normal"}
          </span>
          <span className="inline-flex min-w-22 items-center justify-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-primary">
            <Flame className="size-3.5 shrink-0" aria-hidden />
            Score {score}
          </span>
          <span className="inline-flex min-w-22 items-center justify-center gap-1.5 rounded-full bg-sidebar-accent px-3 py-1.5 text-sidebar-fg-strong">
            Len {length}
          </span>
          <span className="inline-flex min-w-22 items-center justify-center gap-1.5 rounded-full bg-sidebar-accent px-3 py-1.5 text-sidebar-fg-strong">
            <Crown className="size-3.5 shrink-0 text-warn" aria-hidden />
            Best {currentBest}
          </span>
        </div>
      </Panel>

      {/* Main Play Area */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {/* Arena */}
        <Panel className="overscroll-contain p-3 sm:p-4">
          <div className="relative overflow-hidden rounded-2xl border-2 border-sidebar-border shadow-inner">
            <canvas
              ref={canvasRef}
              width={600}
              height={600}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerEnd}
              onPointerCancel={handleCanvasPointerEnd}
              className="block aspect-square w-full touch-none select-none"
            />

            {status !== "playing" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/62 p-6 text-center text-white backdrop-blur-xs">
                {status === "ready" ? (
                  <>
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-lg">
                      <Gamepad2 className="size-7" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-xl font-semibold">Ready to Slither</h3>
                      <p className="mt-1 max-w-xs text-xs text-white/80 sm:text-sm">
                        Press any Arrow / WASD key, swipe on the board, or hold the touch stick to start.
                      </p>
                    </div>
                    <Button variant="primary" size="md" onClick={togglePause}>
                      <Play className="size-4" aria-hidden />
                      Start Game
                    </Button>
                  </>
                ) : status === "paused" ? (
                  <>
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-white/15">
                      <Pause className="size-7" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-xl font-semibold">Game Paused</h3>
                      <p className="mt-1 text-sm text-white/80">Score {score} · Press Space/P or Resume</p>
                    </div>
                    <Button variant="primary" size="md" onClick={togglePause}>
                      <Play className="size-4" aria-hidden />
                      Resume
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="flex size-16 items-center justify-center rounded-full bg-danger/90 shadow-lg">
                      <Trophy className="size-8" aria-hidden />
                    </span>
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-rose-300 uppercase">Game Over</p>
                      <h3 className="mt-1 text-2xl font-bold">Final Score: {score}</h3>
                      <p className="mt-1 text-sm text-white/80">
                        Snake length {length} · Best in {MODES[mode].label}: {currentBest}
                      </p>
                      {newRecord && score > 0 && (
                        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-300">
                          <Crown className="size-3.5" aria-hidden />
                          New High Score!
                        </p>
                      )}
                    </div>
                    <Button variant="primary" size="md" onClick={() => resetGame(mode, true)}>
                      <RefreshCw className="size-4" aria-hidden />
                      Play Again
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        </Panel>

        {/* Controls & Settings */}
        <aside className="flex flex-col gap-5">
          <Panel className="flex flex-col gap-4 overscroll-contain">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-sidebar-fg-strong">Hold &amp; Move Controls</h3>
                <p className="text-xs text-sidebar-fg">
                  Drag the joystick, hold an arrow pad button, or hold keyboard keys to steer + boost.
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex w-20 shrink-0 items-center justify-center rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  boosting ? "bg-warn-soft text-warn" : "bg-sidebar-accent/55 text-sidebar-label",
                )}
              >
                {boosting ? "2x Speed" : "Standard"}
              </span>
            </div>

            <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {/* Touch Joystick */}
              <div className="flex flex-col items-center gap-2">
                <div
                  ref={joystickCenterRef}
                  role="application"
                  aria-label="Touch joystick — press, hold, and slide to steer"
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    updateJoystickFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!joystickKnob.active && e.buttons === 0) return;
                    updateJoystickFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    setJoystickKnob({ x: 0, y: 0, active: false });
                    releaseHoldMove();
                  }}
                  onPointerCancel={() => {
                    setJoystickKnob({ x: 0, y: 0, active: false });
                    releaseHoldMove();
                  }}
                  className="relative flex size-36 touch-none items-center justify-center rounded-full border-2 border-dashed border-primary/35 bg-sidebar-accent/55 shadow-inner select-none"
                >
                  <ArrowUp className="pointer-events-none absolute top-2.5 size-3.5 text-sidebar-label" aria-hidden />
                  <ArrowDown className="pointer-events-none absolute bottom-2.5 size-3.5 text-sidebar-label" aria-hidden />
                  <ArrowLeft className="pointer-events-none absolute left-2.5 size-3.5 text-sidebar-label" aria-hidden />
                  <ArrowRight className="pointer-events-none absolute right-2.5 size-3.5 text-sidebar-label" aria-hidden />

                  <div
                    style={{
                      transform: `translate3d(${joystickKnob.x}px, ${joystickKnob.y}px, 0)`,
                    }}
                    className={cn(
                      "pointer-events-none flex size-14 items-center justify-center rounded-full bg-primary text-primary-fg shadow-lg transition-colors",
                      joystickKnob.active && "ring-4 ring-primary/25",
                    )}
                  >
                    <Gamepad2 className="size-5" aria-hidden />
                  </div>
                </div>
                <span className="text-[11px] font-medium text-sidebar-fg">Hold &amp; Slide Joystick</span>
              </div>

              {/* Holdable D-Pad (fixed geometry — no scale shift) */}
              <div className="flex flex-col items-center gap-2">
                <div className="grid touch-none grid-cols-3 gap-2 select-none">
                  <div />
                  <button
                    type="button"
                    aria-label="Move Up"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      startHoldMove("UP");
                    }}
                    onPointerUp={() => releaseHoldMove("UP")}
                    onPointerLeave={() => releaseHoldMove("UP")}
                    onPointerCancel={() => releaseHoldMove("UP")}
                    className="flex size-13 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/70 text-sidebar-fg-strong shadow-xs transition-colors active:bg-primary active:text-primary-fg"
                  >
                    <ArrowUp className="size-5" aria-hidden />
                  </button>
                  <div />

                  <button
                    type="button"
                    aria-label="Move Left"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      startHoldMove("LEFT");
                    }}
                    onPointerUp={() => releaseHoldMove("LEFT")}
                    onPointerLeave={() => releaseHoldMove("LEFT")}
                    onPointerCancel={() => releaseHoldMove("LEFT")}
                    className="flex size-13 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/70 text-sidebar-fg-strong shadow-xs transition-colors active:bg-primary active:text-primary-fg"
                  >
                    <ArrowLeft className="size-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Move Down"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      startHoldMove("DOWN");
                    }}
                    onPointerUp={() => releaseHoldMove("DOWN")}
                    onPointerLeave={() => releaseHoldMove("DOWN")}
                    onPointerCancel={() => releaseHoldMove("DOWN")}
                    className="flex size-13 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/70 text-sidebar-fg-strong shadow-xs transition-colors active:bg-primary active:text-primary-fg"
                  >
                    <ArrowDown className="size-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Move Right"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      startHoldMove("RIGHT");
                    }}
                    onPointerUp={() => releaseHoldMove("RIGHT")}
                    onPointerLeave={() => releaseHoldMove("RIGHT")}
                    onPointerCancel={() => releaseHoldMove("RIGHT")}
                    className="flex size-13 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/70 text-sidebar-fg-strong shadow-xs transition-colors active:bg-primary active:text-primary-fg"
                  >
                    <ArrowRight className="size-5" aria-hidden />
                  </button>
                </div>
                <span className="text-[11px] font-medium text-sidebar-fg">Hold D-Pad Buttons</span>
              </div>
            </div>
          </Panel>

          <Panel className="flex flex-col gap-4">
            <OptionGroup
              label="Base Speed"
              value={speedPreset}
              onChange={(v: SpeedPreset) => setSpeedPreset(v)}
              options={(Object.keys(SPEED_MS) as SpeedPreset[]).map((s) => ({
                value: s,
                label: SPEED_MS[s].label,
              }))}
            />

            <div>
              <p className="mb-2 text-xs font-semibold tracking-wider text-sidebar-label uppercase">Arena Theme</p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
                {(Object.keys(THEMES) as SnakeThemeId[]).map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setThemeId(tid)}
                    className={cn(
                      "flex h-9 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors",
                      themeId === tid
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-sidebar-border bg-sidebar-accent/40 text-sidebar-fg hover:text-sidebar-fg-strong",
                    )}
                  >
                    <span className="size-3 rounded-full" style={{ backgroundColor: THEMES[tid].head }} aria-hidden />
                    {THEMES[tid].label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-sidebar-fg">
              Desktop: Arrow keys or WASD (hold key to boost) · Space/P to Pause · Swipe directly on the board.
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
