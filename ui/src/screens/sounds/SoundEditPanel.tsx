import { useId, useRef, useState } from "react";
import type { Sound } from "../../ipc/contract";
import { useVox } from "../../state/store";
import { conflictFor, describeAction } from "../../lib/hotkeys";
import { Field, Slider } from "../../components/Controls";
import { VOICE_COLORS } from "../voices/VoiceEditor";
import { ColorSwatches } from "../../components/ColorSwatches";
import { SidePanel } from "../../components/SidePanel";
import { HotkeyCapture } from "../../components/HotkeyCapture";

const formatDuration = (ms: number) => {
  const s = Math.round(ms / 100) / 10;
  return s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${s.toLocaleString("fr-FR")} s`;
};

export function SoundEditPanel({ sound, categories, onSave, onDelete, onClose }: {
  sound: Sound;
  categories: string[];
  /** Saves only the fields this panel owns. */
  onSave: (patch: Partial<Sound>) => Promise<boolean>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { snapshot } = useVox();
  const [draft, setDraft] = useState(sound);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A shortcut captured here is an explicit choice, even when it equals the one shown.
  const [hotkeyTouched, setHotkeyTouched] = useState(false);
  const captureSeq = useRef(0);
  const id = useId();
  // The panel owns these fields; loop and favorite are toggled on the pad meanwhile,
  // so they are always taken from the saved sound, never from this draft.
  // The shortcut is not one of them: it shows the sound's live shortcut until
  // it is captured or cleared here, and only then is it sent.
  const owned = (s: Sound) => ({ name: s.name, category: s.category, volume: s.volume, color: s.color });
  const dirty = hotkeyTouched || JSON.stringify(owned(draft)) !== JSON.stringify(owned(sound));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setNameError("Donne un nom à ce son.");
      return;
    }
    setSaving(true);
    // The shortcut is sent only when it was captured or cleared here: it is then
    // always applied, even if it equals a key an older save set (another screen
    // may have taken that key since). Otherwise saving never touches it.
    const capture = captureSeq.current;
    const ok = await onSave({ ...owned(draft), name, category: draft.category?.trim() || null, ...(hotkeyTouched ? { hotkey: draft.hotkey } : {}) });
    // Done with that shortcut edit, unless it failed (kept for a retry) or another
    // one was captured while this save ran (kept, it still has to be saved).
    if (ok && captureSeq.current === capture) setHotkeyTouched(false);
    setSaving(false);
  }

  return (
    <SidePanel title="Modifier le son" onClose={onClose}>
      <form className="panel-form" onSubmit={submit} noValidate>
        <Field label="Nom" htmlFor={`${id}-name`} error={nameError}>
          <input
            id={`${id}-name`}
            className="input"
            value={draft.name}
            maxLength={60}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!nameError}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
              if (nameError && e.target.value.trim()) setNameError(null);
            }}
          />
        </Field>
        <Field label="Catégorie" htmlFor={`${id}-cat`} hint="Choisis-en une ou tape un nouveau nom.">
          <input
            id={`${id}-cat`}
            className="input"
            list={`${id}-cats`}
            value={draft.category ?? ""}
            placeholder="Sans catégorie"
            autoComplete="off"
            onChange={(e) => setDraft({ ...draft, category: e.target.value || null })}
          />
          <datalist id={`${id}-cats`}>
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </Field>
        <Slider
          label="Volume"
          value={draft.volume}
          min={0}
          max={1}
          step={0.01}
          format={(v) => `${Math.round(v * 100)} %`}
          onChange={(volume) => setDraft({ ...draft, volume })}
        />
        <div className="field">
          <span className="label">Couleur</span>
          <ColorSwatches
            label="Couleur du son"
            options={[null, ...VOICE_COLORS]}
            value={draft.color}
            onChange={(color) => setDraft({ ...draft, color })}
          />
        </div>
        <div className="field">
          <span className="label" id={`${id}-hk`}>Raccourci</span>
          <HotkeyCapture
            label={`Raccourci pour ${sound.name}`}
            value={hotkeyTouched ? draft.hotkey : sound.hotkey}
            onChange={(hotkey) => {
              setDraft({ ...draft, hotkey });
              setHotkeyTouched(true);
              captureSeq.current += 1;
            }}
            conflict={(acc) => {
              const c = conflictFor(snapshot.hotkeys, { type: "sound", id: sound.id }, acc);
              return c ? `Déjà utilisé par ${describeAction(c.action, snapshot)} : il sera réassigné.` : null;
            }}
          />
        </div>
        <dl className="meta-list">
          <dt>Durée</dt>
          <dd>{formatDuration(sound.durationMs)}</dd>
          <dt>Source</dt>
          <dd>{sound.source === "myinstants" ? "MyInstants" : "Fichier local"}</dd>
        </dl>
        <div className="panel-actions">
          <button type="submit" className="btn btn--primary" disabled={!dirty || saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
          <button type="button" className="btn btn--ghost" disabled={!dirty || saving} onClick={() => {
              setDraft({ ...draft, ...owned(sound), hotkey: sound.hotkey });
              setHotkeyTouched(false);
            }}>
            Annuler
          </button>
        </div>
      </form>
      <div className="danger-zone">
        {confirmDelete ? (
          <div className="row" role="group" aria-label="Confirmer la suppression">
            <span className="hint">Supprimer « {sound.name} » ?</span>
            <button type="button" className="btn btn--danger" onClick={onDelete}>Supprimer</button>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmDelete(false)}>Garder</button>
          </div>
        ) : (
          <button type="button" className="link-btn link-btn--danger" onClick={() => setConfirmDelete(true)}>
            Supprimer ce son
          </button>
        )}
      </div>
    </SidePanel>
  );
}
