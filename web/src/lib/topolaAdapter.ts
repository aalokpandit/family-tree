import { createModelGraph, type EventRecord, type ModelData, type ModelGraph } from 'topola/model';
import type {
  DateValue,
  FamilyRecord as AppFamilyRecord,
  FamilyTreeData,
  IndividualRecord,
  LifeEvent,
} from '../types/familyTree';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function toTopolaEvent(event: LifeEvent | null | undefined): EventRecord | undefined {
  if (!event) {
    return undefined;
  }
  const hasDate = Boolean(
    event.date &&
      (event.date.year !== undefined ||
        event.date.month !== undefined ||
        event.date.day !== undefined ||
        event.date.text),
  );
  if (!hasDate && !event.place) {
    return undefined;
  }

  return {
    confirmed: true,
    place: event.place || undefined,
    date: event.date
      ? {
          qualifier: event.date.approximate ? 'ABT' : undefined,
          year: event.date.year,
          month: event.date.month,
          day: event.date.day,
          text: event.date.text,
        }
      : undefined,
  };
}

export function toTopolaModelData(tree: FamilyTreeData): ModelData {
  return {
    indis: tree.indis.map((indi) => ({
      id: indi.id,
      firstName: indi.firstName,
      lastName: indi.lastName,
      maidenName: indi.maidenName ?? undefined,
      sex: indi.sex,
      famc: indi.famc ?? undefined,
      fams: indi.fams && indi.fams.length > 0 ? [...indi.fams] : undefined,
      birth: toTopolaEvent(indi.birth),
      death: toTopolaEvent(indi.death),
      notes: indi.notes && indi.notes.length > 0 ? [...indi.notes] : undefined,
      hideId: true,
    })),
    fams: tree.fams.map((fam) => ({
      id: fam.id,
      husb: fam.husb ?? undefined,
      wife: fam.wife ?? undefined,
      children: fam.children && fam.children.length > 0 ? [...fam.children] : undefined,
      marriage: toTopolaEvent(fam.marriage),
    })),
  };
}

export function buildTopolaGraph(tree: FamilyTreeData): ModelGraph {
  return createModelGraph(toTopolaModelData(tree));
}

export function formatPersonName(indi: Pick<IndividualRecord, 'firstName' | 'lastName'>): string {
  return `${indi.firstName} ${indi.lastName}`.trim();
}

export function formatDateValue(date: DateValue | undefined): string {
  if (!date) {
    return '';
  }
  if (date.text) {
    return date.approximate ? `c. ${date.text}` : date.text;
  }
  const parts: string[] = [];
  if (date.month && date.month >= 1 && date.month <= 12) {
    parts.push(MONTH_NAMES[date.month - 1]);
  }
  if (date.day && date.month) {
    parts.push(`${date.day},`);
  }
  if (date.year !== undefined) {
    parts.push(String(date.year));
  }
  const formatted = parts.join(' ').trim();
  if (!formatted) {
    return '';
  }
  return date.approximate ? `c. ${formatted}` : formatted;
}

export function formatLifespan(indi: IndividualRecord): string {
  const birthYear = indi.birth?.date?.year;
  const deathYear = indi.death?.date?.year;
  if (birthYear === undefined && deathYear === undefined) {
    return '';
  }
  const birthLabel =
    birthYear !== undefined ? `${indi.birth?.date?.approximate ? 'c. ' : ''}${birthYear}` : '?';
  if (indi.death) {
    const deathLabel =
      deathYear !== undefined ? `${indi.death.date?.approximate ? 'c. ' : ''}${deathYear}` : '?';
    return `${birthLabel} – ${deathLabel}`;
  }
  return `b. ${birthLabel}`;
}

export function searchIndividuals(tree: FamilyTreeData, query: string): IndividualRecord[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [];
  }
  const tokens = normalized.split(/\s+/);
  return tree.indis
    .filter((indi) => {
      const haystack = [
        indi.firstName,
        indi.lastName,
        indi.maidenName ?? '',
        indi.birth?.place ?? '',
        indi.birth?.date?.year ? String(indi.birth.date.year) : '',
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    })
    .slice(0, 12);
}

export interface SpouseUnion {
  family: AppFamilyRecord;
  spouse: IndividualRecord | null;
  children: IndividualRecord[];
}

export interface PersonRelatives {
  parents: IndividualRecord[];
  siblings: IndividualRecord[];
  unions: SpouseUnion[];
}

export function getPersonRelatives(tree: FamilyTreeData, personId: string): PersonRelatives {
  const indiMap = new Map(tree.indis.map((p) => [p.id, p]));
  const famMap = new Map(tree.fams.map((f) => [f.id, f]));
  const person = indiMap.get(personId);
  if (!person) {
    return { parents: [], siblings: [], unions: [] };
  }

  const parents: IndividualRecord[] = [];
  const siblings: IndividualRecord[] = [];
  if (person.famc) {
    const parentFam = famMap.get(person.famc);
    if (parentFam) {
      if (parentFam.husb && indiMap.has(parentFam.husb)) {
        parents.push(indiMap.get(parentFam.husb)!);
      }
      if (parentFam.wife && indiMap.has(parentFam.wife)) {
        parents.push(indiMap.get(parentFam.wife)!);
      }
      for (const childId of parentFam.children ?? []) {
        if (childId !== personId && indiMap.has(childId)) {
          siblings.push(indiMap.get(childId)!);
        }
      }
    }
  }

  const unions: SpouseUnion[] = [];
  for (const famId of person.fams ?? []) {
    const fam = famMap.get(famId);
    if (!fam) continue;
    const spouseId = fam.husb === personId ? fam.wife : fam.husb;
    const spouse = spouseId ? (indiMap.get(spouseId) ?? null) : null;
    const children = (fam.children ?? [])
      .map((cid) => indiMap.get(cid))
      .filter((child): child is IndividualRecord => Boolean(child));
    unions.push({ family: fam, spouse, children });
  }

  return { parents, siblings, unions };
}
