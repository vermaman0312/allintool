import type { FontVariant } from "./fonts";

// Everything the user changes is an "object" drawn on top of a page, in page
// display space (points at zoom 1, origin top-left). The original PDF is
// never modified until saving.

export type Box = { x: number; y: number; w: number; h: number };

/** Font of a text object: one of the PDF's own fonts, or a look-alike. */
export type FontRef = { kind: "doc"; key: string; variant: FontVariant } | { kind: "alt"; variant: FontVariant };

export type TextObject = {
  id: string;
  kind: "text";
  page: number;
  x: number;
  baseline: number;
  text: string;
  size: number;
  color: string;
  font: FontRef;
  /** Font ascent/descent as a fraction of the size (positions the text on screen). */
  ascent: number;
  descent: number;
  /** Set when this replaces a line of the original text. */
  source?: { lineId: string; original: string; cover: Box; background: string };
};

export type ImageObject = Box & {
  id: string;
  kind: "image";
  page: number;
  url: string;
  bytes: Uint8Array;
  mime: "image/png" | "image/jpeg";
};

export type ShapeObject = Box & { id: string; kind: "whiteout" | "highlight"; page: number; color: string };

export type EditorObject = TextObject | ImageObject | ShapeObject;

export type Tool = "edit" | "text" | "image" | "whiteout" | "highlight";

/* ------------------------------------------------------------------ */
/* History (undo / redo)                                               */
/* ------------------------------------------------------------------ */

export type History = { past: EditorObject[][]; present: EditorObject[]; future: EditorObject[][] };

export type HistoryAction =
  | { type: "set"; objects: EditorObject[] }
  | { type: "update"; id: string; patch: Partial<EditorObject> }
  | { type: "add"; object: EditorObject }
  | { type: "remove"; id: string }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" };

const LIMIT = 100;

export const emptyHistory: History = { past: [], present: [], future: [] };

export function historyReducer(state: History, action: HistoryAction): History {
  const commit = (next: EditorObject[]): History =>
    next === state.present ? state : { past: [...state.past, state.present].slice(-LIMIT), present: next, future: [] };

  switch (action.type) {
    case "set":
      return commit(action.objects);
    case "add":
      return commit([...state.present, action.object]);
    case "remove":
      return commit(state.present.filter((o) => o.id !== action.id));
    case "update": {
      let changed = false;
      const next = state.present.map((o) => {
        if (o.id !== action.id) return o;
        const merged = { ...o, ...action.patch } as EditorObject;
        changed = Object.keys(action.patch).some((k) => (o as Record<string, unknown>)[k] !== (merged as Record<string, unknown>)[k]);
        return merged;
      });
      return changed ? commit(next) : state;
    }
    case "undo": {
      if (!state.past.length) return state;
      return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future] };
    }
    case "redo": {
      if (!state.future.length) return state;
      return { past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1) };
    }
    case "reset":
      return emptyHistory;
  }
}

/** Has anything changed compared with the original PDF? */
export function hasChanges(objects: EditorObject[]): boolean {
  return objects.length > 0;
}
