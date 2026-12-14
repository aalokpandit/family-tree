import { useCallback, useEffect, useMemo, useState } from 'react';
import { PersonDrawer } from './components/PersonDrawer';
import {
  FamilyEventModal,
  PersonEditorModal,
  TreeSettingsModal,
  type EditorModalMode,
} from './components/PersonEditorModal';
import {
  TopBar,
  type ChartMode,
  type ColorSchemeMode,
  type SaveState,
  type VisualPreset,
} from './components/TopBar';
import { TreeCanvas } from './components/TreeCanvas';
import { fetchCurrentUser, fetchFamilyTree, saveFamilyTree } from './lib/api';
import { buildTopolaGraph } from './lib/topolaAdapter';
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
  type PersonReference,
  type RemoveRelationAction,
} from './lib/treeMutations';
import type { AuthUser, FamilyRecord, FamilyTreeData, LifeEvent } from './types/familyTree';

export function App() {
  const [tree, setTree] = useState<FamilyTreeData | null>(null);
  const [etag, setEtag] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [rootId, setRootId] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>('hourglass');
  const [visualPreset, setVisualPreset] = useState<VisualPreset>('detailed');
  const [colorScheme, setColorScheme] = useState<ColorSchemeMode>('generation');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editorModal, setEditorModal] = useState<EditorModalMode | null>(null);
  const [familyModal, setFamilyModal] = useState<{
    family: FamilyRecord;
    titleLabel: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [treeResult, authUser] = await Promise.all([fetchFamilyTree(), fetchCurrentUser()]);
      setTree(treeResult.data);
      setEtag(treeResult.etag);
      setUser(authUser);
      const initialRoot =
        treeResult.data.meta.defaultRootId || treeResult.data.indis[0]?.id || '';
      setRootId(initialRoot);
      setSelectedId(initialRoot || null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load family tree.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const persistTree = useCallback(
    async (nextTree: FamilyTreeData, expectedEtag: string | null) => {
      setSaveState('saving');
      setSaveError(null);
      try {
        const result = await saveFamilyTree(nextTree, expectedEtag);
        setEtag(result.etag);
        setSaveState('saved');
      } catch (err: unknown) {
        setSaveState('error');
        setSaveError(err instanceof Error ? err.message : 'Failed to save changes.');
      }
    },
    [],
  );

  const applyTreeChange = useCallback(
    (nextTree: FamilyTreeData, nextSelectedId?: string | null, nextRootId?: string) => {
      setTree(nextTree);
      if (nextSelectedId !== undefined) {
        setSelectedId(nextSelectedId);
      }
      if (nextRootId !== undefined) {
        setRootId(nextRootId);
      } else if (!nextTree.indis.some((p) => p.id === rootId)) {
        setRootId(nextTree.meta.defaultRootId || nextTree.indis[0]?.id || '');
      }
      void persistTree(nextTree, etag);
    },
    [etag, persistTree, rootId],
  );

  const graph = useMemo(() => {
    if (!tree) return null;
    return buildTopolaGraph(tree);
  }, [tree]);

  const selectedPerson = useMemo(() => {
    if (!tree || !selectedId) return null;
    return tree.indis.find((p) => p.id === selectedId) ?? null;
  }, [tree, selectedId]);

  const handleSelectPerson = useCallback((personId: string, refocusTree: boolean) => {
    setSelectedId(personId);
    if (refocusTree) {
      setRootId(personId);
    }
  }, []);

  const handleResetRoot = useCallback(() => {
    if (!tree) return;
    const defaultId = tree.meta.defaultRootId || tree.indis[0]?.id || '';
    setRootId(defaultId);
    setSelectedId(defaultId || null);
  }, [tree]);

  const handleSubmitEditor = useCallback(
    (ref: PersonReference, marriage?: LifeEvent | null) => {
      if (!tree || !editorModal) return;

      if (editorModal.kind === 'add-standalone') {
        if (ref.mode !== 'new') return;
        const res = addStandalonePerson(tree, ref.draft);
        applyTreeChange(res.tree, res.personId, res.personId);
      } else if (editorModal.kind === 'edit-person') {
        if (ref.mode !== 'new') return;
        const nextTree = updateIndividual(tree, editorModal.person.id, ref.draft);
        applyTreeChange(nextTree, editorModal.person.id);
      } else if (editorModal.kind === 'add-parent') {
        const res = addParent(tree, editorModal.child.id, ref);
        applyTreeChange(res.tree, editorModal.child.id);
      } else if (editorModal.kind === 'add-spouse') {
        const res = addSpouse(tree, editorModal.person.id, ref, marriage ?? null);
        applyTreeChange(res.tree, editorModal.person.id);
      } else if (editorModal.kind === 'add-child') {
        const res = addChild(tree, editorModal.parent.id, editorModal.familyId, ref);
        applyTreeChange(res.tree, res.personId);
      }

      setEditorModal(null);
    },
    [applyTreeChange, editorModal, tree],
  );

  const handleDeletePerson = useCallback(
    (personId: string) => {
      if (!tree) return;
      const nextTree = deleteIndividual(tree, personId);
      const fallbackId = nextTree.meta.defaultRootId || nextTree.indis[0]?.id || '';
      applyTreeChange(nextTree, fallbackId || null, fallbackId);
      setEditorModal(null);
    },
    [applyTreeChange, tree],
  );

  const handleRemoveRelation = useCallback(
    (action: RemoveRelationAction) => {
      if (!tree) return;
      const nextTree = removeRelationship(tree, action);
      applyTreeChange(nextTree, selectedId);
    },
    [applyTreeChange, selectedId, tree],
  );

  if (loading) {
    return (
      <div className="status-screen">
        <div className="status-card">
          <div className="spinner" aria-hidden="true" />
          <h2>Loading family tree…</h2>
          <p>Fetching family tree archive securely.</p>
        </div>
      </div>
    );
  }

  if (error || !tree || !graph) {
    return (
      <div className="status-screen">
        <div className="status-card">
          <h2>Could not load family tree</h2>
          <p className="error-text">{error ?? 'Missing tree data.'}</p>
          <button type="button" className="retry-btn" onClick={() => void loadData()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const canEdit = Boolean(user?.canEdit);

  return (
    <div className="app-shell">
      <TopBar
        tree={tree}
        user={user}
        canEdit={canEdit}
        saveState={saveState}
        saveError={saveError}
        chartMode={chartMode}
        visualPreset={visualPreset}
        colorScheme={colorScheme}
        onChartModeChange={setChartMode}
        onVisualPresetChange={setVisualPreset}
        onColorSchemeChange={setColorScheme}
        onSelectPerson={handleSelectPerson}
        onAddPerson={() => setEditorModal({ kind: 'add-standalone' })}
        onOpenSettings={() => setSettingsOpen(true)}
        onRetrySave={() => void persistTree(tree, etag)}
      />

      <main className="workspace">
        <TreeCanvas
          graph={graph}
          rootId={rootId}
          defaultRootId={tree.meta.defaultRootId}
          chartMode={chartMode}
          visualPreset={visualPreset}
          colorScheme={colorScheme}
          onPersonSelect={handleSelectPerson}
          onResetRoot={handleResetRoot}
        />

        <PersonDrawer
          tree={tree}
          person={selectedPerson}
          currentRootId={rootId}
          canEdit={canEdit}
          onClose={() => setSelectedId(null)}
          onSelectPerson={handleSelectPerson}
          onEditPerson={(person) => setEditorModal({ kind: 'edit-person', person })}
          onAddParent={(child) => setEditorModal({ kind: 'add-parent', child })}
          onAddSpouse={(person) => setEditorModal({ kind: 'add-spouse', person })}
          onAddChild={(parent, familyId) =>
            setEditorModal({ kind: 'add-child', parent, familyId })
          }
          onEditFamily={(family, titleLabel) => setFamilyModal({ family, titleLabel })}
          onRemoveRelation={handleRemoveRelation}
        />
      </main>

      {editorModal && (
        <PersonEditorModal
          tree={tree}
          mode={editorModal}
          onClose={() => setEditorModal(null)}
          onSubmitPerson={handleSubmitEditor}
          onDeletePerson={handleDeletePerson}
        />
      )}

      {familyModal && (
        <FamilyEventModal
          family={familyModal.family}
          titleLabel={familyModal.titleLabel}
          onClose={() => setFamilyModal(null)}
          onSave={(events) => {
            const nextTree = updateFamilyEvents(tree, familyModal.family.id, events);
            applyTreeChange(nextTree, selectedId);
            setFamilyModal(null);
          }}
        />
      )}

      {settingsOpen && (
        <TreeSettingsModal
          tree={tree}
          onClose={() => setSettingsOpen(false)}
          onUpdateMeta={(patch) => {
            const nextTree = updateTreeMeta(tree, patch);
            applyTreeChange(nextTree, patch.defaultRootId, patch.defaultRootId);
            setSettingsOpen(false);
          }}
          onReplaceTree={(nextTree) => {
            const nextRoot = nextTree.meta.defaultRootId || nextTree.indis[0]?.id || '';
            applyTreeChange(nextTree, nextRoot || null, nextRoot);
            setSettingsOpen(false);
          }}
          onResetBlank={(title) => {
            const blank = createBlankTree(title);
            applyTreeChange(blank, 'I1', 'I1');
            setSettingsOpen(false);
          }}
        />
      )}
    </div>
  );
}
