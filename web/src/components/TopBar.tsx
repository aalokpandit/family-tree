import { useEffect, useRef, useState } from 'react';
import { LogOut, Search, Trees, User } from 'lucide-react';
import { formatLifespan, formatPersonName, searchIndividuals } from '../lib/topolaAdapter';
import type { AuthUser, FamilyTreeData, IndividualRecord } from '../types/familyTree';

export type ChartMode = 'hourglass' | 'ancestors' | 'descendants' | 'relatives';
export type VisualPreset = 'detailed' | 'simple' | 'circle' | 'fancy';
export type ColorSchemeMode = 'generation' | 'sex' | 'none';

interface TopBarProps {
  tree: FamilyTreeData;
  user: AuthUser | null;
  chartMode: ChartMode;
  visualPreset: VisualPreset;
  colorScheme: ColorSchemeMode;
  onChartModeChange: (mode: ChartMode) => void;
  onVisualPresetChange: (preset: VisualPreset) => void;
  onColorSchemeChange: (scheme: ColorSchemeMode) => void;
  onSelectPerson: (personId: string, refocusTree: boolean) => void;
}

export function TopBar({
  tree,
  user,
  chartMode,
  visualPreset,
  colorScheme,
  onChartModeChange,
  onVisualPresetChange,
  onColorSchemeChange,
  onSelectPerson,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const matches: IndividualRecord[] = query.trim() ? searchIndividuals(tree, query) : [];

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handlePickPerson(person: IndividualRecord) {
    setQuery('');
    setIsSearchOpen(false);
    onSelectPerson(person.id, true);
  }

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand-icon" aria-hidden="true">
          <Trees size={18} />
        </div>
        <div className="brand-text">
          <h1 className="brand-title">{tree.meta.title}</h1>
          <span className="brand-subtitle">
            {tree.indis.length} people · {tree.fams.length} families
          </span>
        </div>
      </div>

      <div className="search-wrap" ref={searchContainerRef}>
        <Search size={15} className="search-icon" aria-hidden="true" />
        <input
          type="search"
          className="search-input"
          placeholder="Search person, place, or birth year..."
          aria-label="Search family tree"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsSearchOpen(true);
          }}
          onFocus={() => setIsSearchOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches.length > 0) {
              handlePickPerson(matches[0]);
            } else if (e.key === 'Escape') {
              setIsSearchOpen(false);
            }
          }}
        />
        {isSearchOpen && query.trim().length > 0 && (
          <div className="search-results" role="listbox" aria-label="Search results">
            {matches.length === 0 ? (
              <div className="search-empty">No matching individuals found</div>
            ) : (
              matches.map((person) => {
                const lifespan = formatLifespan(person);
                return (
                  <button
                    key={person.id}
                    type="button"
                    className="search-result-item"
                    onClick={() => handlePickPerson(person)}
                  >
                    <span className="search-result-name">{formatPersonName(person)}</span>
                    <span className="search-result-meta">
                      {[lifespan, person.birth?.place].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      <div className="topbar-controls">
        <label className="control-group">
          <span className="control-label">View</span>
          <select
            className="control-select"
            value={chartMode}
            onChange={(e) => onChartModeChange(e.target.value as ChartMode)}
            aria-label="Chart layout"
          >
            <option value="hourglass">Hourglass</option>
            <option value="relatives">All Relatives</option>
            <option value="ancestors">Ancestors</option>
            <option value="descendants">Descendants</option>
          </select>
        </label>

        <label className="control-group">
          <span className="control-label">Style</span>
          <select
            className="control-select"
            value={visualPreset}
            onChange={(e) => onVisualPresetChange(e.target.value as VisualPreset)}
            aria-label="Node style"
          >
            <option value="detailed">Detailed</option>
            <option value="simple">Simple</option>
            <option value="circle">Circle</option>
            <option value="fancy">Fancy Tree</option>
          </select>
        </label>

        <label className="control-group">
          <span className="control-label">Colors</span>
          <select
            className="control-select"
            value={colorScheme}
            onChange={(e) => onColorSchemeChange(e.target.value as ColorSchemeMode)}
            aria-label="Color scheme"
          >
            <option value="generation">Generation</option>
            <option value="sex">Sex</option>
            <option value="none">Minimal</option>
          </select>
        </label>

        {user && (
          <div className="user-pill" title={`Signed in via ${user.identityProvider}`}>
            <User size={14} aria-hidden="true" />
            <span className="user-name">{user.userDetails}</span>
            {user.identityProvider !== 'local-dev' && (
              <a className="logout-link" href="/logout" title="Sign out">
                <LogOut size={14} />
              </a>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
