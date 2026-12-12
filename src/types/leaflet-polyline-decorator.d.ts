// TypeScript declarations for leaflet-polylinedecorator
// Provides minimal typings so we can safely call the plugin from our codebase

import 'leaflet';

declare module 'leaflet' {
  interface DecoratorSymbol {
    buildSymbol(
      dirPoint: { pt: Point; heading: number },
      latLngs: LatLng[],
      map: Map,
      index: number,
      total: number
    ): Layer;
  }

  namespace Symbol {
    interface ArrowHeadOptions {
      pixelSize?: number;
      headAngle?: number;
      polygon?: boolean;
      pathOptions?: PathOptions;
    }

    function arrowHead(options?: ArrowHeadOptions): DecoratorSymbol;
  }

  interface PolylineDecoratorPattern {
    offset?: number | string;
    endOffset?: number | string;
    repeat?: number | string;
    symbol: DecoratorSymbol;
  }

  interface PolylineDecoratorOptions {
    patterns: PolylineDecoratorPattern[];
  }

  interface PolylineDecorator extends Layer {}

  function polylineDecorator(
    leafletObject:
      | Polyline
      | Polygon
      | Polyline[]
      | Polygon[]
      | LatLngExpression[]
      | LatLngExpression[][],
    options: PolylineDecoratorOptions
  ): PolylineDecorator;
}
