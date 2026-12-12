import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import type { SlowPeriod, TimestampGap } from '../../types/app-types';
import { getLeaflet, type LeafletNamespace } from '../../utils/leaflet';
import {
  END_MARKER_CLASS,
  GAP_END_MARKER_CLASS,
  GAP_START_MARKER_CLASS,
  MAP_MESSAGE_CLASS,
  MAP_UNAVAILABLE_MESSAGE,
  OSM_TILE_URL,
  START_MARKER_CLASS,
  addDirectionalChevrons,
  collectGapGpsPoints,
  hasGpsDataForPeriod,
  makeLabelMarker,
} from '../map-helpers';

export interface MiniMapProps {
  period: SlowPeriod;
  index: number;
  route: [number, number][];
  checkboxId?: string;
  checkboxLabelClassName?: string;
  checkboxClassName?: string;
  mapBorderClassName?: string;
  toolbarContent?: ReactNode;
}

interface MiniMapCanvasProps {
  leaflet: LeafletNamespace;
  period: SlowPeriod;
  index: number;
  route: [number, number][];
  showFullRoute: boolean;
}

export function MiniMap({
  period,
  index,
  route,
  checkboxId,
  checkboxLabelClassName = 'text-slate-700',
  checkboxClassName = 'border-slate-300',
  mapBorderClassName = 'border-slate-200',
  toolbarContent,
}: MiniMapProps): ReactElement {
  const [showFullRoute, setShowFullRoute] = useState(false);
  const leaflet = getLeaflet();
  const hasPeriodGps = hasGpsDataForPeriod(period);
  const hasFullRoute = route.length >= 2;
  const canRenderMap = hasPeriodGps && leaflet !== null;
  const canToggleFullRoute = canRenderMap && hasFullRoute;
  const isFullRouteVisible = canToggleFullRoute && showFullRoute;
  const resolvedCheckboxId = checkboxId ?? `show-route-${index + 1}`;

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <label
          className={`inline-flex items-center gap-2 text-sm ${checkboxLabelClassName}`}
          htmlFor={resolvedCheckboxId}
        >
          <input
            id={resolvedCheckboxId}
            type="checkbox"
            className={`h-4 w-4 rounded text-blue-600 shadow-sm focus:ring-blue-500 accent-blue-600 ${checkboxClassName}`}
            checked={isFullRouteVisible}
            disabled={!canToggleFullRoute}
            onChange={event => setShowFullRoute(event.target.checked)}
          />
          Show activity route on map
        </label>

        {toolbarContent}
      </div>

      <div className="mt-4">
        <div
          className={`isolate h-[320px] w-full overflow-hidden rounded-2xl border bg-white ${mapBorderClassName}`}
        >
          {!hasPeriodGps ? (
            <div className={MAP_MESSAGE_CLASS}>
              {period.isGap ? 'No GPS data available for this gap' : 'No GPS data for this period'}
            </div>
          ) : !leaflet ? (
            <div className={MAP_MESSAGE_CLASS}>{MAP_UNAVAILABLE_MESSAGE}</div>
          ) : (
            <MiniMapCanvas
              leaflet={leaflet}
              period={period}
              index={index}
              route={route}
              showFullRoute={isFullRouteVisible}
            />
          )}
        </div>
      </div>
    </>
  );
}

function MiniMapCanvas({
  leaflet,
  period,
  index,
  route,
  showFullRoute,
}: MiniMapCanvasProps): ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const periodLayerRef = useRef<LayerGroup | null>(null);
  const fullRouteLayerRef = useRef<LayerGroup | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const miniMap = leaflet.map(container, {
      zoomControl: true,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
    });

    leaflet.tileLayer(OSM_TILE_URL, { attribution: '' }).addTo(miniMap);

    const periodLayer = leaflet.layerGroup().addTo(miniMap);
    const fullRouteLayer = leaflet.layerGroup().addTo(miniMap);

    mapRef.current = miniMap;
    periodLayerRef.current = periodLayer;
    fullRouteLayerRef.current = fullRouteLayer;

    return () => {
      periodLayer.clearLayers();
      fullRouteLayer.clearLayers();
      miniMap.off();
      miniMap.remove();
      mapRef.current = null;
      periodLayerRef.current = null;
      fullRouteLayerRef.current = null;
    };
  }, [leaflet]);

  useEffect(() => {
    const miniMap = mapRef.current;
    const periodLayer = periodLayerRef.current;
    if (!miniMap || !periodLayer) {
      return;
    }

    periodLayer.clearLayers();

    if (period.isGap) {
      plotGapPeriod(leaflet, miniMap, periodLayer, period, index);
    } else {
      plotSlowPeriod(leaflet, miniMap, periodLayer, period, index);
    }
  }, [leaflet, period, index]);

  useEffect(() => {
    const fullRouteLayer = fullRouteLayerRef.current;
    if (!fullRouteLayer) {
      return;
    }

    fullRouteLayer.clearLayers();

    if (!showFullRoute || route.length < 2) {
      return;
    }

    const fullRouteLine = leaflet
      .polyline(route, {
        color: 'red',
        weight: 3,
        opacity: 0.6,
        interactive: false,
        className: 'full-route-overlay',
      })
      .addTo(fullRouteLayer);

    addDirectionalChevrons(leaflet, fullRouteLayer, fullRouteLine);
  }, [leaflet, route, showFullRoute]);

  return <div ref={containerRef} className="h-full w-full" />;
}

function plotGapPeriod(
  leaflet: LeafletNamespace,
  miniMap: LeafletMap,
  periodLayer: LayerGroup,
  period: SlowPeriod,
  index: number
): void {
  const gap = period.gapData;
  if (!gap) {
    return;
  }

  const availablePoints = collectGapGpsPoints(gap);
  if (availablePoints.length === 1) {
    plotSinglePointGap(leaflet, miniMap, periodLayer, gap, index, availablePoints[0]);
  } else if (availablePoints.length >= 2) {
    plotDualPointGap(leaflet, miniMap, periodLayer, gap, index);
  }
}

function plotSinglePointGap(
  leaflet: LeafletNamespace,
  miniMap: LeafletMap,
  periodLayer: LayerGroup,
  gap: TimestampGap,
  index: number,
  point: [number, number]
): void {
  const isStartPoint = Boolean(gap.startGpsPoint && !gap.endGpsPoint);

  makeLabelMarker(
    leaflet,
    point,
    isStartPoint
      ? {
          className: GAP_START_MARKER_CLASS,
          label: 'Gap Start',
          iconSize: [70, 25],
          popup: `Recording Gap ${index + 1} - Recording stopped here`,
        }
      : {
          className: GAP_END_MARKER_CLASS,
          label: 'Gap End',
          iconSize: [70, 25],
          popup: `Recording Gap ${index + 1} - Recording resumed here`,
        }
  ).addTo(periodLayer);

  miniMap.setView(point, 15);
}

function plotDualPointGap(
  leaflet: LeafletNamespace,
  miniMap: LeafletMap,
  periodLayer: LayerGroup,
  gap: TimestampGap,
  index: number
): void {
  if (!gap.startGpsPoint || !gap.endGpsPoint) {
    return;
  }

  makeLabelMarker(leaflet, gap.startGpsPoint, {
    className: GAP_START_MARKER_CLASS,
    label: 'Stop',
    iconSize: [40, 25],
    popup: `Recording Gap ${index + 1} - Recording stopped`,
  }).addTo(periodLayer);

  makeLabelMarker(leaflet, gap.endGpsPoint, {
    className: GAP_END_MARKER_CLASS,
    label: 'Resume',
    iconSize: [50, 25],
    popup: `Recording Gap ${index + 1} - Recording resumed`,
  }).addTo(periodLayer);

  leaflet
    .polyline([gap.startGpsPoint, gap.endGpsPoint], {
      color: '#dc3545',
      weight: 4,
      opacity: 0.7,
      dashArray: '10, 10',
    })
    .addTo(periodLayer);

  const bounds = leaflet.latLngBounds([gap.startGpsPoint, gap.endGpsPoint]);
  miniMap.fitBounds(bounds, { padding: [20, 20] });
}

function plotSlowPeriod(
  leaflet: LeafletNamespace,
  miniMap: LeafletMap,
  periodLayer: LayerGroup,
  period: SlowPeriod,
  index: number
): void {
  if (period.gpsPoints.length === 0) {
    return;
  }

  if (period.gpsPoints.length === 1) {
    const point = period.gpsPoints[0];
    leaflet.marker(point).addTo(periodLayer).bindPopup(`Slow period ${index + 1}`);
    miniMap.setView(point, 16);
    return;
  }

  const polyline = leaflet
    .polyline(period.gpsPoints, {
      color: '#ffc107',
      weight: 4,
      opacity: 0.8,
    })
    .addTo(periodLayer);

  makeLabelMarker(leaflet, period.gpsPoints[0], {
    className: START_MARKER_CLASS,
    label: 'S',
    iconSize: [20, 20],
  }).addTo(periodLayer);

  makeLabelMarker(leaflet, period.gpsPoints[period.gpsPoints.length - 1], {
    className: END_MARKER_CLASS,
    label: 'E',
    iconSize: [20, 20],
  }).addTo(periodLayer);

  miniMap.fitBounds(polyline.getBounds(), { padding: [10, 10] });
}
