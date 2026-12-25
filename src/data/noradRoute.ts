import type { RouteStop } from '../telemetry/types';

/**
 * Curated NORAD-style 24-hour global flight path following midnight westward
 * from the North Pole -> International Date Line -> Oceania -> Asia -> Europe
 * -> Africa -> Americas -> North Pole.
 */
const RAW_STOPS: Array<Omit<RouteStop, 'arrivalOffsetSec' | 'giftsCumulative'>> = [
  { id: 'north-pole-dep', city: 'Polo Norte', country: 'Ártico', lat: 90.0, lng: 0.0, fact: 'Taller de Santa despega bajo escolta de radar North Warning System.' },
  { id: 'provideniya', city: 'Provideniya', country: 'Rusia', lat: 64.43, lng: -173.23, fact: 'Primer contacto de radar confirmado cerca del Estrecho de Bering.' },
  { id: 'anadyr', city: 'Anadyr', country: 'Rusia', lat: 64.73, lng: 177.51, fact: 'Vientos árticos favorables impulsan el trineo a gran altitud.' },
  { id: 'kiritimati', city: 'Kiritimati', country: 'Kiribati', lat: 1.87, lng: -157.4, fact: 'Una de las primeras islas habitadas en recibir la Navidad.' },
  { id: 'apia', city: 'Apia', country: 'Samoa', lat: -13.83, lng: -171.77, fact: 'Primeras entregas masivas en el Pacífico Sur.' },
  { id: 'suva', city: 'Suva', country: 'Fiyi', lat: -18.14, lng: 178.44, fact: 'Satélites geoestacionarios confirman destello infrarrojo de Rodolfo.' },
  { id: 'auckland', city: 'Auckland', country: 'Nueva Zelanda', lat: -36.85, lng: 174.76, fact: 'Cielo despejado sobre la Sky Tower para el sobrevuelo.' },
  { id: 'wellington', city: 'Wellington', country: 'Nueva Zelanda', lat: -41.29, lng: 174.78, fact: 'Entrega completada pese a las ráfagas del estrecho de Cook.' },
  { id: 'sydney', city: 'Sídney', country: 'Australia', lat: -33.87, lng: 151.21, fact: 'Avistamiento confirmado frente a la Ópera y el Harbour Bridge.' },
  { id: 'melbourne', city: 'Melbourne', country: 'Australia', lat: -37.81, lng: 144.96, fact: 'Millones de regalos entregados en el sureste australiano.' },
  { id: 'port-moresby', city: 'Port Moresby', country: 'Papúa Nueva Guinea', lat: -9.44, lng: 147.18, fact: 'Trayectoria ascendente rumbo al Pacífico Occidental.' },
  { id: 'tokyo', city: 'Tokio', country: 'Japón', lat: 35.68, lng: 139.65, fact: 'Avistamiento térmico sobre la bahía de Tokio.' },
  { id: 'osaka', city: 'Osaka', country: 'Japón', lat: 34.69, lng: 135.5, fact: 'Velocidad hipersónica mantenida entre Kansai y la costa.' },
  { id: 'seoul', city: 'Seúl', country: 'Corea del Sur', lat: 37.57, lng: 126.98, fact: 'Sensores ópticos rastrean el trineo cruzando el río Han.' },
  { id: 'beijing', city: 'Pekín', country: 'China', lat: 39.9, lng: 116.41, fact: 'Cruce nocturno sobre la Gran Muralla.' },
  { id: 'shanghai', city: 'Shanghái', country: 'China', lat: 31.23, lng: 121.47, fact: 'Entrega en tiempo récord sobre el distrito de Pudong.' },
  { id: 'manila', city: 'Manila', country: 'Filipinas', lat: 14.6, lng: 120.98, fact: 'Paso cálido por el archipiélago filipino.' },
  { id: 'singapore', city: 'Singapur', country: 'Singapur', lat: 1.35, lng: 103.82, fact: 'Pausa ultracorta cerca del ecuador.' },
  { id: 'bangkok', city: 'Bangkok', country: 'Tailandia', lat: 13.76, lng: 100.5, fact: 'El trineo mantiene rumbo noroeste sobre Indochina.' },
  { id: 'delhi', city: 'Nueva Delhi', country: 'India', lat: 28.61, lng: 77.21, fact: 'Incremento masivo en el contador global de regalos.' },
  { id: 'mumbai', city: 'Bombay', country: 'India', lat: 19.08, lng: 72.88, fact: 'Rodolfo lidera el giro sobre el mar Arábigo.' },
  { id: 'dubai', city: 'Dubái', country: 'Emiratos Árabes', lat: 25.2, lng: 55.27, fact: 'Sobrevuelo justo por encima de la punta del Burj Khalifa.' },
  { id: 'nairobi', city: 'Nairobi', country: 'Kenia', lat: -1.29, lng: 36.82, fact: 'Primera gran escala en África Oriental.' },
  { id: 'cape-town', city: 'Ciudad del Cabo', country: 'Sudáfrica', lat: -33.92, lng: 18.42, fact: 'Lectura de radar limpia sobre Table Mountain.' },
  { id: 'cairo', city: 'El Cairo', country: 'Egipto', lat: 30.04, lng: 31.24, fact: 'Silueta confirmada sobre las pirámides de Guiza.' },
  { id: 'athens', city: 'Atenas', country: 'Grecia', lat: 37.98, lng: 23.73, fact: 'Entrada al espacio aéreo europeo por el Mediterráneo.' },
  { id: 'moscow', city: 'Moscú', country: 'Rusia', lat: 55.76, lng: 37.62, fact: 'Temperaturas ideales para los renos sobre la Plaza Roja.' },
  { id: 'istanbul', city: 'Estambul', country: 'Turquía', lat: 41.01, lng: 28.98, fact: 'Cruce del Bósforo en menos de medio segundo.' },
  { id: 'rome', city: 'Roma', country: 'Italia', lat: 41.9, lng: 12.5, fact: 'Radar italiano detecta el trineo sobre el Coliseo.' },
  { id: 'paris', city: 'París', country: 'Francia', lat: 48.86, lng: 2.35, fact: 'Cazas de escolta confirman paso sobre la Torre Eiffel.' },
  { id: 'london', city: 'Londres', country: 'Reino Unido', lat: 51.51, lng: -0.13, fact: 'Avistamiento sobre el río Támesis y el Big Ben.' },
  { id: 'madrid', city: 'Madrid', country: 'España', lat: 40.42, lng: -3.7, fact: 'Entregas en la Península Ibérica antes del salto atlántico.' },
  { id: 'casablanca', city: 'Casablanca', country: 'Marruecos', lat: 33.57, lng: -7.59, fact: 'Última lectura en África antes de cruzar el Atlántico.' },
  { id: 'reykjavik', city: 'Reikiavik', country: 'Islandia', lat: 64.15, lng: -21.94, fact: 'El trineo atraviesa auroras boreales rumbo a América.' },
  { id: 'rio', city: 'Río de Janeiro', country: 'Brasil', lat: -22.91, lng: -43.17, fact: 'Llegada a Sudamérica con más del 70% de regalos entregados.' },
  { id: 'buenos-aires', city: 'Buenos Aires', country: 'Argentina', lat: -34.6, lng: -58.38, fact: 'Noche de verano austral despejada para la entrega.' },
  { id: 'santiago', city: 'Santiago', country: 'Chile', lat: -33.45, lng: -70.67, fact: 'Ascenso rápido sobre la cordillera de los Andes.' },
  { id: 'lima', city: 'Lima', country: 'Perú', lat: -12.05, lng: -77.04, fact: 'Seguimiento satelital sobre la costa del Pacífico.' },
  { id: 'bogota', city: 'Bogotá', country: 'Colombia', lat: 4.71, lng: -74.07, fact: 'Altitud ajustada para sobrevolar la sabana andina.' },
  { id: 'miami', city: 'Miami', country: 'Estados Unidos', lat: 25.76, lng: -80.19, fact: 'Entrada al espacio aéreo de Norteamérica.' },
  { id: 'new-york', city: 'Nueva York', country: 'Estados Unidos', lat: 40.71, lng: -74.01, fact: 'Paso confirmado sobre Manhattan y Central Park.' },
  { id: 'toronto', city: 'Toronto', country: 'Canadá', lat: 43.65, lng: -79.38, fact: 'Cazas CF-18 de NORAD Canadá reportan contacto visual.' },
  { id: 'chicago', city: 'Chicago', country: 'Estados Unidos', lat: 41.88, lng: -87.63, fact: 'Ráfagas sobre el lago Míchigan no reducen el ritmo.' },
  { id: 'cdmx', city: 'Ciudad de México', country: 'México', lat: 19.43, lng: -99.13, fact: 'Millones de entregas en el Valle de México y el centro del país.' },
  { id: 'denver', city: 'Denver', country: 'Estados Unidos', lat: 39.74, lng: -104.99, fact: 'Saludos al cuartel general de NORAD en Colorado.' },
  { id: 'los-angeles', city: 'Los Ángeles', country: 'Estados Unidos', lat: 34.05, lng: -118.24, fact: 'Cruce nocturno a lo largo de la costa del Pacífico.' },
  { id: 'vancouver', city: 'Vancouver', country: 'Canadá', lat: 49.28, lng: -123.12, fact: 'Tramo final sobre la costa oeste canadiense.' },
  { id: 'honolulu', city: 'Honolulu', country: 'Estados Unidos', lat: 21.31, lng: -157.86, fact: 'Última gran parada tropical sobre Hawái.' },
  { id: 'anchorage', city: 'Anchorage', country: 'Estados Unidos', lat: 61.22, lng: -149.9, fact: 'Escolta final en Alaska de regreso al círculo polar.' },
  { id: 'north-pole-ret', city: 'Polo Norte', country: 'Ártico', lat: 90.0, lng: 0.0, fact: 'Misión completada. Todos los regalos entregados alrededor del mundo.' },
];

export const TOTAL_MISSION_SECONDS = 86400; // 24 hours
export const FINAL_GIFTS_TOTAL = 7_850_000_000;

export const NORAD_DEFAULT_ROUTE: RouteStop[] = RAW_STOPS.map((stop, idx) => {
  const ratio = idx / (RAW_STOPS.length - 1);
  // Slight S-curve pacing so gift counter ramps faster through high-density regions
  const easedGifts = Math.round(FINAL_GIFTS_TOTAL * Math.pow(ratio, 0.92));
  return {
    ...stop,
    arrivalOffsetSec: Math.round(ratio * TOTAL_MISSION_SECONDS),
    giftsCumulative: idx === 0 ? 0 : idx === RAW_STOPS.length - 1 ? FINAL_GIFTS_TOTAL : easedGifts,
  };
});
