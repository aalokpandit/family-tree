import { describe, expect, it } from 'vitest';
import { buildTopolaGraph } from '../topolaAdapter';
import {
  addChild,
  addParent,
  addSpouse,
  addStandalonePerson,
  createBlankTree,
  deleteIndividual,
  removeRelationship,
  updateFamilyEvents,
  updateIndividual,
  updateTreeMeta,
} from '../treeMutations';

describe('treeMutations', () => {
  it('builds a multi-generation tree with clean Topola graph integrity', () => {
    let tree = createBlankTree('Pandit Sample');
    tree = updateIndividual(tree, 'I1', {
      firstName: 'Aarav',
      lastName: 'Sharma',
      sex: 'M',
      birth: { date: { year: 1985, month: 4, day: 12 }, place: 'Los Angeles, CA' },
    });

    // Add first parent -> creates F1
    const fatherRes = addParent(tree, 'I1', {
      mode: 'new',
      draft: { firstName: 'Vikram', lastName: 'Sharma', sex: 'M' },
    });
    tree = fatherRes.tree;
    expect(fatherRes.personId).toBe('I2');
    expect(tree.fams).toHaveLength(1);

    // Add second parent -> fills wife slot on F1
    const motherRes = addParent(tree, 'I1', {
      mode: 'new',
      draft: { firstName: 'Meera', lastName: 'Sharma', maidenName: 'Patel', sex: 'F' },
    });
    tree = motherRes.tree;
    expect(tree.fams).toHaveLength(1);
    expect(tree.fams[0].husb).toBe('I2');
    expect(tree.fams[0].wife).toBe('I3');

    // Adding a 3rd parent should fail cleanly
    expect(() =>
      addParent(tree, 'I1', {
        mode: 'new',
        draft: { firstName: 'Extra', lastName: 'Parent', sex: 'M' },
      }),
    ).toThrow(/already has two partners/i);

    // Add spouse + marriage -> creates F2
    const spouseRes = addSpouse(
      tree,
      'I1',
      {
        mode: 'new',
        draft: { firstName: 'Priya', lastName: 'Sharma', maidenName: 'Nair', sex: 'F' },
      },
      { date: { year: 2014, month: 11, day: 20 }, place: 'San Diego, CA' },
    );
    tree = spouseRes.tree;
    expect(tree.fams).toHaveLength(2);
    expect(spouseRes.familyId).toBe('F2');

    // Add child to F2
    const childRes = addChild(tree, 'I1', spouseRes.familyId, {
      mode: 'new',
      draft: { firstName: 'Rohan', lastName: 'Sharma', sex: 'M' },
    });
    tree = childRes.tree;
    expect(tree.indis).toHaveLength(5);
    expect(tree.fams[1].children).toEqual(['I5']);

    // Verify Topola builds the entire graph with zero problems
    const graph = buildTopolaGraph(tree);
    expect(graph.problems).toEqual([]);
  });

  it('supports adding single-parent child and linking existing individuals', () => {
    let tree = createBlankTree('Test');
    const standalone = addStandalonePerson(tree, {
      firstName: 'Child',
      lastName: 'Existing',
      sex: 'F',
    });
    tree = standalone.tree;

    const linked = addChild(tree, 'I1', null, {
      mode: 'existing',
      personId: standalone.personId,
    });
    tree = linked.tree;
    expect(tree.fams).toHaveLength(1);
    expect(tree.fams[0].children).toEqual(['I2']);
    expect(buildTopolaGraph(tree).problems).toEqual([]);
  });

  it('updates family events, meta, removes relationships, and deletes individuals safely', () => {
    let tree = createBlankTree('Original');
    tree = updateTreeMeta(tree, { title: 'Updated Family' });
    const spouseRes = addSpouse(tree, 'I1', {
      mode: 'new',
      draft: { firstName: 'Alex', lastName: 'Lee', sex: 'F' },
    });
    tree = spouseRes.tree;
    tree = updateFamilyEvents(tree, spouseRes.familyId, {
      marriage: { date: { year: 2020 }, place: 'Seattle, WA' },
    });
    expect(tree.fams[0].marriage?.place).toBe('Seattle, WA');

    // Delete default root I1 -> defaultRootId shifts to remaining person I2
    tree = deleteIndividual(tree, 'I1');
    expect(tree.indis).toHaveLength(1);
    expect(tree.meta.defaultRootId).toBe('I2');
    expect(tree.fams).toHaveLength(0);
    expect(buildTopolaGraph(tree).problems).toEqual([]);

    // Cannot delete last remaining person
    expect(() => deleteIndividual(tree, 'I2')).toThrow(/last remaining person/i);
  });

  it('removes a parent or child relationship and prunes empty families', () => {
    let tree = createBlankTree('Rel Test');
    const p1 = addParent(tree, 'I1', {
      mode: 'new',
      draft: { firstName: 'Parent', lastName: 'One', sex: 'M' },
    });
    tree = p1.tree;
    expect(tree.fams).toHaveLength(1);

    tree = removeRelationship(tree, { kind: 'parent', childId: 'I1', parentId: p1.personId });
    expect(tree.fams).toHaveLength(0);
    expect(tree.indis.find((p) => p.id === 'I1')?.famc).toBeNull();
    expect(buildTopolaGraph(tree).problems).toEqual([]);
  });
});
