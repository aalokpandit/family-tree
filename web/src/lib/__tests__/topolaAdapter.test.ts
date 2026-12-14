import { describe, expect, it } from 'vitest';
import sampleTreeJson from '../../../../data/sample-tree.json';
import type { FamilyTreeData } from '../../types/familyTree';
import {
  buildTopolaGraph,
  formatDateValue,
  formatLifespan,
  getPersonRelatives,
  searchIndividuals,
  toTopolaModelData,
} from '../topolaAdapter';

const sampleTree = sampleTreeJson as FamilyTreeData;

describe('topolaAdapter', () => {
  it('converts sample-tree.json into Topola ModelGraph without problems', () => {
    const modelData = toTopolaModelData(sampleTree);
    expect(modelData.indis).toHaveLength(12);
    expect(modelData.fams).toHaveLength(4);

    const arthur = modelData.indis.find((p) => p.id === 'I1');
    expect(arthur?.birth?.date?.qualifier).toBe('ABT');
    expect(arthur?.birth?.date?.year).toBe(1918);
    expect(arthur?.death?.date?.year).toBe(1994);

    const graph = buildTopolaGraph(sampleTree);
    expect(graph.hasPerson('I5')).toBe(true);
    expect(graph.hasFamily('F3')).toBe(true);
    expect(graph.problems).toEqual([]);
  });

  it('formats full, partial, and approximate dates cleanly', () => {
    expect(formatDateValue({ year: 1918, approximate: true })).toBe('c. 1918');
    expect(formatDateValue({ year: 1950, month: 5, day: 14 })).toBe('May 14, 1950');
    expect(formatDateValue({ year: 2001, month: 7 })).toBe('Jul 2001');
    expect(formatDateValue(undefined)).toBe('');
  });

  it('formats lifespans for living and deceased individuals', () => {
    const arthur = sampleTree.indis.find((p) => p.id === 'I1')!;
    const david = sampleTree.indis.find((p) => p.id === 'I5')!;
    expect(formatLifespan(arthur)).toBe('c. 1918 – 1994');
    expect(formatLifespan(david)).toBe('b. 1950');
  });

  it('searches individuals by name, maiden name, place, and year', () => {
    expect(searchIndividuals(sampleTree, 'Alvarez').map((p) => p.id)).toEqual(['I3', 'I4', 'I6']);
    expect(searchIndividuals(sampleTree, 'Bennett').map((p) => p.id)).toEqual(['I2']);
    expect(searchIndividuals(sampleTree, 'Bellingham').map((p) => p.id)).toEqual(['I11', 'I12']);
    expect(searchIndividuals(sampleTree, '1981').map((p) => p.id)).toEqual(['I9']);
  });

  it('resolves parents, siblings, spouses, and children for an individual', () => {
    const rels = getPersonRelatives(sampleTree, 'I5');
    expect(rels.parents.map((p) => p.id)).toEqual(['I1', 'I2']);
    expect(rels.siblings.map((p) => p.id)).toEqual(['I7']);
    expect(rels.unions).toHaveLength(1);
    expect(rels.unions[0].spouse?.id).toBe('I6');
    expect(rels.unions[0].children.map((p) => p.id)).toEqual(['I9', 'I10']);
  });
});
