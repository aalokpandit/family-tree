import { Crosshair, Pencil, Plus, Unlink, X } from 'lucide-react';
import {
  formatDateValue,
  formatLifespan,
  formatPersonName,
  getPersonRelatives,
} from '../lib/topolaAdapter';
import type { RemoveRelationAction } from '../lib/treeMutations';
import type { FamilyRecord, FamilyTreeData, IndividualRecord } from '../types/familyTree';

interface PersonDrawerProps {
  tree: FamilyTreeData;
  person: IndividualRecord | null;
  currentRootId: string;
  canEdit: boolean;
  onClose: () => void;
  onSelectPerson: (personId: string, refocusTree: boolean) => void;
  onEditPerson: (person: IndividualRecord) => void;
  onAddParent: (child: IndividualRecord) => void;
  onAddSpouse: (person: IndividualRecord) => void;
  onAddChild: (parent: IndividualRecord, familyId: string | null) => void;
  onEditFamily: (family: FamilyRecord, titleLabel: string) => void;
  onRemoveRelation: (action: RemoveRelationAction) => void;
}

function RelativeButton({
  person,
  onClick,
  onUnlink,
}: {
  person: IndividualRecord;
  onClick: () => void;
  onUnlink?: () => void;
}) {
  const life = formatLifespan(person);
  return (
    <div className="relative-row">
      <button type="button" className="relative-chip" onClick={onClick}>
        <span className="relative-name">{formatPersonName(person)}</span>
        {life && <span className="relative-years">{life}</span>}
      </button>
      {onUnlink && (
        <button
          type="button"
          className="unlink-btn"
          onClick={onUnlink}
          title={`Unlink ${formatPersonName(person)}`}
          aria-label={`Unlink ${formatPersonName(person)}`}
        >
          <Unlink size={13} />
        </button>
      )}
    </div>
  );
}

export function PersonDrawer({
  tree,
  person,
  currentRootId,
  canEdit,
  onClose,
  onSelectPerson,
  onEditPerson,
  onAddParent,
  onAddSpouse,
  onAddChild,
  onEditFamily,
  onRemoveRelation,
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
        {canEdit && (
          <button
            type="button"
            className="edit-person-btn"
            onClick={() => onEditPerson(person)}
          >
            <Pencil size={14} />
            Edit Details
          </button>
        )}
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

      {(relatives.parents.length > 0 || canEdit) && (
        <div className="drawer-section">
          <div className="section-header-row">
            <h3>Parents</h3>
            {canEdit && relatives.parents.length < 2 && (
              <button
                type="button"
                className="mini-action-btn"
                onClick={() => onAddParent(person)}
              >
                <Plus size={12} />
                Add Parent
              </button>
            )}
          </div>
          {relatives.parents.length > 0 ? (
            <div className="relative-list">
              {relatives.parents.map((parent) => (
                <RelativeButton
                  key={parent.id}
                  person={parent}
                  onClick={() => onSelectPerson(parent.id, false)}
                  onUnlink={
                    canEdit
                      ? () =>
                          onRemoveRelation({
                            kind: 'parent',
                            childId: person.id,
                            parentId: parent.id,
                          })
                      : undefined
                  }
                />
              ))}
            </div>
          ) : (
            <p className="empty-hint">No parents linked yet.</p>
          )}
        </div>
      )}

      {(relatives.unions.length > 0 || canEdit) && (
        <div className="drawer-section">
          <div className="section-header-row">
            <h3>Spouses & Children</h3>
            {canEdit && (
              <div className="section-actions">
                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={() => onAddSpouse(person)}
                >
                  <Plus size={12} />
                  Add Spouse
                </button>
                {relatives.unions.length === 0 && (
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => onAddChild(person, null)}
                  >
                    <Plus size={12} />
                    Add Child
                  </button>
                )}
              </div>
            )}
          </div>

          {relatives.unions.length === 0 && (
            <p className="empty-hint">No spouse or children linked yet.</p>
          )}

          {relatives.unions.map((union) => {
            const marriageDate = formatDateValue(union.family.marriage?.date);
            const marriageMeta = [marriageDate, union.family.marriage?.place]
              .filter(Boolean)
              .join(' · ');
            const divorceDate = formatDateValue(union.family.divorce?.date);
            const divorceMeta = [divorceDate, union.family.divorce?.place]
              .filter(Boolean)
              .join(' · ');
            const unionLabel = union.spouse
              ? `Union with ${formatPersonName(union.spouse)}`
              : `Family (${union.family.id})`;

            return (
              <div className="union-block" key={union.family.id}>
                <div className="union-header-row">
                  <span className="union-meta">
                    {marriageMeta ? `Married: ${marriageMeta}` : unionLabel}
                    {divorceMeta ? ` · Divorced: ${divorceMeta}` : ''}
                  </span>
                  {canEdit && (
                    <div className="section-actions">
                      <button
                        type="button"
                        className="mini-action-btn"
                        onClick={() => onEditFamily(union.family, unionLabel)}
                      >
                        <Pencil size={11} />
                        Union
                      </button>
                      <button
                        type="button"
                        className="mini-action-btn"
                        onClick={() => onAddChild(person, union.family.id)}
                      >
                        <Plus size={11} />
                        Child
                      </button>
                    </div>
                  )}
                </div>

                {union.spouse && (
                  <div className="relative-list">
                    <RelativeButton
                      person={union.spouse}
                      onClick={() => onSelectPerson(union.spouse!.id, false)}
                      onUnlink={
                        canEdit
                          ? () =>
                              onRemoveRelation({
                                kind: 'spouse',
                                familyId: union.family.id,
                              })
                          : undefined
                      }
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
                        onUnlink={
                          canEdit
                            ? () =>
                                onRemoveRelation({
                                  kind: 'child',
                                  familyId: union.family.id,
                                  childId: child.id,
                                })
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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
