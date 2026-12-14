import { Crosshair, X } from 'lucide-react';
import {
  formatDateValue,
  formatLifespan,
  formatPersonName,
  getPersonRelatives,
} from '../lib/topolaAdapter';
import type { FamilyTreeData, IndividualRecord } from '../types/familyTree';

interface PersonDrawerProps {
  tree: FamilyTreeData;
  person: IndividualRecord | null;
  currentRootId: string;
  onClose: () => void;
  onSelectPerson: (personId: string, refocusTree: boolean) => void;
}

function RelativeButton({
  person,
  onClick,
}: {
  person: IndividualRecord;
  onClick: () => void;
}) {
  const life = formatLifespan(person);
  return (
    <button type="button" className="relative-chip" onClick={onClick}>
      <span className="relative-name">{formatPersonName(person)}</span>
      {life && <span className="relative-years">{life}</span>}
    </button>
  );
}

export function PersonDrawer({
  tree,
  person,
  currentRootId,
  onClose,
  onSelectPerson,
}: PersonDrawerProps) {
  if (!person) {
    return null;
  }

  const relatives = getPersonRelatives(tree, person.id);
  const birthDate = formatDateValue(person.birth?.date);
  const deathDate = formatDateValue(person.death?.date);
  const sexLabel = person.sex === 'M' ? 'Male' : person.sex === 'F' ? 'Female' : 'Unspecified';

  return (
    <aside className="person-drawer" aria-label="Person details">
      <div className="drawer-header">
        <div>
          <h2 className="drawer-name">{formatPersonName(person)}</h2>
          {person.maidenName && person.maidenName !== person.lastName && (
            <p className="drawer-subtitle">née {person.maidenName}</p>
          )}
        </div>
        <button
          type="button"
          className="drawer-close"
          onClick={onClose}
          aria-label="Close details panel"
        >
          <X size={18} />
        </button>
      </div>

      <div className="drawer-actions">
        <button
          type="button"
          className="focus-btn"
          disabled={person.id === currentRootId}
          onClick={() => onSelectPerson(person.id, true)}
        >
          <Crosshair size={15} />
          {person.id === currentRootId ? 'Current Tree Root' : 'Focus Tree Here'}
        </button>
      </div>

      <div className="drawer-section">
        <h3>Life Events</h3>
        <dl className="facts-grid">
          <dt>Sex</dt>
          <dd>{sexLabel}</dd>

          {(birthDate || person.birth?.place) && (
            <>
              <dt>Birth</dt>
              <dd>{[birthDate, person.birth?.place].filter(Boolean).join(' · ')}</dd>
            </>
          )}

          {person.death && (
            <>
              <dt>Death</dt>
              <dd>
                {[deathDate, person.death.place].filter(Boolean).join(' · ') || 'Deceased'}
              </dd>
            </>
          )}
        </dl>
      </div>

      {person.bio && (
        <div className="drawer-section">
          <h3>Biography</h3>
          <p className="drawer-bio">{person.bio}</p>
        </div>
      )}

      {relatives.parents.length > 0 && (
        <div className="drawer-section">
          <h3>Parents</h3>
          <div className="relative-list">
            {relatives.parents.map((parent) => (
              <RelativeButton
                key={parent.id}
                person={parent}
                onClick={() => onSelectPerson(parent.id, false)}
              />
            ))}
          </div>
        </div>
      )}

      {relatives.unions.map((union) => {
        const marriageDate = formatDateValue(union.family.marriage?.date);
        const marriageMeta = [marriageDate, union.family.marriage?.place]
          .filter(Boolean)
          .join(' · ');
        return (
          <div className="drawer-section" key={union.family.id}>
            <h3>{union.spouse ? 'Spouse & Children' : 'Family'}</h3>
            {marriageMeta && <p className="union-meta">Married: {marriageMeta}</p>}
            {union.spouse && (
              <div className="relative-list">
                <RelativeButton
                  person={union.spouse}
                  onClick={() => onSelectPerson(union.spouse!.id, false)}
                />
              </div>
            )}
            {union.children.length > 0 && (
              <div className="relative-list nested-children">
                {union.children.map((child) => (
                  <RelativeButton
                    key={child.id}
                    person={child}
                    onClick={() => onSelectPerson(child.id, false)}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}

      {relatives.siblings.length > 0 && (
        <div className="drawer-section">
          <h3>Siblings</h3>
          <div className="relative-list">
            {relatives.siblings.map((sib) => (
              <RelativeButton
                key={sib.id}
                person={sib}
                onClick={() => onSelectPerson(sib.id, false)}
              />
            ))}
          </div>
        </div>
      )}

      {person.notes && person.notes.length > 0 && (
        <div className="drawer-section">
          <h3>Notes</h3>
          <ul className="notes-list">
            {person.notes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
