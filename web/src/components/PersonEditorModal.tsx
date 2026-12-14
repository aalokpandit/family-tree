import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Trash2, Upload, X } from 'lucide-react';
import { formatPersonName } from '../lib/topolaAdapter';
import type { PersonDraft, PersonReference } from '../lib/treeMutations';
import type {
  DateValue,
  FamilyRecord,
  FamilyTreeData,
  IndividualRecord,
  LifeEvent,
  Sex,
} from '../types/familyTree';

export type EditorModalMode =
  | { kind: 'add-standalone' }
  | { kind: 'edit-person'; person: IndividualRecord }
  | { kind: 'add-parent'; child: IndividualRecord }
  | { kind: 'add-spouse'; person: IndividualRecord }
  | { kind: 'add-child'; parent: IndividualRecord; familyId: string | null };

interface DateInputsState {
  year: string;
  month: string;
  day: string;
  approximate: boolean;
  place: string;
}

function toEventInputs(evt: LifeEvent | null | undefined): DateInputsState {
  return {
    year: evt?.date?.year !== undefined ? String(evt.date.year) : '',
    month: evt?.date?.month !== undefined ? String(evt.date.month) : '',
    day: evt?.date?.day !== undefined ? String(evt.date.day) : '',
    approximate: Boolean(evt?.date?.approximate),
    place: evt?.place ?? '',
  };
}

function parseEventInputs(state: DateInputsState, label: string): LifeEvent | null {
  const yearTrim = state.year.trim();
  const monthTrim = state.month.trim();
  const dayTrim = state.day.trim();
  const placeTrim = state.place.trim();

  if (!yearTrim && !monthTrim && !dayTrim && !placeTrim) {
    return null;
  }

  const date: DateValue = {};
  if (yearTrim) {
    const y = Number(yearTrim);
    if (!Number.isInteger(y)) {
      throw new Error(`${label} year must be a whole number.`);
    }
    date.year = y;
  }
  if (monthTrim) {
    const m = Number(monthTrim);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      throw new Error(`${label} month must be between 1 and 12.`);
    }
    date.month = m;
  }
  if (dayTrim) {
    const d = Number(dayTrim);
    if (!Number.isInteger(d) || d < 1 || d > 31) {
      throw new Error(`${label} day must be between 1 and 31.`);
    }
    date.day = d;
  }
  if (state.approximate) {
    date.approximate = true;
  }

  const hasDate = Object.keys(date).length > 0;
  return {
    date: hasDate ? date : undefined,
    place: placeTrim || undefined,
  };
}

function DatePlaceFields({
  title,
  value,
  onChange,
}: {
  title: string;
  value: DateInputsState;
  onChange: (next: DateInputsState) => void;
}) {
  return (
    <fieldset className="form-fieldset">
      <legend>{title}</legend>
      <div className="date-row">
        <label className="field">
          <span>Year</span>
          <input
            type="number"
            placeholder="YYYY"
            value={value.year}
            onChange={(e) => onChange({ ...value, year: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Month</span>
          <input
            type="number"
            min={1}
            max={12}
            placeholder="1-12"
            value={value.month}
            onChange={(e) => onChange({ ...value, month: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Day</span>
          <input
            type="number"
            min={1}
            max={31}
            placeholder="1-31"
            value={value.day}
            onChange={(e) => onChange({ ...value, day: e.target.value })}
          />
        </label>
      </div>
      <div className="form-row-inline">
        <label className="field field-grow">
          <span>Place</span>
          <input
            type="text"
            placeholder="City, State / Country"
            value={value.place}
            onChange={(e) => onChange({ ...value, place: e.target.value })}
          />
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={value.approximate}
            onChange={(e) => onChange({ ...value, approximate: e.target.checked })}
          />
          <span>Approximate (c.)</span>
        </label>
      </div>
    </fieldset>
  );
}

interface PersonEditorModalProps {
  tree: FamilyTreeData;
  mode: EditorModalMode;
  onClose: () => void;
  onSubmitPerson: (
    ref: PersonReference,
    marriage?: LifeEvent | null,
  ) => void;
  onDeletePerson?: (personId: string) => void;
}

export function PersonEditorModal({
  tree,
  mode,
  onClose,
  onSubmitPerson,
  onDeletePerson,
}: PersonEditorModalProps) {
  const editingPerson = mode.kind === 'edit-person' ? mode.person : null;
  const canLinkExisting =
    mode.kind === 'add-parent' || mode.kind === 'add-spouse' || mode.kind === 'add-child';

  const eligibleExisting = (() => {
    if (mode.kind === 'add-parent') {
      const parentFam = mode.child.famc
        ? tree.fams.find((f) => f.id === mode.child.famc)
        : null;
      return tree.indis.filter(
        (p) =>
          p.id !== mode.child.id &&
          p.id !== parentFam?.husb &&
          p.id !== parentFam?.wife,
      );
    }
    if (mode.kind === 'add-spouse') {
      return tree.indis.filter((p) => p.id !== mode.person.id);
    }
    if (mode.kind === 'add-child') {
      return tree.indis.filter((p) => p.id !== mode.parent.id && !p.famc);
    }
    return [];
  })();

  const defaultLastName =
    mode.kind === 'add-parent'
      ? mode.child.lastName
      : mode.kind === 'add-child'
        ? mode.parent.lastName
        : editingPerson?.lastName ?? '';

  const [linkMode, setLinkMode] = useState<'new' | 'existing'>('new');
  const [selectedExistingId, setSelectedExistingId] = useState<string>(
    eligibleExisting[0]?.id ?? '',
  );
  const [firstName, setFirstName] = useState(editingPerson?.firstName ?? '');
  const [lastName, setLastName] = useState(defaultLastName);
  const [maidenName, setMaidenName] = useState(editingPerson?.maidenName ?? '');
  const [sex, setSex] = useState<Sex>(editingPerson?.sex ?? 'U');
  const [birth, setBirth] = useState<DateInputsState>(toEventInputs(editingPerson?.birth));
  const [isDeceased, setIsDeceased] = useState<boolean>(Boolean(editingPerson?.death));
  const [death, setDeath] = useState<DateInputsState>(toEventInputs(editingPerson?.death));
  const [marriage, setMarriage] = useState<DateInputsState>(toEventInputs(null));
  const [bio, setBio] = useState(editingPerson?.bio ?? '');
  const [notesText, setNotesText] = useState((editingPerson?.notes ?? []).join('\n'));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalTitle = (() => {
    switch (mode.kind) {
      case 'add-standalone':
        return 'Add Person';
      case 'edit-person':
        return `Edit ${formatPersonName(mode.person)}`;
      case 'add-parent':
        return `Add Parent for ${formatPersonName(mode.child)}`;
      case 'add-spouse':
        return `Add Spouse / Partner for ${formatPersonName(mode.person)}`;
      case 'add-child':
        return `Add Child for ${formatPersonName(mode.parent)}`;
    }
  })();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const marriageEvent =
        mode.kind === 'add-spouse' ? parseEventInputs(marriage, 'Marriage') : undefined;

      if (canLinkExisting && linkMode === 'existing') {
        if (!selectedExistingId) {
          throw new Error('Please choose an existing person to link.');
        }
        onSubmitPerson({ mode: 'existing', personId: selectedExistingId }, marriageEvent);
        return;
      }

      if (!firstName.trim()) {
        throw new Error('First name is required.');
      }

      const draft: PersonDraft = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        maidenName: maidenName.trim() || null,
        sex,
        birth: parseEventInputs(birth, 'Birth'),
        death: isDeceased ? parseEventInputs(death, 'Death') ?? {} : null,
        bio: bio.trim() || null,
        notes: notesText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
      };

      onSubmitPerson({ mode: 'new', draft }, marriageEvent);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid input.');
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{modalTitle}</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {canLinkExisting && eligibleExisting.length > 0 && (
            <div className="mode-tabs" role="tablist">
              <button
                type="button"
                className={`mode-tab ${linkMode === 'new' ? 'is-active' : ''}`}
                onClick={() => setLinkMode('new')}
              >
                Create New Person
              </button>
              <button
                type="button"
                className={`mode-tab ${linkMode === 'existing' ? 'is-active' : ''}`}
                onClick={() => setLinkMode('existing')}
              >
                Link Existing Person
              </button>
            </div>
          )}

          {canLinkExisting && linkMode === 'existing' ? (
            <label className="field">
              <span>Select Person</span>
              <select
                value={selectedExistingId}
                onChange={(e) => setSelectedExistingId(e.target.value)}
              >
                {eligibleExisting.map((person) => (
                  <option key={person.id} value={person.id}>
                    {formatPersonName(person)} ({person.id})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <div className="form-grid-2">
                <label className="field">
                  <span>First Name *</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Last Name</span>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </label>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>Maiden / Birth Surname</span>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={maidenName}
                    onChange={(e) => setMaidenName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Sex</span>
                  <select value={sex} onChange={(e) => setSex(e.target.value as Sex)}>
                    <option value="U">Unspecified</option>
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                  </select>
                </label>
              </div>

              <DatePlaceFields title="Birth" value={birth} onChange={setBirth} />

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={isDeceased}
                  onChange={(e) => setIsDeceased(e.target.checked)}
                />
                <span>Deceased</span>
              </label>

              {isDeceased && (
                <DatePlaceFields title="Death" value={death} onChange={setDeath} />
              )}

              <label className="field">
                <span>Biography</span>
                <textarea
                  rows={2}
                  placeholder="Short summary..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Notes (one per line)</span>
                <textarea
                  rows={2}
                  placeholder="Optional notes"
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                />
              </label>
            </>
          )}

          {mode.kind === 'add-spouse' && (
            <DatePlaceFields title="Marriage (Optional)" value={marriage} onChange={setMarriage} />
          )}

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            {editingPerson && onDeletePerson && tree.indis.length > 1 ? (
              confirmDelete ? (
                <div className="confirm-delete-row">
                  <button
                    type="button"
                    className="danger-btn"
                    onClick={() => onDeletePerson(editingPerson.id)}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="danger-btn-outline"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} />
                  Delete Person
                </button>
              )
            ) : (
              <span />
            )}

            <div className="modal-footer-actions">
              <button type="button" className="secondary-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary-btn">
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface FamilyEventModalProps {
  family: FamilyRecord;
  titleLabel: string;
  onClose: () => void;
  onSave: (events: { marriage: LifeEvent | null; divorce: LifeEvent | null }) => void;
}

export function FamilyEventModal({
  family,
  titleLabel,
  onClose,
  onSave,
}: FamilyEventModalProps) {
  const [marriage, setMarriage] = useState<DateInputsState>(toEventInputs(family.marriage));
  const [divorce, setDivorce] = useState<DateInputsState>(toEventInputs(family.divorce));
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      onSave({
        marriage: parseEventInputs(marriage, 'Marriage'),
        divorce: parseEventInputs(divorce, 'Divorce'),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid date input.');
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Union Details"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{titleLabel}</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <DatePlaceFields title="Marriage" value={marriage} onChange={setMarriage} />
          <DatePlaceFields title="Divorce (Optional)" value={divorce} onChange={setDivorce} />

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <span />
            <div className="modal-footer-actions">
              <button type="button" className="secondary-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary-btn">
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TreeSettingsModalProps {
  tree: FamilyTreeData;
  onClose: () => void;
  onUpdateMeta: (patch: { title: string; defaultRootId: string }) => void;
  onReplaceTree: (nextTree: FamilyTreeData) => void;
  onResetBlank: (title: string) => void;
}

export function TreeSettingsModal({
  tree,
  onClose,
  onUpdateMeta,
  onReplaceTree,
  onResetBlank,
}: TreeSettingsModalProps) {
  const [title, setTitle] = useState(tree.meta.title);
  const [defaultRootId, setDefaultRootId] = useState(tree.meta.defaultRootId);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSaveMeta(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Tree title cannot be empty.');
      return;
    }
    onUpdateMeta({ title: title.trim(), defaultRootId });
  }

  function handleExport() {
    const blob = new Blob([`${JSON.stringify(tree, null, 2)}\n`], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'family-tree.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FamilyTreeData;
      if (
        !parsed ||
        parsed.schemaVersion !== 1 ||
        !parsed.meta?.title ||
        !Array.isArray(parsed.indis) ||
        parsed.indis.length === 0 ||
        !Array.isArray(parsed.fams)
      ) {
        throw new Error('JSON file does not match schemaVersion 1 family tree format.');
      }
      onReplaceTree(parsed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not import JSON file.');
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Tree Settings and Data"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Tree Settings & Data</h2>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSaveMeta} className="modal-form">
          <label className="field">
            <span>Family Tree Title</span>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <label className="field">
            <span>Default Starting Person</span>
            <select
              value={defaultRootId}
              onChange={(e) => setDefaultRootId(e.target.value)}
            >
              {tree.indis.map((person) => (
                <option key={person.id} value={person.id}>
                  {formatPersonName(person)} ({person.id})
                </option>
              ))}
            </select>
          </label>

          <div className="settings-data-actions">
            <button type="button" className="secondary-btn" onClick={handleExport}>
              <Download size={14} />
              Download JSON Backup
            </button>

            <label className="secondary-btn file-upload-btn">
              <Upload size={14} />
              Import JSON File
              <input type="file" accept=".json,application/json" onChange={handleImport} />
            </label>
          </div>

          <div className="settings-danger-zone">
            {confirmReset ? (
              <div className="confirm-delete-row">
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => onResetBlank(title.trim() || 'My Family Tree')}
                >
                  Confirm Reset to Blank Tree
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="danger-btn-outline"
                onClick={() => setConfirmReset(true)}
              >
                <Trash2 size={14} />
                Start Fresh (Blank Tree)
              </button>
            )}
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <span />
            <div className="modal-footer-actions">
              <button type="button" className="secondary-btn" onClick={onClose}>
                Close
              </button>
              <button type="submit" className="primary-btn">
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
