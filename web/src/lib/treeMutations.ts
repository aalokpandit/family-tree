import type {
  FamilyRecord,
  FamilyTreeData,
  IndividualRecord,
  LifeEvent,
  Sex,
} from '../types/familyTree';

export interface PersonDraft {
  firstName: string;
  lastName: string;
  maidenName?: string | null;
  sex: Sex;
  birth?: LifeEvent | null;
  death?: LifeEvent | null;
  bio?: string | null;
  notes?: string[];
}

export type PersonReference =
  | { mode: 'new'; draft: PersonDraft }
  | { mode: 'existing'; personId: string };

export type RemoveRelationAction =
  | { kind: 'parent'; childId: string; parentId: string }
  | { kind: 'spouse'; familyId: string }
  | { kind: 'child'; familyId: string; childId: string };

function cloneTree(tree: FamilyTreeData): FamilyTreeData {
  return {
    schemaVersion: 1,
    meta: { ...tree.meta },
    indis: tree.indis.map((p) => ({
      ...p,
      fams: p.fams ? [...p.fams] : [],
      notes: p.notes ? [...p.notes] : undefined,
      birth: p.birth ? { ...p.birth, date: p.birth.date ? { ...p.birth.date } : undefined } : null,
      death: p.death ? { ...p.death, date: p.death.date ? { ...p.death.date } : undefined } : null,
    })),
    fams: tree.fams.map((f) => ({
      ...f,
      children: f.children ? [...f.children] : [],
      marriage: f.marriage
        ? { ...f.marriage, date: f.marriage.date ? { ...f.marriage.date } : undefined }
        : null,
      divorce: f.divorce
        ? { ...f.divorce, date: f.divorce.date ? { ...f.divorce.date } : undefined }
        : null,
    })),
  };
}

function nextId(existingIds: string[], prefix: string): string {
  let max = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`);
  for (const id of existingIds) {
    const match = regex.exec(id);
    if (match) {
      const num = Number(match[1]);
      if (num > max) max = num;
    }
  }
  let candidate = `${prefix}${max + 1}`;
  const existingSet = new Set(existingIds);
  let counter = max + 1;
  while (existingSet.has(candidate)) {
    counter += 1;
    candidate = `${prefix}${counter}`;
  }
  return candidate;
}

export function nextIndividualId(tree: FamilyTreeData): string {
  return nextId(
    tree.indis.map((i) => i.id),
    'I',
  );
}

export function nextFamilyId(tree: FamilyTreeData): string {
  return nextId(
    tree.fams.map((f) => f.id),
    'F',
  );
}

function buildIndividualRecord(id: string, draft: PersonDraft): IndividualRecord {
  return {
    id,
    firstName: draft.firstName.trim(),
    lastName: draft.lastName.trim(),
    maidenName: draft.maidenName?.trim() || null,
    sex: draft.sex,
    birth: draft.birth ?? null,
    death: draft.death ?? null,
    famc: null,
    fams: [],
    bio: draft.bio?.trim() || null,
    notes: draft.notes ? draft.notes.map((n) => n.trim()).filter(Boolean) : [],
  };
}

function addFamToIndi(indi: IndividualRecord, famId: string): void {
  const list = indi.fams ?? [];
  if (!list.includes(famId)) {
    indi.fams = [...list, famId];
  }
}

function removeFamFromIndi(indi: IndividualRecord, famId: string): void {
  indi.fams = (indi.fams ?? []).filter((id) => id !== famId);
}

function assignPartnerSlot(fam: FamilyRecord, partner: IndividualRecord): void {
  if (fam.husb === partner.id || fam.wife === partner.id) {
    return;
  }
  if (partner.sex === 'F') {
    if (!fam.wife) {
      fam.wife = partner.id;
      return;
    }
    if (!fam.husb) {
      fam.husb = partner.id;
      return;
    }
  } else {
    if (!fam.husb) {
      fam.husb = partner.id;
      return;
    }
    if (!fam.wife) {
      fam.wife = partner.id;
      return;
    }
  }
  throw new Error('This family already has two partners assigned.');
}

function pruneEmptyFamilies(tree: FamilyTreeData): void {
  const removedFamIds = new Set<string>();
  tree.fams = tree.fams.filter((fam) => {
    const partnerCount = (fam.husb ? 1 : 0) + (fam.wife ? 1 : 0);
    const childCount = fam.children?.length ?? 0;
    const keep = partnerCount + childCount >= 2 || (partnerCount === 1 && childCount >= 1);
    if (!keep) {
      removedFamIds.add(fam.id);
    }
    return keep;
  });

  if (removedFamIds.size > 0) {
    for (const indi of tree.indis) {
      if (indi.famc && removedFamIds.has(indi.famc)) {
        indi.famc = null;
      }
      if (indi.fams) {
        indi.fams = indi.fams.filter((id) => !removedFamIds.has(id));
      }
    }
  }
}

function resolveOrCreatePerson(
  tree: FamilyTreeData,
  ref: PersonReference,
): IndividualRecord {
  if (ref.mode === 'new') {
    if (!ref.draft.firstName.trim()) {
      throw new Error('First name is required.');
    }
    const created = buildIndividualRecord(nextIndividualId(tree), ref.draft);
    tree.indis.push(created);
    return created;
  }
  const existing = tree.indis.find((p) => p.id === ref.personId);
  if (!existing) {
    throw new Error(`Person "${ref.personId}" was not found.`);
  }
  return existing;
}

export function createBlankTree(title = 'My Family Tree'): FamilyTreeData {
  return {
    schemaVersion: 1,
    meta: {
      title: title.trim() || 'My Family Tree',
      defaultRootId: 'I1',
      updatedAt: new Date().toISOString(),
    },
    indis: [
      {
        id: 'I1',
        firstName: 'First',
        lastName: 'Person',
        sex: 'U',
        birth: null,
        death: null,
        famc: null,
        fams: [],
        bio: null,
        notes: [],
      },
    ],
    fams: [],
  };
}

export function updateTreeMeta(
  tree: FamilyTreeData,
  patch: { title?: string; defaultRootId?: string },
): FamilyTreeData {
  const next = cloneTree(tree);
  if (patch.title !== undefined) {
    const trimmed = patch.title.trim();
    if (!trimmed) {
      throw new Error('Tree title cannot be empty.');
    }
    next.meta.title = trimmed;
  }
  if (patch.defaultRootId !== undefined) {
    if (!next.indis.some((i) => i.id === patch.defaultRootId)) {
      throw new Error('Default root person does not exist.');
    }
    next.meta.defaultRootId = patch.defaultRootId;
  }
  return next;
}

export function updateIndividual(
  tree: FamilyTreeData,
  personId: string,
  draft: PersonDraft,
): FamilyTreeData {
  if (!draft.firstName.trim()) {
    throw new Error('First name is required.');
  }
  const next = cloneTree(tree);
  const idx = next.indis.findIndex((p) => p.id === personId);
  if (idx === -1) {
    throw new Error(`Person "${personId}" was not found.`);
  }
  const current = next.indis[idx];
  const updated = buildIndividualRecord(personId, draft);
  updated.famc = current.famc ?? null;
  updated.fams = current.fams ? [...current.fams] : [];
  next.indis[idx] = updated;
  return next;
}

export function addStandalonePerson(
  tree: FamilyTreeData,
  draft: PersonDraft,
): { tree: FamilyTreeData; personId: string } {
  if (!draft.firstName.trim()) {
    throw new Error('First name is required.');
  }
  const next = cloneTree(tree);
  const id = nextIndividualId(next);
  next.indis.push(buildIndividualRecord(id, draft));
  return { tree: next, personId: id };
}

export function addParent(
  tree: FamilyTreeData,
  childId: string,
  parentRef: PersonReference,
): { tree: FamilyTreeData; personId: string } {
  const next = cloneTree(tree);
  const child = next.indis.find((p) => p.id === childId);
  if (!child) {
    throw new Error(`Child "${childId}" was not found.`);
  }
  if (parentRef.mode === 'existing' && parentRef.personId === childId) {
    throw new Error('A person cannot be their own parent.');
  }

  const parent = resolveOrCreatePerson(next, parentRef);

  if (child.famc) {
    const existingFam = next.fams.find((f) => f.id === child.famc);
    if (!existingFam) {
      throw new Error(`Parent family "${child.famc}" was not found.`);
    }
    if (existingFam.husb === parent.id || existingFam.wife === parent.id) {
      throw new Error('This person is already listed as a parent.');
    }
    assignPartnerSlot(existingFam, parent);
    addFamToIndi(parent, existingFam.id);
    return { tree: next, personId: parent.id };
  }

  const famId = nextFamilyId(next);
  const newFam: FamilyRecord = {
    id: famId,
    husb: null,
    wife: null,
    children: [child.id],
    marriage: null,
    divorce: null,
  };
  assignPartnerSlot(newFam, parent);
  next.fams.push(newFam);
  child.famc = famId;
  addFamToIndi(parent, famId);
  return { tree: next, personId: parent.id };
}

export function addSpouse(
  tree: FamilyTreeData,
  personId: string,
  spouseRef: PersonReference,
  marriage?: LifeEvent | null,
): { tree: FamilyTreeData; personId: string; familyId: string } {
  const next = cloneTree(tree);
  const person = next.indis.find((p) => p.id === personId);
  if (!person) {
    throw new Error(`Person "${personId}" was not found.`);
  }
  if (spouseRef.mode === 'existing' && spouseRef.personId === personId) {
    throw new Error('A person cannot be married to themselves.');
  }

  const spouse = resolveOrCreatePerson(next, spouseRef);
  const famId = nextFamilyId(next);
  const newFam: FamilyRecord = {
    id: famId,
    husb: null,
    wife: null,
    children: [],
    marriage: marriage ?? null,
    divorce: null,
  };

  if (person.sex === 'F' && spouse.sex !== 'F') {
    newFam.wife = person.id;
    newFam.husb = spouse.id;
  } else if (person.sex !== 'F' && spouse.sex === 'F') {
    newFam.husb = person.id;
    newFam.wife = spouse.id;
  } else {
    newFam.husb = person.id;
    newFam.wife = spouse.id;
  }

  next.fams.push(newFam);
  addFamToIndi(person, famId);
  addFamToIndi(spouse, famId);
  return { tree: next, personId: spouse.id, familyId: famId };
}

export function addChild(
  tree: FamilyTreeData,
  parentId: string,
  familyId: string | null,
  childRef: PersonReference,
): { tree: FamilyTreeData; personId: string; familyId: string } {
  const next = cloneTree(tree);
  const parent = next.indis.find((p) => p.id === parentId);
  if (!parent) {
    throw new Error(`Parent "${parentId}" was not found.`);
  }
  if (childRef.mode === 'existing' && childRef.personId === parentId) {
    throw new Error('A person cannot be their own child.');
  }

  const child = resolveOrCreatePerson(next, childRef);
  if (child.famc && child.famc !== familyId) {
    throw new Error('This existing person already belongs to another parent family.');
  }

  let targetFam: FamilyRecord | undefined;
  if (familyId) {
    targetFam = next.fams.find((f) => f.id === familyId);
    if (!targetFam) {
      throw new Error(`Family "${familyId}" was not found.`);
    }
  } else {
    const newFamId = nextFamilyId(next);
    targetFam = {
      id: newFamId,
      husb: null,
      wife: null,
      children: [],
      marriage: null,
      divorce: null,
    };
    assignPartnerSlot(targetFam, parent);
    next.fams.push(targetFam);
    addFamToIndi(parent, newFamId);
  }

  const children = targetFam.children ?? [];
  if (!children.includes(child.id)) {
    targetFam.children = [...children, child.id];
  }
  child.famc = targetFam.id;
  return { tree: next, personId: child.id, familyId: targetFam.id };
}

export function updateFamilyEvents(
  tree: FamilyTreeData,
  familyId: string,
  events: { marriage?: LifeEvent | null; divorce?: LifeEvent | null },
): FamilyTreeData {
  const next = cloneTree(tree);
  const fam = next.fams.find((f) => f.id === familyId);
  if (!fam) {
    throw new Error(`Family "${familyId}" was not found.`);
  }
  if (events.marriage !== undefined) {
    fam.marriage = events.marriage;
  }
  if (events.divorce !== undefined) {
    fam.divorce = events.divorce;
  }
  return next;
}

export function removeRelationship(
  tree: FamilyTreeData,
  action: RemoveRelationAction,
): FamilyTreeData {
  const next = cloneTree(tree);

  if (action.kind === 'parent') {
    const child = next.indis.find((p) => p.id === action.childId);
    const parent = next.indis.find((p) => p.id === action.parentId);
    if (!child || !child.famc) return next;
    const fam = next.fams.find((f) => f.id === child.famc);
    if (!fam) return next;
    if (fam.husb === action.parentId) fam.husb = null;
    if (fam.wife === action.parentId) fam.wife = null;
    if (parent && fam.husb !== parent.id && fam.wife !== parent.id) {
      removeFamFromIndi(parent, fam.id);
    }
    if (!fam.husb && !fam.wife) {
      fam.children = (fam.children ?? []).filter((cid) => cid !== child.id);
      child.famc = null;
    }
    pruneEmptyFamilies(next);
    return next;
  }

  if (action.kind === 'child') {
    const fam = next.fams.find((f) => f.id === action.familyId);
    const child = next.indis.find((p) => p.id === action.childId);
    if (fam) {
      fam.children = (fam.children ?? []).filter((cid) => cid !== action.childId);
    }
    if (child && child.famc === action.familyId) {
      child.famc = null;
    }
    pruneEmptyFamilies(next);
    return next;
  }

  // spouse union removal: unlink partners (and clear children's famc if union dissolves)
  const fam = next.fams.find((f) => f.id === action.familyId);
  if (!fam) return next;
  for (const indi of next.indis) {
    removeFamFromIndi(indi, fam.id);
    if (indi.famc === fam.id) {
      indi.famc = null;
    }
  }
  next.fams = next.fams.filter((f) => f.id !== fam.id);
  return next;
}

export function deleteIndividual(tree: FamilyTreeData, personId: string): FamilyTreeData {
  if (tree.indis.length <= 1) {
    throw new Error('Cannot delete the last remaining person in the tree.');
  }
  const next = cloneTree(tree);
  if (!next.indis.some((p) => p.id === personId)) {
    throw new Error(`Person "${personId}" was not found.`);
  }

  next.indis = next.indis.filter((p) => p.id !== personId);
  for (const fam of next.fams) {
    if (fam.husb === personId) fam.husb = null;
    if (fam.wife === personId) fam.wife = null;
    if (fam.children) {
      fam.children = fam.children.filter((cid) => cid !== personId);
    }
  }
  pruneEmptyFamilies(next);

  if (next.meta.defaultRootId === personId) {
    next.meta.defaultRootId = next.indis[0].id;
  }
  return next;
}
