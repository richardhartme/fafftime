import { type ReactElement, useEffect, useRef } from 'react';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import type { SlowPeriod } from '../../types/app-types';
import { getLeaflet, type LeafletNamespace } from '../../utils/leaflet';
import { formatDuration, periodDurationSeconds } from '../../utils/time-utils';
import {
  GAP_OVERLAY_MARKER_CLASS,
  MAP_MESSAGE_CLASS,
  MAP_UNAVAILABLE_MESSAGE,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  SLOW_OVERLAY_MARKER_CLASS,
  makeLabelMarker,
} from '../map-helpers';

const NO_GPS_ACTIVITY_MESSAGE = 'No GPS data found in this FIT file';

export interface ActivityMapProps {
  activityRoute: [number, number][];
  slowPeriods: SlowPeriod[];
  showOverlays: boolean;
}

interface ActivityMapCanvasProps {
  leaflet: LeafletNamespace;
  activityRoute: [number, number][];
  slowPeriods: SlowPeriod[];
  showOverlays: boolean;
}

export function ActivityMap({
  activityRoute,
  slowPeriods,
  showOverlays,
}: ActivityMapProps): ReactElement {
  const leaflet = getLeaflet();

  return (
    <div id="activity-map" className="isolate h-[360px] w-full sm:h-[420px] lg:h-[520px]">
      {activityRoute.length === 0 ? (
        <div className={MAP_MESSAGE_CLASS}>{NO_GPS_ACTIVITY_MESSAGE}</div>
      ) : !leaflet ? (
        <div className={MAP_MESSAGE_CLASS}>{MAP_UNAVAILABLE_MESSAGE}</div>
      ) : (
        <ActivityMapCanvas
          leaflet={leaflet}
          activityRoute={activityRoute}
          slowPeriods={slowPeriods}
          showOverlays={showOverlays}
        />
      )}
    </div>
  );
}

function ActivityMapCanvas({
  leaflet,
  activityRoute,
  slowPeriods,
  showOverlays,
}: ActivityMapCanvasProps): ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const routeLayerRef = useRef<LayerGroup | null>(null);
  const overlayLayerRef = useRef<LayerGroup | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const map = leaflet.map(container);
    leaflet.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION }).addTo(map);

    const routeLayer = leaflet.layerGroup().addTo(map);
    const overlayLayer = leaflet.layerGroup().addTo(map);

    mapRef.current = map;
    routeLayerRef.current = routeLayer;
    overlayLayerRef.current = overlayLayer;

    return () => {
      routeLayer.clearLayers();
      overlayLayer.clearLayers();
      map.off();
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      overlayLayerRef.current = null;
    };
  }, [leaflet]);

  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer || activityRoute.length === 0) {
      return;
    }

    routeLayer.clearLayers();

    map.setView(activityRoute[0], 13);
    const polyline = leaflet.polyline(activityRoute, { color: 'red', weight: 3 }).addTo(routeLayer);

    leaflet.marker(activityRoute[0]).addTo(routeLayer).bindPopup('Start');

    if (activityRoute.length > 1) {
      const endPoint = activityRoute[activityRoute.length - 1];
      leaflet.marker(endPoint).addTo(routeLayer).bindPopup('End');
    }

    map.fitBounds(polyline.getBounds(), { padding: [10, 10] });
  }, [leaflet, activityRoute]);

  useEffect(() => {
    const overlayLayer = overlayLayerRef.current;
    if (!overlayLayer) {
      return;
    }

    overlayLayer.clearLayers();

    if (!showOverlays) {
      return;
    }

    slowPeriods.forEach((period, index) => {
      if (period.isGap) {
        addGapOverlay(leaflet, overlayLayer, period, index);
      } else {
        addSlowPeriodOverlay(leaflet, overlayLayer, period, index);
      }
    });
  }, [leaflet, slowPeriods, showOverlays]);

  return <div ref={containerRef} className="h-full w-full" />;
}

function addGapOverlay(
  leaflet: LeafletNamespace,
  overlayLayer: LayerGroup,
  period: SlowPeriod,
  index: number
): void {
  const gap = period.gapData;
  if (!gap) {
    return;
  }

  if (gap.startGpsPoint) {
    makeLabelMarker(leaflet, gap.startGpsPoint, {
      className: GAP_OVERLAY_MARKER_CLASS,
      label: '<i class="fa-solid fa-circle-pause" aria-hidden="true"></i>',
      iconSize: [20, 20],
      popup: `Recording Gap ${index + 1}<br>Duration: ${formatDuration(periodDurationSeconds(period))}`,
    }).addTo(overlayLayer);
  }

  if (gap.startGpsPoint && gap.endGpsPoint) {
    leaflet
      .polyline([gap.startGpsPoint, gap.endGpsPoint], {
        color: '#dc3545',
        weight: 3,
        opacity: 0.8,
        dashArray: '15, 10',
      })
      .addTo(overlayLayer);
  }
}

function addSlowPeriodOverlay(
  leaflet: LeafletNamespace,
  overlayLayer: LayerGroup,
  period: SlowPeriod,
  index: number
): void {
  if (period.gpsPoints.length === 0) {
    return;
  }

  const centerPoint = period.gpsPoints[Math.floor(period.gpsPoints.length / 2)];
  makeLabelMarker(leaflet, centerPoint, {
    className: SLOW_OVERLAY_MARKER_CLASS,
    label: '<i class="fa-solid fa-stopwatch" aria-hidden="true"></i>',
    iconSize: [20, 20],
    popup: `Slow Period ${index + 1}<br>Duration: ${formatDuration(periodDurationSeconds(period))}<br>Records: ${period.recordCount}`,
  }).addTo(overlayLayer);

  if (period.gpsPoints.length > 1) {
    leaflet
      .polyline(period.gpsPoints, {
        color: '#ffc107',
        weight: 3,
        opacity: 0.9,
      })
      .addTo(overlayLayer);
  }
}
