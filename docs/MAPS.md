# Maps

Leaflet + OpenStreetMap standard tiles with attribution. The public OSM tile servers are a shared community resource with a usage policy: fine for a prototype and demos, **not** for production traffic. Before launch, switch `L.tileLayer` in `src/components/maps/GeoMap.tsx` to a provider whose free tier fits your volume (and keep the attribution), or self-host tiles.

* No marker offsets or random jitter. Overlapping markers are clustered (`leaflet.markercluster`) and spiderfy on zoom.
* Two precisions are drawn and described differently: *village centre (approximate)* and *exact GPS shared by the farmer*.
* The map starts on India; no state/district centres are invented. It fits the bounds of whatever verified points exist.
* The list view beside the map is always rendered and also lists places with no coordinates.
