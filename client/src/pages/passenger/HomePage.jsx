import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { GoogleMap, Marker as GoogleMarker, Polyline, useLoadScript } from '@react-google-maps/api';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';

const createEmojiIcon = (emoji, size = 34) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <style>text { font-family: Arial, sans-serif; font-size: ${size - 10}px; }</style>
      <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle">${emoji}</text>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const autoIconUrl = createEmojiIcon('🛺', 34);
const pickupIconUrl = createEmojiIcon('📍', 28);
const dropIconUrl = createEmojiIcon('🏁', 28);

const mapOptions = {
  streetViewControl: false,
  mapTypeControl: false,
  fullscreenControl: true,
  zoomControl: true,
  clickableIcons: true,
};

function getMapBoundsPayload(map) {
  if (!map) return null;

  const bounds = map.getBounds();
  return {
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast(),
    viewbox: `${bounds.getWest()},${bounds.getNorth()},${bounds.getEast()},${bounds.getSouth()}`,
  };
}

function toLatLng(position) {
  if (!position || position.length < 2) return null;
  return { lat: Number(position[0]), lng: Number(position[1]) };
}

function toLatLngArray(position) {
  if (!position) return null;
  if (Array.isArray(position)) return position;
  if (position.lat != null && position.lng != null) return [Number(position.lat), Number(position.lng)];
  return null;
}


const STATUS_LABELS = {
  requested: 'Searching for nearby autos...',
  accepted: 'Driver is on the way!',
  otp_pending: 'Driver is on the way!',
  in_progress: 'Ride in progress 🛺',
  completed: 'Ride completed!',
};

export default function PassengerHome() {
  const { user, logout } = useAuth();
  const { socket } = useSocket();

  const [pickupSearch, setPickupSearch] = useState('');
  const [dropSearch, setDropSearch] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropAddress, setDropAddress] = useState('');

  const [activeSearch, setActiveSearch] = useState(null); // pickup | drop | null
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [dropSuggestions, setDropSuggestions] = useState([]);
  const [pickupSearching, setPickupSearching] = useState(false);
  const [dropSearching, setDropSearching] = useState(false);
  const [mapBounds, setMapBounds] = useState(null);

  const pickupSearchTimeoutRef = useRef(null);
  const dropSearchTimeoutRef = useRef(null);
  const pickupAbortRef = useRef(null);
  const dropAbortRef = useRef(null);

  const [ride, setRide] = useState(null);
  const [step, setStep] = useState('map'); // map | confirm | searching | active | rating
  const [pickup, setPickup] = useState(null);
  const [drop, setDrop] = useState(null);
  const [selectingDrop, setSelectingDrop] = useState(false);
  const [driverPos, setDriverPos] = useState(null);
  const [fare, setFare] = useState(100);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [map, setMap] = useState(null);

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  });

  const pickupPosition = useMemo(() => toLatLng(pickup), [pickup]);
  const dropPosition = useMemo(() => toLatLng(drop), [drop]);
  const driverPosition = useMemo(() => toLatLng(driverPos), [driverPos]);
  const mapCenter = useMemo(
    () => dropPosition || pickupPosition || { lat: 11.1271, lng: 78.6569 },
    [dropPosition, pickupPosition]
  );
  const mapZoom = useMemo(() => (pickup || drop ? 13 : 7), [pickup, drop]);

  // Check for existing active ride on load
  useEffect(() => {
    axios.get('/api/rides/current').then(({ data }) => {
      if (data) {
        setRide(data);
        if (data.status === 'in_progress') {
          setStep('active');
          if (data.driver_lat) setDriverPos([data.driver_lat, data.driver_lng]);
        } else if (['accepted','otp_pending'].includes(data.status)) {
          setStep('active');
        } else if (data.status === 'requested') {
          setStep('searching');
        } else if (data.status === 'completed') {
          setStep('rating');
        }
      }
    }).catch(() => {});

    axios.get('/api/admin/fare').then(({ data }) => setFare(data.baseFare)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('ride:accepted', (data) => {
      setRide(data);
      setStep('active');
      if (data.driver_lat) setDriverPos([data.driver_lat, data.driver_lng]);
    });

    socket.on('driver:location', ({ lat, lng }) => {
      setDriverPos([lat, lng]);
    });

    socket.on('ride:started', () => {
      setRide(r => ({ ...r, status: 'in_progress' }));
    });

    socket.on('ride:completed', (data) => {
      setRide(r => ({ ...r, ...data, status: 'completed' }));
      setStep('rating');
    });

    return () => {
      socket.off('ride:accepted');
      socket.off('driver:location');
      socket.off('ride:started');
      socket.off('ride:completed');
    };
  }, [socket]);

  const handleMapBoundsChange = useCallback((bounds) => {
    setMapBounds(bounds);
  }, []);

  const handleMapLoad = useCallback((loadedMap) => {
    setMap(loadedMap);
  }, []);

  const handleMapUnmount = useCallback(() => {
    setMap(null);
  }, []);

  const updateMapBounds = useCallback(() => {
    if (!map) return;
    handleMapBoundsChange(getMapBoundsPayload(map));
  }, [map, handleMapBoundsChange]);

  useEffect(() => {
    if (!map || !mapCenter) return;
    map.panTo(mapCenter);
  }, [map, mapCenter]);

  const reverseGeocodePosition = useCallback(async (position, type) => {
    if (!position) return;

    try {
      const { data } = await axios.get('https://nominatim.openstreetmap.org/reverse', {
        params: {
          format: 'jsonv2',
          lat: position[0],
          lon: position[1],
          addressdetails: 1,
        },
      });

      const address = data?.display_name || formatLatLngAddress(position);

      if (type === 'pickup') {
        setPickupSearch(address);
        setPickupAddress(address);
      } else {
        setDropSearch(address);
        setDropAddress(address);
      }
    } catch {
      const fallbackAddress = formatLatLngAddress(position);

      if (type === 'pickup') {
        setPickupSearch(fallbackAddress);
        setPickupAddress(fallbackAddress);
      } else {
        setDropSearch(fallbackAddress);
        setDropAddress(fallbackAddress);
      }
    }
  }, [setPickupSearch, setDropSearch, setPickupAddress, setDropAddress]);

  const handleMapClick = useCallback(
    (event) => {
      const pos = [event.latLng.lat(), event.latLng.lng()];
      const usePickup = activeSearch === 'pickup' || (!pickup && activeSearch !== 'drop');
      const useDrop = activeSearch === 'drop' || (!activeSearch && (selectingDrop || (pickup && !drop)));

      if (usePickup) {
        setPickup(pos);
        setPickupAddress(formatLatLngAddress(pos));
        setPickupSearch(formatLatLngAddress(pos));
        setSelectingDrop(true);
        reverseGeocodePosition(pos, 'pickup');
      } else if (useDrop) {
        setDrop(pos);
        setDropAddress(formatLatLngAddress(pos));
        setDropSearch(formatLatLngAddress(pos));
        setSelectingDrop(false);
        reverseGeocodePosition(pos, 'drop');
      } else {
        setPickup(pos);
        setPickupAddress(formatLatLngAddress(pos));
        setPickupSearch(formatLatLngAddress(pos));
        setSelectingDrop(true);
        reverseGeocodePosition(pos, 'pickup');
      }
      setActiveSearch(null);
    },
    [activeSearch, pickup, drop, selectingDrop, reverseGeocodePosition]
  );

  const formatLatLngAddress = (position) => {
    if (!position) return '';
    return `${position[0].toFixed(4)}, ${position[1].toFixed(4)}`;
  };

  const formatPlaceLabel = (place) => {
    if (!place) return '';
    return place.display_name || place.name || '';
  };

  const formatPlaceShortLabel = (place) => {
    if (!place) return '';

    const displayName = place.display_name || '';
    const firstPart = displayName.split(',')[0];

    return place.name || firstPart || displayName;
  };

  const fetchPlaceSuggestions = async (query, type) => {
    const searchText = query.trim();

    if (searchText.length < 2) {
      if (type === 'pickup') {
        setPickupSuggestions([]);
        setPickupSearching(false);
      } else {
        setDropSuggestions([]);
        setDropSearching(false);
      }
      return;
    }

    const abortRef = type === 'pickup' ? pickupAbortRef : dropAbortRef;

    if (abortRef.current) {
      abortRef.current.abort();
    }

    const controller = new AbortController();
    abortRef.current = controller;

    if (type === 'pickup') {
      setPickupSearching(true);
    } else {
      setDropSearching(true);
    }

    try {
      const params = {
        format: 'jsonv2',
        q: searchText,
        limit: 8,
        addressdetails: 1,
        namedetails: 1,
        dedupe: 1,
        countrycodes: 'in',
      };

      if (mapBounds?.viewbox) {
        params.viewbox = mapBounds.viewbox;
        params.bounded = 1;
      }

      const { data } = await axios.get('https://nominatim.openstreetmap.org/search', {
        params,
        signal: controller.signal,
      });

      const places = Array.isArray(data)
        ? data
            .filter((place) => place.lat && place.lon)
            .map((place) => ({
              id: place.place_id,
              label: formatPlaceLabel(place),
              shortLabel: formatPlaceShortLabel(place),
              lat: parseFloat(place.lat),
              lon: parseFloat(place.lon),
              type: place.type,
              category: place.category,
            }))
        : [];

      if (type === 'pickup') {
        setPickupSuggestions(places);
      } else {
        setDropSuggestions(places);
      }
    } catch (e) {
      if (e.name !== 'CanceledError' && e.code !== 'ERR_CANCELED') {
        if (type === 'pickup') {
          setPickupSuggestions([]);
        } else {
          setDropSuggestions([]);
        }
      }
    } finally {
      if (type === 'pickup') {
        setPickupSearching(false);
      } else {
        setDropSearching(false);
      }
    }
  };

  useEffect(() => {
    if (pickupSearchTimeoutRef.current) {
      clearTimeout(pickupSearchTimeoutRef.current);
    }

    pickupSearchTimeoutRef.current = setTimeout(() => {
      if (activeSearch === 'pickup') {
        fetchPlaceSuggestions(pickupSearch, 'pickup');
      }
    }, 450);

    return () => {
      if (pickupSearchTimeoutRef.current) {
        clearTimeout(pickupSearchTimeoutRef.current);
      }
    };
  }, [pickupSearch, activeSearch, mapBounds]);

  useEffect(() => {
    if (dropSearchTimeoutRef.current) {
      clearTimeout(dropSearchTimeoutRef.current);
    }

    dropSearchTimeoutRef.current = setTimeout(() => {
      if (activeSearch === 'drop') {
        fetchPlaceSuggestions(dropSearch, 'drop');
      }
    }, 450);

    return () => {
      if (dropSearchTimeoutRef.current) {
        clearTimeout(dropSearchTimeoutRef.current);
      }
    };
  }, [dropSearch, activeSearch, mapBounds]);

  useEffect(() => {
    return () => {
      if (pickupAbortRef.current) pickupAbortRef.current.abort();
      if (dropAbortRef.current) dropAbortRef.current.abort();
    };
  }, []);

  const selectPlaceSuggestion = (place, type) => {
    const coords = [place.lat, place.lon];
    const address = place.label || formatLatLngAddress(coords);

    if (type === 'pickup') {
      setPickup(coords);
      setPickupSearch(address);
      setPickupAddress(address);
      setPickupSuggestions([]);
      setSelectingDrop(true);

      if (!dropSearch) {
        setActiveSearch('drop');
      } else {
        setActiveSearch(null);
      }
    } else {
      setDrop(coords);
      setDropSearch(address);
      setDropAddress(address);
      setDropSuggestions([]);
      setSelectingDrop(false);
      setActiveSearch(null);
    }

    setError('');
  };

  const handleMapLocationSet = (pos) => {
    if (!pickup || (!selectingDrop && !drop)) {
      setPickup(pos);
      setPickupAddress(formatLatLngAddress(pos));
      setPickupSearch(formatLatLngAddress(pos));
      setActiveSearch(null);
      reverseGeocodePosition(pos, 'pickup');
    } else {
      setDrop(pos);
      setDropAddress(formatLatLngAddress(pos));
      setDropSearch(formatLatLngAddress(pos));
      setSelectingDrop(false);
      setActiveSearch(null);
      reverseGeocodePosition(pos, 'drop');
    }
  };

  const bookRide = async () => {
    if (!pickup || !drop) { setError('Please select both pickup and drop on the map'); return; }
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post('/api/rides', {
        pickup_lat: pickup[0], pickup_lng: pickup[1],
        drop_lat: drop[0], drop_lng: drop[1],
        pickup_address: pickupAddress || formatLatLngAddress(pickup),
        drop_address: dropAddress || formatLatLngAddress(drop),
      });
      setRide({ ...data, status: 'requested', pickup_lat: pickup[0], pickup_lng: pickup[1] });
      setStep('searching');
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to book ride');
    } finally { setLoading(false); }
  };

  const cancelRide = async () => {
    if (!ride) return;
    try {
      await axios.patch(`/api/rides/${ride.rideId || ride.id}/cancel`);
      setRide(null); setStep('map'); setPickup(null); setDrop(null);
    } catch (e) { setError('Failed to cancel ride'); }
  };

  const submitRating = async () => {
    if (!rating) return;
    try {
      await axios.patch(`/api/rides/${ride.rideId || ride.id}/rate`, { rating });
      setRide(null); setStep('map'); setPickup(null); setDrop(null); setRating(0);
    } catch { setRide(null); setStep('map'); }
  };

  const renderSuggestionList = (type) => {
    const suggestions = type === 'pickup' ? pickupSuggestions : dropSuggestions;
    const isSearching = type === 'pickup' ? pickupSearching : dropSearching;
    const searchValue = type === 'pickup' ? pickupSearch : dropSearch;

    if (activeSearch !== type || searchValue.trim().length < 2) {
      return null;
    }

    return (
      <div
        style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          background: '#fff',
          border: '1px solid #e5e7eb',
          borderRadius: 8,
          marginTop: 4,
          zIndex: 1000,
          boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
          maxHeight: 240,
          overflowY: 'auto'
        }}
      >
        {isSearching && (
          <div style={{ padding: '10px 12px', fontSize: 13, color: '#6b7280' }}>
            Searching places from current map area...
          </div>
        )}

        {!isSearching && suggestions.length > 0 && suggestions.map((place) => (
          <button
            key={`${type}-${place.id}`}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              selectPlaceSuggestion(place, type);
            }}
            style={{
              width: '100%',
              padding: '10px 12px',
              border: 'none',
              borderBottom: '1px solid #f3f4f6',
              background: 'white',
              textAlign: 'left',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginBottom: 2 }}>
              {type === 'pickup' ? '📍' : '🏁'} {place.shortLabel}
            </div>
            <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.35 }}>
              {place.label}
            </div>
          </button>
        ))}

        {!isSearching && suggestions.length === 0 && (
          <div style={{ padding: '10px 12px', fontSize: 13, color: '#6b7280' }}>
            No places found in the current map area. Move or zoom the map and search again.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page">
      {/* Header */}
      <div className="header">
        <span className="header-logo">Auto<span>Book</span> 🛺</span>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Link to="/passenger/history" className="btn btn-secondary btn-sm">History</Link>
          <span style={{ fontSize: 13, color: '#6b7280' }}>Hi, {user.name}</span>
          <button className="btn btn-secondary btn-sm" onClick={logout}>Logout</button>
        </div>
      </div>

      <div className="container" style={{ paddingTop: 16 }}>
        {error && <div className="alert alert-error">{error}</div>}

        {/* MAP STEP */}
        {step === 'map' && (
          <>
            <div className="card" style={{ marginBottom: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Book a Ride</h2>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 240px', position: 'relative' }}>
                  <label style={{ fontSize: 13, color: '#6b7280' }}>From</label>
                  <input
                    className="input"
                    placeholder="Search pickup"
                    value={pickupSearch}
                    onFocus={() => {
                      setActiveSearch('pickup');
                      setSelectingDrop(false);
                    }}
                    onBlur={() => setTimeout(() => setActiveSearch(null), 150)}
                    onChange={e => {
                      setPickupSearch(e.target.value);
                      setPickupAddress('');
                      setActiveSearch('pickup');
                    }}
                  />
                  {renderSuggestionList('pickup')}
                </div>
                <div style={{ flex: '1 1 240px', position: 'relative' }}>
                  <label style={{ fontSize: 13, color: '#6b7280' }}>To</label>
                  <input
                    className="input"
                    placeholder="Search drop"
                    value={dropSearch}
                    onFocus={() => {
                      setActiveSearch('drop');
                      setSelectingDrop(true);
                    }}
                    onBlur={() => setTimeout(() => setActiveSearch(null), 150)}
                    onChange={e => {
                      setDropSearch(e.target.value);
                      setDropAddress('');
                      setActiveSearch('drop');
                    }}
                  />
                  {renderSuggestionList('drop')}
                </div>
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Book a Ride</h2>

              <p style={{ fontSize: 13, color: '#6b7280' }}>
                Click map to set <strong style={{ color: pickup ? '#22c55e' : '#f97316' }}>{pickup ? (selectingDrop ? 'Drop' : '✓ Pickup set') : 'Pickup'}</strong>
                {pickup && !selectingDrop && !drop && <span>, then <button className="btn btn-primary btn-sm" style={{ marginLeft: 8 }} onClick={() => setSelectingDrop(true)}>Set Drop</button></span>}
              </p>
              {pickup && !selectingDrop && !drop && null}
              {pickup && !drop && !selectingDrop && (
                <button className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => setSelectingDrop(true)}>
                  📍 Now click to set Drop location
                </button>
              )}
            </div>

            <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #e5e7eb', marginBottom: 16 }}>
                {!isLoaded && !loadError && (
                  <div style={{ height: 350, width: '100%', display: 'grid', placeItems: 'center' }}>
                    Loading map...
                  </div>
                )}
                {loadError && (
                  <div style={{ height: 350, width: '100%', display: 'grid', placeItems: 'center', color: '#b91c1c' }}>
                    Failed to load Google Map.
                  </div>
                )}
                {isLoaded && !loadError && (
                  <GoogleMap
                    mapContainerStyle={{ height: 350, width: '100%' }}
                    center={mapCenter}
                    zoom={mapZoom}
                    options={mapOptions}
                    onLoad={handleMapLoad}
                    onUnmount={handleMapUnmount}
                    onClick={handleMapClick}
                    onIdle={updateMapBounds}
                  >
                    {pickupPosition && (
                      <GoogleMarker
                        position={pickupPosition}
                        icon={{
                          url: pickupIconUrl,
                          scaledSize: { width: 28, height: 28 },
                          anchor: { x: 14, y: 28 },
                        }}
                      />
                    )}
                    {dropPosition && (
                      <GoogleMarker
                        position={dropPosition}
                        icon={{
                          url: dropIconUrl,
                          scaledSize: { width: 28, height: 28 },
                          anchor: { x: 14, y: 28 },
                        }}
                      />
                    )}
                    {pickupPosition && dropPosition && (
                      <Polyline
                        path={[pickupPosition, dropPosition]}
                        options={{
                          strokeColor: '#f97316',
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
                        }}
                      />
                    )}
                  </GoogleMap>
                )}
              </div>
            {pickup && drop && (
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <div>
                    <p style={{ fontSize: 13, color: '#6b7280' }}>Flat Fare</p>
                    <p style={{ fontSize: 28, fontWeight: 800, color: '#f97316' }}>₹{fare}</p>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 13, color: '#6b7280', maxWidth: 320 }}>
                    <p>📍 {pickupAddress || formatLatLngAddress(pickup)}</p>
                    <p>🏁 {dropAddress || formatLatLngAddress(drop)}</p>
                  </div>
                </div>
                <button className="btn btn-primary btn-block btn-lg" onClick={bookRide} disabled={loading}>
                  {loading ? <div className="spinner"/> : '🛺 Book Auto Now'}
                </button>
                <button
                  className="btn btn-secondary btn-block"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    setPickup(null);
                    setDrop(null);
                    setPickupSearch('');
                    setDropSearch('');
                    setPickupAddress('');
                    setDropAddress('');
                    setPickupSuggestions([]);
                    setDropSuggestions([]);
                    setSelectingDrop(false);
                  }}
                >
                  Clear Pins
                </button>
              </div>
            )}

            {pickup && !drop && (
              <div className="alert alert-info" style={{ marginTop: 0 }}>
                ✅ Pickup set! Now click map to set your Drop location.
              </div>
            )}
          </>
        )}

        {/* SEARCHING */}
        {step === 'searching' && (
          <div className="card" style={{ textAlign: 'center', padding: 40 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>🛺</div>
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>Finding nearby autos...</h2>
            <p style={{ color: '#6b7280', marginTop: 8, marginBottom: 24 }}>Sending request to drivers in your area</p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
              <div className="spinner" style={{ width: 40, height: 40, borderWidth: 4 }} />
            </div>
            <div style={{ padding: '12px 16px', background: '#fff7ed', borderRadius: 8, marginBottom: 20, textAlign: 'left' }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: '#ea580c' }}>Your OTP (share with driver)</p>
              <p style={{ fontSize: 32, fontWeight: 900, letterSpacing: 12, color: '#f97316' }}>{ride?.otp}</p>
            </div>
            <button className="btn btn-danger btn-block" onClick={cancelRide}>Cancel Ride</button>
          </div>
        )}

        {/* ACTIVE RIDE */}
        {step === 'active' && ride && (
          <>
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span className={`badge ${ride.status === 'in_progress' ? 'badge-success' : 'badge-info'}`}>
                    {STATUS_LABELS[ride.status] || ride.status}
                  </span>
                  <h3 style={{ marginTop: 12, fontSize: 18, fontWeight: 700 }}>{ride.driver_name || 'Driver'}</h3>
                  <p style={{ color: '#6b7280', fontSize: 14 }}>{ride.vehicle_type} • {ride.registration_number}</p>
                  <p style={{ fontSize: 14, marginTop: 4 }}>📞 {ride.driver_phone}</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ fontSize: 24, fontWeight: 800, color: '#f97316' }}>₹{ride.fare}</p>
                  <p style={{ fontSize: 13, color: '#6b7280' }}>Flat fare</p>
                </div>
              </div>

              {(ride.status === 'accepted' || ride.status === 'otp_pending') && (
                <div style={{ marginTop: 16, padding: 16, background: '#fff7ed', borderRadius: 10, textAlign: 'center', border: '2px solid #fed7aa' }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: '#ea580c', marginBottom: 8 }}>Tell this OTP to your driver</p>
                  <div className="otp-display">{ride.otp || ride.start_otp}</div>
                </div>
              )}
            </div>

            {driverPos && (
              <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #e5e7eb', marginBottom: 16 }}>
                {!isLoaded && !loadError && (
                  <div style={{ height: 300, width: '100%', display: 'grid', placeItems: 'center' }}>
                    Loading map...
                  </div>
                )}
                {loadError && (
                  <div style={{ height: 300, width: '100%', display: 'grid', placeItems: 'center', color: '#b91c1c' }}>
                    Failed to load Google Map.
                  </div>
                )}
                {isLoaded && !loadError && (
                  <GoogleMap
                    mapContainerStyle={{ height: 300, width: '100%' }}
                    center={driverPosition}
                    zoom={15}
                    options={mapOptions}
                    onLoad={handleMapLoad}
                    onUnmount={handleMapUnmount}
                  >
                    {driverPosition && (
                      <GoogleMarker
                        position={driverPosition}
                        icon={{
                          url: autoIconUrl,
                          scaledSize: { width: 34, height: 34 },
                          anchor: { x: 17, y: 34 },
                        }}
                      />
                    )}
                    {pickupPosition && (
                      <GoogleMarker
                        position={pickupPosition}
                        icon={{
                          url: pickupIconUrl,
                          scaledSize: { width: 28, height: 28 },
                          anchor: { x: 14, y: 28 },
                        }}
                      />
                    )}
                    {dropPosition && (
                      <GoogleMarker
                        position={dropPosition}
                        icon={{
                          url: dropIconUrl,
                          scaledSize: { width: 28, height: 28 },
                          anchor: { x: 14, y: 28 },
                        }}
                      />
                    )}
                  </GoogleMap>
                )}
              </div>
            )}
          </>
        )}

        {/* RATING */}
        {step === 'rating' && ride && (
          <div className="card" style={{ textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>🎉</div>
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>Ride Completed!</h2>
            <p style={{ color: '#6b7280', margin: '8px 0 24px' }}>You paid ₹{ride.fare}</p>
            <p style={{ fontWeight: 600, marginBottom: 12 }}>Rate your driver</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 24 }}>
              {[1,2,3,4,5].map(s => (
                <button key={s} onClick={() => setRating(s)}
                  style={{ fontSize: 36, background: 'none', border: 'none', cursor: 'pointer', opacity: s <= rating ? 1 : 0.3, transition: 'all 0.15s' }}>
                  ⭐
                </button>
              ))}
            </div>
            <button className="btn btn-primary btn-block btn-lg" onClick={submitRating} disabled={!rating}>
              Submit Rating
            </button>
            <button className="btn btn-secondary btn-block" style={{ marginTop: 8 }} onClick={() => { setRide(null); setStep('map'); setPickup(null); setDrop(null); setRating(0); }}>
              Skip
            </button>
          </div>
        )}
      </div>
    </div>
  );
}