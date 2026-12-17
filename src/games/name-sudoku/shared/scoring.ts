import { POINTS } from "./constants";
import type {
  AnswerOverrides,
  AnswerOverrideValue,
  AnswerSheet,
  AnswerVerdict,
  Category,
  GameRoom,
  RankedPlayer,
  RoundScore,
} from "./types";

/**
 * Normalises an answer for comparison: case, accents, punctuation and extra
 * spaces are ignored, so "Money-Heist " and "money heist" are the same.
 */
export function normalizeAnswer(answer: string): string {
  return answer
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function startsWithLetter(answer: string, letter: string): boolean {
  const n = normalizeAnswer(answer);
  return n.length > 0 && n.startsWith(letter.toLowerCase());
}

export const overrideKey = (playerId: string, categoryId: string) =>
  `${playerId}:${categoryId}`;

/** Automatic check (empty, alphabet), then any manual correction (valid, 50% duplicate, invalid). */
export function judgeAnswer(
  answer: string | undefined,
  letter: string,
  override: AnswerOverrideValue | undefined,
): "empty" | "invalid" | "valid" | "duplicate" {
  if (!answer || normalizeAnswer(answer) === "") return "empty";
  if (override === false) return "invalid";
  if (override === "duplicate") return "duplicate";
  if (override === true) return "valid";
  return startsWithLetter(answer, letter) ? "valid" : "invalid";
}

/**
 * Scores one round (spec §7): per category, a valid answer nobody else gave
 * is worth 10, a valid or manually-shared answer shared with any other player
 * is worth 5, and empty or invalid answers are worth 0.
 */
export function scoreRound(
  categories: Category[],
  letter: string,
  participantIds: string[],
  answers: Record<string, AnswerSheet>,
  overrides: AnswerOverrides = {},
): RoundScore[] {
  const scores: RoundScore[] = participantIds.map((playerId) => ({
    playerId,
    categoryScores: {},
    totalScore: 0,
  }));

  for (const category of categories) {
    const judged = participantIds.map((playerId) => {
      const answer = answers[playerId]?.[category.id];
      const result = judgeAnswer(answer, letter, overrides[overrideKey(playerId, category.id)]);
      const countsAsValid = result === "valid" || result === "duplicate";
      return { playerId, result, key: countsAsValid ? normalizeAnswer(answer!) : "" };
    });

    const counts = new Map<string, number>();
    for (const j of judged) {
      if (j.result === "valid" || j.result === "duplicate") {
        counts.set(j.key, (counts.get(j.key) ?? 0) + 1);
      }
    }

    judged.forEach((j, i) => {
      let verdict: AnswerVerdict;
      if (j.result === "empty") verdict = "empty";
      else if (j.result === "invalid") verdict = "invalid";
      else if (j.result === "duplicate") verdict = "duplicate";
      else verdict = (counts.get(j.key) ?? 0) > 1 ? "duplicate" : "unique";
      const points = POINTS[verdict];
      scores[i].categoryScores[category.id] = { points, verdict };
      scores[i].totalScore += points;
    });
  }

  return scores;
}

/** Player ids with the highest total (several on a tie). */
export function roundWinners(scores: RoundScore[]): string[] {
  if (scores.length === 0) return [];
  const best = Math.max(...scores.map((s) => s.totalScore));
  if (best <= 0) return [];
  return scores.filter((s) => s.totalScore === best).map((s) => s.playerId);
}

/**
 * Final standings (spec §10): totals across rounds, sorted high to low.
 * Equal totals share a rank (1, 1, 3, …).
 */
export function rankPlayers(room: GameRoom): RankedPlayer[] {
  const scored = room.rounds.filter((r) => r.playerScores);
  const rows = room.players.map((p) => {
    const roundTotals = scored.map(
      (r) => r.playerScores!.find((s) => s.playerId === p.playerId)?.totalScore ?? 0,
    );
    return {
      playerId: p.playerId,
      playerName: p.playerName,
      roundTotals,
      total: roundTotals.reduce((a, b) => a + b, 0),
    };
  });

  rows.sort((a, b) => b.total - a.total || a.playerName.localeCompare(b.playerName));

  // Shared ("competition") ranking: the rank is 1 + the number of players
  // with a strictly higher total.
  return rows.map((row) => ({
    ...row,
    rank: rows.findIndex((r) => r.total === row.total) + 1,
  }));
}
