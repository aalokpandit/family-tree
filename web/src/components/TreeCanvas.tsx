import { useCallback, useEffect, useRef } from 'react';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { Home, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  createChart,
  expanderKey,
  type Chart,
  type ChartConfig,
  type CoreTheme,
  type ExpanderKey,
  type LayoutResult,
} from 'topola/core';
import type { ModelGraph } from 'topola/model';
import {
  createCircleNodePlugin,
  createDetailedNodePlugin,
  createFancyConfig,
  createSimpleNodePlugin,
  generationScheme,
  sexScheme,
} from 'topola/presets';
import type { ChartMode, ColorSchemeMode, VisualPreset } from './TopBar';

interface TreeCanvasProps {
  graph: ModelGraph;
  rootId: string;
  defaultRootId: string;
  chartMode: ChartMode;
  visualPreset: VisualPreset;
  colorScheme: ColorSchemeMode;
  onPersonSelect: (personId: string, refocusTree: boolean) => void;
  onResetRoot: () => void;
}

export function TreeCanvas({
  graph,
  rootId,
  defaultRootId,
  chartMode,
  visualPreset,
  colorScheme,
  onPersonSelect,
  onResetRoot,
}: TreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomGroupRef = useRef<SVGGElement | null>(null);
  const chartGroupRef = useRef<SVGGElement | null>(null);
  const chartRef = useRef<Chart<CoreTheme> | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const lastLayoutRef = useRef<LayoutResult | null>(null);
  const collapsedRef = useRef<Set<ExpanderKey>>(new Set());
  const baseGenRef = useRef<number>(0);
  const hasAutoFittedRef = useRef<boolean>(false);

  const onPersonSelectRef = useRef(onPersonSelect);
  onPersonSelectRef.current = onPersonSelect;

  const fitToScreen = useCallback(() => {
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    const zoomBehavior = zoomBehaviorRef.current;
    const layout = lastLayoutRef.current;
    if (!svgEl || !containerEl || !zoomBehavior || !layout) {
      return;
    }

    const [chartW, chartH] = layout.size;
    if (chartW <= 0 || chartH <= 0) {
      return;
    }

    const rect = containerEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const padding = 48;
    const scale = Math.min(
      1.15,
      Math.max(0.15, Math.min((rect.width - padding) / chartW, (rect.height - padding) / chartH)),
    );
    const tx = (rect.width - chartW * scale) / 2;
    const ty = (rect.height - chartH * scale) / 2;
    const transform = zoomIdentity.translate(tx, ty).scale(scale);
    select(svgEl).call(zoomBehavior.transform, transform);
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const svgEl = svgRef.current;
    const zoomBehavior = zoomBehaviorRef.current;
    if (!svgEl || !zoomBehavior) {
      return;
    }
    select(svgEl).call(zoomBehavior.scaleBy, factor);
  }, []);

  // Setup d3-zoom once on mount
  useEffect(() => {
    const svgEl = svgRef.current;
    const zoomGroupEl = zoomGroupRef.current;
    if (!svgEl || !zoomGroupEl) {
      return;
    }

    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 3])
      .on('zoom', (event: { transform: ZoomTransform }) => {
        select(zoomGroupEl).attr('transform', event.transform.toString());
      });

    zoomBehaviorRef.current = behavior;
    select(svgEl).call(behavior);

    return () => {
      select(svgEl).on('.zoom', null);
      zoomBehaviorRef.current = null;
    };
  }, []);

  // Build config whenever graph, mode, preset, or colorScheme changes
  const buildConfig = useCallback((): ChartConfig<CoreTheme> => {
    const schemes =
      colorScheme === 'generation'
        ? [generationScheme()]
        : colorScheme === 'sex'
          ? [sexScheme(graph)]
          : [];

    const sharedCallbacks = {
      animate: true,
      expanders: visualPreset !== 'fancy',
      updateSvgSize: false,
      keyboard: true,
      schemes,
      onPersonClick: (info: { id: string; generation: number; event: MouseEvent }) => {
        const shouldRefocus = info.event.shiftKey || info.event.metaKey || info.event.ctrlKey;
        if (shouldRefocus) {
          baseGenRef.current = info.generation;
        }
        onPersonSelectRef.current(info.id, shouldRefocus);
      },
      onExpanderClick: (info: { nodeId: string; slot: 'indiParents' | 'spouseParents' | 'children' }) => {
        const key = expanderKey(info.nodeId, info.slot);
        if (collapsedRef.current.has(key)) {
          collapsedRef.current.delete(key);
        } else {
          collapsedRef.current.add(key);
        }
        chartRef.current?.update({
          startIndi: rootId,
          baseGeneration: baseGenRef.current,
          collapsed: new Set(collapsedRef.current),
        });
      },
      onLayout: (layout: LayoutResult) => {
        lastLayoutRef.current = layout;
        if (!hasAutoFittedRef.current) {
          hasAutoFittedRef.current = true;
          requestAnimationFrame(() => fitToScreen());
        }
      },
    };

    if (visualPreset === 'fancy') {
      return createFancyConfig({
        model: graph,
        ...sharedCallbacks,
      }) as unknown as ChartConfig<CoreTheme>;
    }

    const nodePlugin =
      visualPreset === 'simple'
        ? createSimpleNodePlugin({ model: graph })
        : visualPreset === 'circle'
          ? createCircleNodePlugin({ model: graph })
          : createDetailedNodePlugin({ model: graph, hideId: true });

    const chart = chartMode === 'relatives' ? 'relatives' : 'hourglass';
    const maxAncestorGenerations = chartMode === 'descendants' ? 0 : undefined;
    const maxDescendantGenerations = chartMode === 'ancestors' ? 0 : undefined;

    return {
      graph,
      chart,
      direction: 'down',
      maxAncestorGenerations,
      maxDescendantGenerations,
      nodePlugin: nodePlugin as ChartConfig<CoreTheme>['nodePlugin'],
      theme: {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      },
      ...sharedCallbacks,
    };
  }, [chartMode, colorScheme, fitToScreen, graph, rootId, visualPreset]);

  // Recreate or update Topola chart
  useEffect(() => {
    const chartGroupEl = chartGroupRef.current;
    if (!chartGroupEl) {
      return;
    }

    hasAutoFittedRef.current = false;
    collapsedRef.current.clear();
    baseGenRef.current = 0;

    if (chartRef.current) {
      chartRef.current.dispose();
      chartRef.current = null;
    }

    const config = buildConfig();
    const chart = createChart({
      svg: chartGroupEl,
      config,
    });
    chartRef.current = chart;
    chart.update({
      startIndi: rootId,
      baseGeneration: baseGenRef.current,
      collapsed: new Set(collapsedRef.current),
    });

    return () => {
      chart.dispose();
      if (chartRef.current === chart) {
        chartRef.current = null;
      }
    };
  }, [buildConfig, rootId]);

  return (
    <div className="canvas-shell" ref={containerRef}>
      <svg
        ref={svgRef}
        className="tree-svg"
        role="img"
        aria-label="Interactive family tree diagram"
      >
        <g ref={zoomGroupRef}>
          <g ref={chartGroupRef} />
        </g>
      </svg>

      <div className="canvas-hint">
        Drag to pan · Scroll to zoom · Click a person for details · Shift+Click to re-root
      </div>

      <div className="canvas-controls" role="toolbar" aria-label="Canvas zoom controls">
        <button
          type="button"
          className="canvas-btn"
          onClick={() => zoomBy(1.25)}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn size={17} />
        </button>
        <button
          type="button"
          className="canvas-btn"
          onClick={() => zoomBy(0.8)}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut size={17} />
        </button>
        <button
          type="button"
          className="canvas-btn"
          onClick={fitToScreen}
          title="Fit tree to screen"
          aria-label="Fit tree to screen"
        >
          <Maximize2 size={17} />
        </button>
        {rootId !== defaultRootId && (
          <button
            type="button"
            className="canvas-btn canvas-btn-accent"
            onClick={() => {
              onResetRoot();
              requestAnimationFrame(() => fitToScreen());
            }}
            title="Reset to default root person"
            aria-label="Reset to default root person"
          >
            <Home size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
