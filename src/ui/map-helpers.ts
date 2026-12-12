import type {
  Layer,
  LayerGroup,
  Map as LeafletMap,
  Marker,
  Polyline as LeafletPolyline,
  PolylineOptions,
} from 'leaflet';
import type { SlowPeriod, TimestampGap } from '../types/app-types';
import type { LeafletNamespace } from '../utils/leaflet';

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const GAP_OVERLAY_MARKER_CLASS =
  'flex h-[20px] w-[20px] items-center justify-center rounded-full bg-slate-500 text-[12px] text-white shadow-md';
export const SLOW_OVERLAY_MARKER_CLASS =
  'flex h-[20px] w-[20px] items-center justify-center rounded-full bg-amber-400 text-[12px] text-white shadow-md';
export const GAP_START_MARKER_CLASS =
  'flex items-center justify-center rounded border border-white bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white';
export const GAP_END_MARKER_CLASS =
  'flex items-center justify-center rounded border border-white bg-green-600 px-1.5 py-0.5 text-[11px] font-bold text-white';
export const START_MARKER_CLASS =
  'flex h-[20px] w-[20px] items-center justify-center rounded-full bg-green-600 text-[12px] font-bold text-white';
export const END_MARKER_CLASS =
  'flex h-[20px] w-[20px] items-center justify-center rounded-full bg-red-600 text-[12px] font-bold text-white';

export const MAP_MESSAGE_CLASS = 'flex h-full items-center justify-center italic text-gray-500';
export const MAP_UNAVAILABLE_MESSAGE = 'Map unavailable — failed to load mapping library.';

export interface LabelMarkerOptions {
  className: string;
  label: string;
  iconSize: [number, number];
  popup?: string;
}

/**
 * Creates a styled Leaflet divIcon marker with an optional bound popup.
 */
export function makeLabelMarker(
  leaflet: LeafletNamespace,
  point: [number, number],
  options: LabelMarkerOptions
): Marker {
  const marker = leaflet.marker(point, {
    icon: leaflet.divIcon({
      className: options.className,
      html: `<div class="${options.className}">${options.label}</div>`,
      iconSize: options.iconSize,
    }),
  });

  if (options.popup) {
    marker.bindPopup(options.popup);
  }

  return marker;
}

/**
 * Adds directional arrow chevrons along a polyline when leaflet-polylinedecorator is loaded.
 */
export function addDirectionalChevrons(
  leaflet: LeafletNamespace,
  target: LeafletMap | LayerGroup,
  polyline: LeafletPolyline
): Layer | null {
  if (
    typeof leaflet.polylineDecorator !== 'function' ||
    !leaflet.Symbol ||
    typeof leaflet.Symbol.arrowHead !== 'function'
  ) {
    return null;
  }

  const polylineOptions = polyline.options as PolylineOptions;
  const arrowColor = polylineOptions.color ?? '#3388ff';
  const arrowWeight = polylineOptions.weight ?? 3;
  const arrowOpacity = polylineOptions.opacity ?? 0.9;

  const decorator = leaflet.polylineDecorator(polyline, {
    patterns: [
      {
        offset: 25,
        repeat: 240,
        symbol: leaflet.Symbol.arrowHead({
          pixelSize: Math.max(10, arrowWeight * 3),
          polygon: false,
          pathOptions: {
            color: arrowColor,
            weight: arrowWeight,
            opacity: arrowOpacity,
          },
        }),
      },
    ],
  });

  decorator.addTo(target);
  return decorator;
}

/**
 * Collects the available GPS endpoints for a recording gap.
 */
export function collectGapGpsPoints(gap: TimestampGap): [number, number][] {
  const availablePoints: [number, number][] = [];
  if (gap.startGpsPoint) availablePoints.push(gap.startGpsPoint);
  if (gap.endGpsPoint) availablePoints.push(gap.endGpsPoint);
  return availablePoints;
}

/**
 * Returns true if the slow period or recording gap has at least one GPS coordinate to plot.
 */
export function hasGpsDataForPeriod(period: SlowPeriod): boolean {
  if (period.isGap) {
    return Boolean(period.gapData?.startGpsPoint || period.gapData?.endGpsPoint);
  }
  return period.gpsPoints.length > 0;
}
