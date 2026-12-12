import { vi } from 'vitest';
import type { LeafletNamespace } from '../../utils/leaflet';

export interface MockLayerBase {
  addedTo: unknown;
  removed: boolean;
  addTo: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
}

export interface MockMarker extends MockLayerBase {
  kind: 'marker';
  point: [number, number];
  options: Record<string, unknown> | undefined;
  popup: string | null;
  bindPopup: ReturnType<typeof vi.fn>;
}

export interface MockPolyline extends MockLayerBase {
  kind: 'polyline';
  points: [number, number][];
  options: Record<string, unknown>;
  bounds: { points: [number, number][] };
  getBounds: ReturnType<typeof vi.fn>;
}

export interface MockTileLayer extends MockLayerBase {
  kind: 'tileLayer';
  url: string;
  options: Record<string, unknown> | undefined;
}

export interface MockDecorator extends MockLayerBase {
  kind: 'decorator';
  polyline: MockPolyline;
  options: Record<string, unknown>;
}

export interface MockLayerGroup extends MockLayerBase {
  kind: 'layerGroup';
  layers: MockLayer[];
  addLayer: ReturnType<typeof vi.fn>;
  removeLayer: ReturnType<typeof vi.fn>;
  clearLayers: ReturnType<typeof vi.fn>;
}

export type MockLayer =
  | MockMarker
  | MockPolyline
  | MockTileLayer
  | MockDecorator
  | MockLayerGroup;

export interface MockMapInstance {
  container: HTMLElement | string;
  options: Record<string, unknown> | undefined;
  layers: MockLayer[];
  removed: boolean;
  setView: ReturnType<typeof vi.fn>;
  fitBounds: ReturnType<typeof vi.fn>;
  addLayer: ReturnType<typeof vi.fn>;
  removeLayer: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
}

export interface MockDivIcon {
  options: Record<string, unknown>;
}

export interface MockLeafletRig {
  leaflet: LeafletNamespace;
  maps: MockMapInstance[];
  layerGroups: MockLayerGroup[];
  tileLayers: MockTileLayer[];
  polylines: MockPolyline[];
  markers: MockMarker[];
  divIcons: MockDivIcon[];
  decorators: MockDecorator[];
  arrowHeadCalls: Record<string, unknown>[];
}

function attachToTarget(layer: MockLayer, target: unknown): void {
  layer.addedTo = target;
  if (
    target &&
    typeof target === 'object' &&
    'layers' in target &&
    Array.isArray((target as { layers: unknown[] }).layers)
  ) {
    (target as { layers: MockLayer[] }).layers.push(layer);
  }
}

export function createMockLeaflet(options: { includeDecorator?: boolean } = {}): MockLeafletRig {
  const { includeDecorator = true } = options;

  const maps: MockMapInstance[] = [];
  const layerGroups: MockLayerGroup[] = [];
  const tileLayers: MockTileLayer[] = [];
  const polylines: MockPolyline[] = [];
  const markers: MockMarker[] = [];
  const divIcons: MockDivIcon[] = [];
  const decorators: MockDecorator[] = [];
  const arrowHeadCalls: Record<string, unknown>[] = [];

  const map = vi.fn((container: HTMLElement | string, mapOptions?: Record<string, unknown>) => {
    const instance: MockMapInstance = {
      container,
      options: mapOptions,
      layers: [],
      removed: false,
      setView: vi.fn(),
      fitBounds: vi.fn(),
      addLayer: vi.fn((layer: MockLayer) => {
        instance.layers.push(layer);
        return instance;
      }),
      removeLayer: vi.fn((layer: MockLayer) => {
        instance.layers = instance.layers.filter(existing => existing !== layer);
        return instance;
      }),
      off: vi.fn(),
      remove: vi.fn(() => {
        instance.removed = true;
        return instance;
      }),
    };
    instance.setView.mockReturnValue(instance);
    instance.fitBounds.mockReturnValue(instance);
    instance.off.mockReturnValue(instance);
    maps.push(instance);
    return instance;
  });

  const layerGroup = vi.fn(() => {
    const group: MockLayerGroup = {
      kind: 'layerGroup',
      addedTo: null,
      removed: false,
      layers: [],
      addTo: vi.fn((target: unknown) => {
        attachToTarget(group, target);
        return group;
      }),
      remove: vi.fn(() => {
        group.removed = true;
        return group;
      }),
      addLayer: vi.fn((layer: MockLayer) => {
        group.layers.push(layer);
        return group;
      }),
      removeLayer: vi.fn((layer: MockLayer) => {
        group.layers = group.layers.filter(existing => existing !== layer);
        return group;
      }),
      clearLayers: vi.fn(() => {
        group.layers = [];
        return group;
      }),
    };
    layerGroups.push(group);
    return group;
  });

  const tileLayer = vi.fn((url: string, tileOptions?: Record<string, unknown>) => {
    const layer: MockTileLayer = {
      kind: 'tileLayer',
      url,
      options: tileOptions,
      addedTo: null,
      removed: false,
      addTo: vi.fn((target: unknown) => {
        attachToTarget(layer, target);
        return layer;
      }),
      remove: vi.fn(() => {
        layer.removed = true;
        return layer;
      }),
    };
    tileLayers.push(layer);
    return layer;
  });

  const polyline = vi.fn((points: [number, number][], polyOptions: Record<string, unknown> = {}) => {
    const bounds = { points };
    const layer: MockPolyline = {
      kind: 'polyline',
      points,
      options: { ...polyOptions },
      bounds,
      addedTo: null,
      removed: false,
      addTo: vi.fn((target: unknown) => {
        attachToTarget(layer, target);
        return layer;
      }),
      remove: vi.fn(() => {
        layer.removed = true;
        return layer;
      }),
      getBounds: vi.fn(() => bounds),
    };
    polylines.push(layer);
    return layer;
  });

  const marker = vi.fn((point: [number, number], markerOptions?: Record<string, unknown>) => {
    const layer: MockMarker = {
      kind: 'marker',
      point,
      options: markerOptions ? { ...markerOptions } : undefined,
      popup: null,
      addedTo: null,
      removed: false,
      addTo: vi.fn((target: unknown) => {
        attachToTarget(layer, target);
        return layer;
      }),
      remove: vi.fn(() => {
        layer.removed = true;
        return layer;
      }),
      bindPopup: vi.fn((content: string) => {
        layer.popup = content;
        return layer;
      }),
    };
    markers.push(layer);
    return layer;
  });

  const divIcon = vi.fn((iconOptions: Record<string, unknown>) => {
    const icon: MockDivIcon = { options: iconOptions };
    divIcons.push(icon);
    return icon;
  });

  const latLngBounds = vi.fn((points: [number, number][]) => ({ points }));

  const polylineDecorator = vi.fn((targetPolyline: MockPolyline, decoratorOptions: Record<string, unknown>) => {
    const layer: MockDecorator = {
      kind: 'decorator',
      polyline: targetPolyline,
      options: decoratorOptions,
      addedTo: null,
      removed: false,
      addTo: vi.fn((target: unknown) => {
        attachToTarget(layer, target);
        return layer;
      }),
      remove: vi.fn(() => {
        layer.removed = true;
        return layer;
      }),
    };
    decorators.push(layer);
    return layer;
  });

  const arrowHead = vi.fn((symbolOptions: Record<string, unknown>) => {
    arrowHeadCalls.push(symbolOptions);
    return { type: 'arrowHead', options: symbolOptions };
  });

  const mockNamespace: Record<string, unknown> = {
    map,
    layerGroup,
    tileLayer,
    polyline,
    marker,
    divIcon,
    latLngBounds,
  };

  if (includeDecorator) {
    mockNamespace.polylineDecorator = polylineDecorator;
    mockNamespace.Symbol = { arrowHead };
  }

  return {
    leaflet: mockNamespace as unknown as LeafletNamespace,
    maps,
    layerGroups,
    tileLayers,
    polylines,
    markers,
    divIcons,
    decorators,
    arrowHeadCalls,
  };
}
