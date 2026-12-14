import type { HotkeyAction, HotkeyBinding, Snapshot } from "../ipc/contract";
import { inOrder } from "./inOrder";

export const sameAction = (a: HotkeyAction, b: HotkeyAction) =>
  a.type === b.type && ("id" in a ? a.id : null) === ("id" in b ? b.id : null);

export function acceleratorFor(bindings: HotkeyBinding[], action: HotkeyAction): string | null {
  return bindings.find((b) => sameAction(b.action, action))?.accelerator ?? null;
}

export function describeAction(action: HotkeyAction, snap: Pick<Snapshot, "voices" | "sounds">): string {
  switch (action.type) {
    case "voice":
      return `Voix « ${snap.voices.find((v) => v.id === action.id)?.name ?? action.id} »`;
    case "sound":
      return `Son « ${snap.sounds.find((s) => s.id === action.id)?.name ?? action.id} »`;
    case "toggleVoice":
      return "Activer / couper la voix";
    case "toggleMonitor":
      return "M'entendre";
    case "pushToTalk":
      return "Push-to-talk";
    case "stopAllSounds":
      return "Stopper les sons";
  }
}

/** Another binding already using this accelerator, if any. */
export function conflictFor(bindings: HotkeyBinding[], action: HotkeyAction, accelerator: string) {
  return bindings.find((b) => b.accelerator.toLowerCase() === accelerator.toLowerCase() && !sameAction(b.action, action)) ?? null;
}

/** Sound.hotkey mirrors the canonical binding table; call after any binding change. */
export function reconcileSoundHotkeys<S extends { id: string; hotkey: string | null }>(sounds: S[], bindings: HotkeyBinding[]): S[] {
  return sounds.map((s) => {
    const hotkey = acceleratorFor(bindings, { type: "sound", id: s.id });
    return s.hotkey === hotkey ? s : { ...s, hotkey };
  });
}

/**
 * Every set_hotkey goes through one queue per backend: each answer is the whole
 * binding table, so answers must come back (and be applied) in request order,
 * whichever screen sent them.
 */
export function setHotkeyInOrder(
  owner: object,
  send: (action: HotkeyAction, accelerator: string | null) => Promise<HotkeyBinding[] | undefined>,
  action: HotkeyAction,
  accelerator: string | null,
): Promise<HotkeyBinding[] | undefined> {
  return inOrder(owner, "hotkeys", () => send(action, accelerator));
}

/** Runs `run` alone in the hotkey queue: after every write sent before, before every write sent after. */
export function hotkeyBatchInOrder<T>(owner: object, run: () => Promise<T>): Promise<T> {
  return inOrder(owner, "hotkeys", run);
}

/**
 * A set_hotkey answer is the whole table as it was when that write ran. A voice
 * or sound deleted since (its deletion does not wait in the hotkey queue) must
 * not come back with it: keep only bindings whose target is still shown.
 */
export function liveBindings(bindings: HotkeyBinding[], snap: Pick<Snapshot, "voices" | "sounds">): HotkeyBinding[] {
  return bindings.filter(({ action: a }) =>
    a.type === "voice" ? snap.voices.some((v) => v.id === a.id) : a.type === "sound" ? snap.sounds.some((x) => x.id === a.id) : true,
  );
}
