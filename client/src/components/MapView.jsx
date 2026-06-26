import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleMap,
  Marker,
  InfoWindow,
  Polyline,
  useLoadScript,
} from '@react-google-maps/api';

const createEmojiIcon = (emoji, size = 34) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <style>
        text {
          filter: drop-shadow(0px 2px 3px rgba(0,0,0,0.3));
        }
      </style>
      <text
        x="50%"
        y="50%"
        dominant-baseline="central"
        text-anchor="middle"
        font-size="${size - 6}"
      >
        ${emoji}
      </text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const autoIcon = createEmojiIcon('🛺', 34);
const pickupIcon = createEmojiIcon('📍', 28);
const dropIcon = createEmojiIcon('🏁', 28);

const toLatLng = (value) => {
  if (!value) return null;

  if (Array.isArray(value) && value.length >= 2) {
    const lat = Number(value[0]);
    const lng = Number(value[1]);

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }

    return null;
  }

  if (typeof value === 'object') {
    const lat = Number(value.lat ?? value.latitude ?? value.current_lat);
    const lng = Number(value.lng ?? value.longitude ?? value.current_lng);

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
  }

  return null;
};

const getMarkerKey = (prefix, position, index = '') => {
  if (!position) return `${prefix}-${index}`;
  return `${prefix}-${position.lat}-${position.lng}-${index}`;
};

const createDashedPolylineOptions = (strokeColor) => ({
  strokeColor,
  strokeOpacity: 0,
  strokeWeight: 3,
  icons: [
    {
      icon: {
        path: 'M 0,-1 0,1',
        strokeOpacity: 1,
        strokeWeight: 3,
        scale: 3,
      },
      offset: '0',
      repeat: '14px',
    },
  ],
});

export default function MapView({
  center = [11.1271, 78.6569],
  zoom = 7,
  className = 'map-container',
  driverPos,
  pickupPos,
  dropPos,
  flyTo,
  drivers = [],
  showRoute,
  googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
}) {
  const mapRef = useRef(null);
  const [activeMarker, setActiveMarker] = useState(null);

  const mapCenter = useMemo(() => toLatLng(center) || { lat: 11.1271, lng: 78.6569 }, [center]);
  const driverPosition = useMemo(() => toLatLng(driverPos), [driverPos]);
  const pickupPosition = useMemo(() => toLatLng(pickupPos), [pickupPos]);
  const dropPosition = useMemo(() => toLatLng(dropPos), [dropPos]);
  const flyToPosition = useMemo(() => toLatLng(flyTo), [flyTo]);

  const mapOptions = useMemo(
    () => ({
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
      zoomControl: true,
      clickableIcons: true,
    }),
    []
  );

  const pickupDropRouteOptions = useMemo(
    () => createDashedPolylineOptions('#f97316'),
    []
  );

  const driverPickupRouteOptions = useMemo(
    () => createDashedPolylineOptions('#3b82f6'),
    []
  );

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey,
  });

  const handleMapLoad = useCallback(
    (map) => {
      mapRef.current = map;

      if (flyToPosition) {
        map.panTo(flyToPosition);
        map.setZoom(map.getZoom() || zoom);
      }
    },
    [flyToPosition, zoom]
  );

  const handleMapUnmount = useCallback(() => {
    mapRef.current = null;
  }, []);

  useEffect(() => {
    if (!mapRef.current || !flyToPosition) return;

    mapRef.current.panTo(flyToPosition);
    mapRef.current.setZoom(mapRef.current.getZoom() || zoom);
  }, [flyToPosition, zoom]);

  const renderMarker = ({ id, position, icon, title, content }) => {
    if (!position) return null;

    return (
      <React.Fragment key={id}>
        <Marker
          position={position}
          icon={icon}
          title={title}
          onClick={() => setActiveMarker(id)}
        />

        {activeMarker === id && (
          <InfoWindow position={position} onCloseClick={() => setActiveMarker(null)}>
            <div style={{ minWidth: 120 }}>{content}</div>
          </InfoWindow>
        )}
      </React.Fragment>
    );
  };

  if (!googleMapsApiKey) {
    return (
      <div className={className}>
        Google Maps API key is missing. Add VITE_GOOGLE_MAPS_API_KEY in your .env file.
      </div>
    );
  }

  if (loadError) {
    return <div className={className}>Failed to load Google Map.</div>;
  }

  if (!isLoaded) {
    return <div className={className}>Loading map...</div>;
  }

  return (
    <GoogleMap
      center={mapCenter}
      zoom={zoom}
      mapContainerClassName={className}
      mapContainerStyle={{
        width: '100%',
        height: '100%',
        zIndex: 1,
      }}
      options={mapOptions}
      onLoad={handleMapLoad}
      onUnmount={handleMapUnmount}
    >
      {renderMarker({
        id: 'driver',
        position: driverPosition,
        icon: autoIcon,
        title: 'Driver is here',
        content: <>Driver is here</>,
      })}

      {renderMarker({
        id: 'pickup',
        position: pickupPosition,
        icon: pickupIcon,
        title: 'Pickup location',
        content: <>Pickup location</>,
      })}

      {renderMarker({
        id: 'drop',
        position: dropPosition,
        icon: dropIcon,
        title: 'Drop location',
        content: <>Drop location</>,
      })}

      {drivers.map((driver, index) => {
        const position = toLatLng(driver);

        return renderMarker({
          id: getMarkerKey('driver-list', position, index),
          position,
          icon: autoIcon,
          title: driver.name || 'Driver',
          content: (
            <>
              {driver.name}
              <br />
              {driver.registration_number}
            </>
          ),
        });
      })}

      {showRoute && pickupPosition && dropPosition && (
        <Polyline
          path={[pickupPosition, dropPosition]}
          options={pickupDropRouteOptions}
        />
      )}

      {driverPosition && pickupPosition && (
        <Polyline
          path={[driverPosition, pickupPosition]}
          options={driverPickupRouteOptions}
        />
      )}
    </GoogleMap>
  );
}