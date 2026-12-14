import { useCallback, useEffect, useMemo, useState } from 'react';
import { PersonDrawer } from './components/PersonDrawer';
import {
  TopBar,
  type ChartMode,
  type ColorSchemeMode,
  type VisualPreset,
} from './components/TopBar';
import { TreeCanvas } from './components/TreeCanvas';
import { fetchCurrentUser, fetchFamilyTree } from './lib/api';
import { buildTopolaGraph } from './lib/topolaAdapter';
import type { AuthUser, FamilyTreeData } from './types/familyTree';

export function App() {
  const [tree, setTree] = useState<FamilyTreeData | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [rootId, setRootId] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>('hourglass');
  const [visualPreset, setVisualPreset] = useState<VisualPreset>('detailed');
  const [colorScheme, setColorScheme] = useState<ColorSchemeMode>('generation');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [treeResult, authUser] = await Promise.all([fetchFamilyTree(), fetchCurrentUser()]);
      setTree(treeResult.data);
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

  if (loading) {
    return (
      <div className="status-screen">
        <div className="status-card">
          <div className="spinner" aria-hidden="true" />
          <h2>Loading family tree…</h2>
          <p>Fetching encrypted tree archive securely.</p>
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

  return (
    <div className="app-shell">
      <TopBar
        tree={tree}
        user={user}
        chartMode={chartMode}
        visualPreset={visualPreset}
        colorScheme={colorScheme}
        onChartModeChange={setChartMode}
        onVisualPresetChange={setVisualPreset}
        onColorSchemeChange={setColorScheme}
        onSelectPerson={handleSelectPerson}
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
          onClose={() => setSelectedId(null)}
          onSelectPerson={handleSelectPerson}
        />
      </main>
    </div>
  );
}
