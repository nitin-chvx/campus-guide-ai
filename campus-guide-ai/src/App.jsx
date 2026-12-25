import { useEffect, useRef, useState } from "react";
import "./App.css";
import "./theme-mobile.css";
import AIAssistant from "./components/AIAssistant";
import LandingPage from "./components/LandingPage";
import { getLocationPhotos } from "./data/locationPhotos";
import { formatScheduleTime, readScheduleEntries } from "./data/scheduleStorage";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MIN_MAP_SCALE = 1;
const MAX_MAP_SCALE = 3.2;

/* =========================================================
   MAP PAGE
   ========================================================= */

function MapPage({ campusLocations, selectedLocationId, onClearSelection, onAskAboutLocation }) {
  const [search, setSearch] = useState("");
  const [roomSearchSnapshot, setRoomSearchSnapshot] = useState({ query: "", status: "idle", results: [], error: "" });
  const [listSelectedLocation, setListSelectedLocation] = useState(null);
  const [classroomPanel, setClassroomPanel] = useState({ locationId: null, open: false, status: "idle", rooms: [], error: "" });
  const [classroomSearch, setClassroomSearch] = useState("");
  const [roomDirectory, setRoomDirectory] = useState({ status: "loading", rooms: [] });
  const [actionNotice, setActionNotice] = useState("");
  const [photoGalleryOpen, setPhotoGalleryOpen] = useState(false);
  const [photoGalleryIndex, setPhotoGalleryIndex] = useState(0);
  const classroomRequestRef = useRef(0);
  const [zoom, setZoom] = useState(1);
  const [isMapInteracting, setIsMapInteracting] = useState(false);
  const [mapLayerSize, setMapLayerSize] = useState(null);
  const [sheetPosition, setSheetPosition] = useState("collapsed");
  const [isSheetDragging, setIsSheetDragging] = useState(false);
  const [showSheetHintBounce, setShowSheetHintBounce] = useState(false);
  const mapViewRef = useRef(null);
  const mapImageWrapperRef = useRef(null);
  const mapImageRef = useRef(null);
  const pointerPositionsRef = useRef(new Map());
  const pointerCaptureTargetsRef = useRef(new Map());
  const gestureRef = useRef(null);
  const mapTransformRef = useRef({ x: 0, y: 0, scale: 1 });
  const mapWheelHandlerRef = useRef(null);
  const mapMovedRef = useRef(false);
  const suppressMapClickUntilRef = useRef(0);
  const zoomSyncTimerRef = useRef(null);
  const selectedListItemRef = useRef(null);
  const locationSheetRef = useRef(null);
  const sheetDragRef = useRef(null);
  const suppressSheetClickRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rooms = [];
        let total = Infinity;
        for (let offset = 0; offset < total; offset += 50) {
          const response = await fetch(`${API_BASE_URL}/api/rooms?limit=50&offset=${offset}`, { cache: "no-store" });
          const result = await response.json();
          if (!response.ok || result?.success !== true || !Array.isArray(result.data)) throw new Error("Room directory unavailable");
          rooms.push(...result.data);
          total = result.total ?? result.count ?? rooms.length;
          if (!result.data.length) break;
        }
        if (!cancelled) setRoomDirectory({ status: "ready", rooms });
      } catch {
        if (!cancelled) setRoomDirectory({ status: "error", rooms: [] });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setRoomSearchSnapshot({ query, status: "idle", results: [], error: "" });
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setRoomSearchSnapshot({ query, status: "loading", results: [], error: "" });
      try {
        const results = [];
        let total = Infinity;
        for (let offset = 0; offset < total; offset += 50) {
          const response = await fetch(
            `${API_BASE_URL}/api/rooms?q=${encodeURIComponent(query)}&limit=50&offset=${offset}`,
            { cache: "no-store" }
          );
          let result = null;
          try { result = await response.json(); } catch { /* Report a readable API error. */ }
          if (!response.ok || result?.success !== true || !Array.isArray(result.data)) {
            throw new Error(response.status >= 500
              ? "The room directory could not be searched. Check the local migration and import."
              : result?.message || "Room search is unavailable.");
          }
          results.push(...result.data);
          total = result.total ?? result.count ?? results.length;
          if (!result.data.length) break;
        }
        if (!cancelled) {
          setRoomSearchSnapshot({ query, status: "ready", results, error: "" });
        }
      } catch (error) {
        if (!cancelled) {
          setRoomSearchSnapshot({
            query,
            status: "error",
            results: [],
            error: error instanceof Error ? error.message : "Room search is unavailable.",
          });
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 600px)").matches) return;
    try {
      const hintShown = window.localStorage.getItem("campus-map-sheet-hint-shown");
      if (!hintShown) {
        setShowSheetHintBounce(true);
        window.localStorage.setItem("campus-map-sheet-hint-shown", "true");
        window.setTimeout(() => setShowSheetHintBounce(false), 900);
      }
    } catch {
      // Keep the map usable if browser storage is unavailable.
    }
  }, []);

  const verifiedCampusLocations = campusLocations.filter((location) =>
    location.is_verified === true
  );

  const selectedLocation = verifiedCampusLocations.find((location) =>
    location.id === selectedLocationId && location.is_verified === true
  ) || listSelectedLocation;
  const selectedLocationPhotos = selectedLocation?.kind === "room"
    ? []
    : getLocationPhotos(selectedLocation);

  const matchingClassrooms = (() => {
    if (!selectedLocation || roomDirectory.status !== "ready") return [];
    const targetBuildingId = selectedLocation.kind === "room" ? selectedLocation.buildingId : selectedLocation.id;
    const targetBlockName = selectedLocation.kind === "room" ? selectedLocation.block : selectedLocation.name;
    const normalizeBlockName = (value) => String(value || "").trim().toLowerCase().replace(/\s+block$/, "").trim();
    return roomDirectory.rooms.filter((room) =>
      (targetBuildingId && String(room.buildingId) === String(targetBuildingId)) ||
      (targetBlockName && normalizeBlockName(room.block) === normalizeBlockName(targetBlockName))
    );
  })();

  useEffect(() => {
    classroomRequestRef.current += 1;
    setClassroomPanel({ locationId: selectedLocation?.id || null, open: false, status: "idle", rooms: [], error: "" });
    setClassroomSearch("");
    setActionNotice("");
    setPhotoGalleryOpen(false);
    setPhotoGalleryIndex(0);
  }, [selectedLocation?.id]);

  useEffect(() => {
    if (!photoGalleryOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setPhotoGalleryOpen(false);
      if (selectedLocationPhotos.length < 2) return;
      if (event.key === "ArrowRight") setPhotoGalleryIndex((index) => (index + 1) % selectedLocationPhotos.length);
      if (event.key === "ArrowLeft") setPhotoGalleryIndex((index) => (index - 1 + selectedLocationPhotos.length) % selectedLocationPhotos.length);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [photoGalleryOpen, selectedLocationPhotos.length]);

  const loadClassrooms = async () => {
    if (!selectedLocation) return;
    setActionNotice("");
    const requestId = ++classroomRequestRef.current;
    const locationId = selectedLocation.id;
    const rooms = matchingClassrooms;
    setClassroomPanel({ locationId, open: true, status: "loading", rooms: [], error: "" });
    requestAnimationFrame(() => {
      if (requestId !== classroomRequestRef.current) return;
      setClassroomPanel({ locationId, open: true, status: rooms.length ? "ready" : "empty", rooms, error: "" });
    });
  };

  const closeClassrooms = () => {
    classroomRequestRef.current += 1;
    setClassroomPanel((current) => ({ ...current, open: false }));
    setClassroomSearch("");
  };

  const normalizedClassroomSearch = classroomSearch.toLowerCase().replace(/[\s-]/g, "");
  const filteredClassroomRooms = classroomPanel.rooms.filter((room) => {
    if (!normalizedClassroomSearch) return true;
    return [room.roomNumber, room.academicUnit, room.department, room.roomType, room.floor]
      .some((value) => String(value ?? "").toLowerCase().replace(/[\s-]/g, "").includes(normalizedClassroomSearch));
  });

  const hasSavedCoordinates = Boolean(
    selectedLocation?.latitude !== null && selectedLocation?.latitude !== undefined && selectedLocation.latitude !== "" &&
    selectedLocation?.longitude !== null && selectedLocation?.longitude !== undefined && selectedLocation.longitude !== "" &&
    Number.isFinite(Number(selectedLocation?.latitude)) &&
    Number(selectedLocation.latitude) >= -90 && Number(selectedLocation.latitude) <= 90 &&
    Number.isFinite(Number(selectedLocation?.longitude)) &&
    Number(selectedLocation.longitude) >= -180 && Number(selectedLocation.longitude) <= 180
  );

  const openDirections = () => {
    if (!hasSavedCoordinates) {
      setActionNotice("Directions are unavailable because this location has no saved coordinates.");
      return;
    }
    const destination = `${Number(selectedLocation.latitude)},${Number(selectedLocation.longitude)}`;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=walking`;
    window.open(url, "_blank", "noopener,noreferrer");
    setActionNotice(`Google Maps will use your current location for walking directions. The saved pin may not mark an accessible entrance${selectedLocation.is_verified === true ? "." : "; this location is unverified."}`);
  };

  const openPhotos = () => {
    setActionNotice("");
    if (!selectedLocationPhotos.length) {
      setActionNotice("No photos are available for this location.");
      return;
    }
    setPhotoGalleryIndex(0);
    setPhotoGalleryOpen(true);
  };

  useEffect(() => {
    selectedListItemRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [selectedLocation?.id, search]);

  useEffect(() => {
    const viewport = mapViewRef.current;
    if (!viewport) return undefined;

    const measureLayer = () => {
      const image = mapImageRef.current;
      if (!image) return;
      const { width, height } = viewport.getBoundingClientRect();
      if (!width || !height) return;

      const naturalWidth = image.naturalWidth || width;
      const naturalHeight = image.naturalHeight || height;
      const coverScale = Math.max(width / naturalWidth, height / naturalHeight);
      const layerWidth = naturalWidth * coverScale;
      const layerHeight = naturalHeight * coverScale;
      setMapLayerSize({ width: layerWidth, height: layerHeight });

      const current = mapTransformRef.current;
      const maxX = Math.max(0, (layerWidth * current.scale - width) / 2);
      const maxY = Math.max(0, (layerHeight * current.scale - height) / 2);
      mapTransformRef.current = {
        ...current,
        x: Math.min(maxX, Math.max(-maxX, current.x)),
        y: Math.min(maxY, Math.max(-maxY, current.y)),
      };
    };

    const observer = new ResizeObserver(measureLayer);
    observer.observe(viewport);
    mapImageRef.current?.addEventListener("load", measureLayer);
    measureLayer();

    return () => {
      observer.disconnect();
      mapImageRef.current?.removeEventListener("load", measureLayer);
    };
  }, []);

  const getLocationIcon = (type) => {
    const label = String(type || "").toLowerCase();
    const kind = label.includes("library") ? "library"
      : label.includes("lab") || label.includes("laboratory") ? "lab"
        : label.includes("food") || label.includes("canteen") ? "food"
          : label.includes("hostel") || label.includes("residential") ? "hostel"
            : label.includes("health") || label.includes("hospital") || label.includes("medical") ? "health"
              : label.includes("sport") || label.includes("gym") ? "sports"
                : "building";
    const fallback = kind === "library" ? "L" : kind === "lab" ? "⌘" : kind === "food" ? "F" : kind === "hostel" ? "H" : kind === "health" ? "+" : kind === "sports" ? "S" : "•";
    return <><span className="location-icon-fallback">{fallback}</span><svg className="location-type-svg" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}>
      {kind === "library" ? <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" /><path d="M4 6h12m-9 4h9m-9 4h9" /></> :
        kind === "lab" ? <><path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3" /><path d="M8 16h8" /></> :
          kind === "food" ? <><path d="M5 3v7m4-7v7M3 7h8m-4 3v11M16 3v18m0-18c4 2 5 8 0 10" /></> :
            kind === "hostel" ? <><path d="M3 21V7l9-4 9 4v14" /><path d="M7 21v-7h10v7M7 9h.01M12 9h.01M17 9h.01" /></> :
              kind === "health" ? <><path d="M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7l-8-4Z" /><path d="M12 8v8m-4-4h8" /></> :
                kind === "sports" ? <><circle cx="12" cy="12" r="9" /><path d="m8 4 2 4-3 3m9-7-2 4 3 3m-9 8 1-5m7 5-1-5m-6-3h6" /></> :
                  <><path d="M3 21h18M5 21V8l7-5 7 5v13" /><path d="M9 21v-7h6v7M8 10h.01M16 10h.01" /></>}
    </svg></>;
  };

  const searchQuery = search.toLowerCase().trim();
  const filteredBuildings = (searchQuery ? campusLocations : verifiedCampusLocations).filter((location) => {
    if (!searchQuery) return true;
    return location.name.toLowerCase().includes(searchQuery);
  });
  const matchedRooms = search.trim() && roomSearchSnapshot.query === search.trim() && roomSearchSnapshot.status === "ready"
    ? roomSearchSnapshot.results.map((room) => ({
        ...room,
        kind: "room",
        name: room.roomNumber,
        type: room.roomType || "Room record",
      }))
    : [];
  const filteredLocations = [...new Map(
    [...filteredBuildings, ...matchedRooms].map((location) => [location.id, location])
  ).values()];
  const roomSearchState = !search.trim()
    ? "idle"
    : roomSearchSnapshot.query === search.trim()
      ? roomSearchSnapshot.status
      : "loading";

  const hasValidCoordinates = Boolean(
    Number.isFinite(selectedLocation?.latitude) &&
    selectedLocation?.latitude >= -90 &&
    selectedLocation?.latitude <= 90 &&
    Number.isFinite(selectedLocation?.longitude) &&
    selectedLocation?.longitude >= -180 &&
    selectedLocation?.longitude <= 180
  );

  const clampMapTransform = (transform) => {
    const viewport = mapViewRef.current;
    if (!viewport) return transform;

    const { width, height } = viewport.getBoundingClientRect();
    const image = mapImageRef.current;
    const naturalWidth = image?.naturalWidth || width;
    const naturalHeight = image?.naturalHeight || height;
    const fitScale = Math.max(width / naturalWidth, height / naturalHeight);
    const imageWidth = naturalWidth * fitScale;
    const imageHeight = naturalHeight * fitScale;
    const maxX = Math.max(0, (imageWidth * transform.scale - width) / 2);
    const maxY = Math.max(0, (imageHeight * transform.scale - height) / 2);

    return {
      scale: Math.min(MAX_MAP_SCALE, Math.max(MIN_MAP_SCALE, transform.scale)),
      x: Math.min(maxX, Math.max(-maxX, transform.x)),
      y: Math.min(maxY, Math.max(-maxY, transform.y)),
    };
  };

  const applyMapTransform = (transform, syncZoom = false) => {
    const next = clampMapTransform(transform);
    mapTransformRef.current = next;
    if (mapImageWrapperRef.current) {
      mapImageWrapperRef.current.style.transform =
        `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`;
    }
    if (syncZoom) setZoom(next.scale);
    return next;
  };

  const zoomAtPoint = (requestedScale, clientX, clientY, syncZoom = true) => {
    const viewport = mapViewRef.current;
    if (!viewport) return;

    const rect = viewport.getBoundingClientRect();
    const pointX = clientX - rect.left - rect.width / 2;
    const pointY = clientY - rect.top - rect.height / 2;
    const current = mapTransformRef.current;
    const nextScale = Math.min(MAX_MAP_SCALE, Math.max(MIN_MAP_SCALE, requestedScale));
    const mapPointX = (pointX - current.x) / current.scale;
    const mapPointY = (pointY - current.y) / current.scale;

    applyMapTransform({
      scale: nextScale,
      x: pointX - mapPointX * nextScale,
      y: pointY - mapPointY * nextScale,
    }, syncZoom);
  };

  const zoomIn = () => {
    const viewport = mapViewRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    zoomAtPoint(mapTransformRef.current.scale * 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const zoomOut = () => {
    const viewport = mapViewRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    zoomAtPoint(mapTransformRef.current.scale / 1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const resetZoom = () => {
    applyMapTransform({ x: 0, y: 0, scale: 1 }, true);
  };

  const handleMapPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest(".map-controls, .map-selected-card")) return;

    const pointers = pointerPositionsRef.current;
    if (pointers.size >= 2) return;
    if (pointers.size === 0) {
      mapMovedRef.current = false;
      suppressMapClickUntilRef.current = 0;
    }

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const captureTarget = event.target;
    if (captureTarget.setPointerCapture) {
      captureTarget.setPointerCapture(event.pointerId);
      pointerCaptureTargetsRef.current.set(event.pointerId, captureTarget);
    }

    if (pointers.size === 1) {
      gestureRef.current = {
        type: "pan",
        startX: event.clientX,
        startY: event.clientY,
        origin: mapTransformRef.current,
      };
    } else {
      const [first, second] = [...pointers.values()];
      gestureRef.current = {
        type: "pinch",
        startDistance: Math.hypot(second.x - first.x, second.y - first.y),
        startScale: mapTransformRef.current.scale,
        origin: mapTransformRef.current,
      };
    }

    setIsMapInteracting(true);
  };

  const handleMapPointerMove = (event) => {
    const pointers = pointerPositionsRef.current;
    if (!pointers.has(event.pointerId)) return;

    const previous = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      const centerX = (first.x + second.x) / 2;
      const centerY = (first.y + second.y) / 2;
      const viewport = mapViewRef.current;
      if (!viewport || !gesture.startDistance) return;

      const rect = viewport.getBoundingClientRect();
      const pointX = centerX - rect.left - rect.width / 2;
      const pointY = centerY - rect.top - rect.height / 2;
      const scale = Math.min(MAX_MAP_SCALE, Math.max(
        MIN_MAP_SCALE,
        gesture.startScale * (distance / gesture.startDistance)
      ));
      const mapPointX = (pointX - gesture.origin.x) / gesture.startScale;
      const mapPointY = (pointY - gesture.origin.y) / gesture.startScale;

      if (Math.abs(scale - gesture.startScale) > 0.01 || Math.abs(centerX - previous.x) > 3) {
        mapMovedRef.current = true;
      }
      applyMapTransform({
        scale,
        x: pointX - mapPointX * scale,
        y: pointY - mapPointY * scale,
      });
      event.preventDefault();
      return;
    }

    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;
    if (Math.hypot(deltaX, deltaY) > 4) mapMovedRef.current = true;
    if (mapMovedRef.current) {
      applyMapTransform({
        ...gesture.origin,
        x: gesture.origin.x + deltaX,
        y: gesture.origin.y + deltaY,
      });
      event.preventDefault();
    }
  };

  const finishMapPointer = (event) => {
    const pointers = pointerPositionsRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);

    const captureTarget = pointerCaptureTargetsRef.current.get(event.pointerId);
    if (captureTarget?.hasPointerCapture?.(event.pointerId)) {
      captureTarget.releasePointerCapture(event.pointerId);
    }
    pointerCaptureTargetsRef.current.delete(event.pointerId);

    if (pointers.size === 1) {
      const [remainingId, point] = [...pointers.entries()][0];
      gestureRef.current = {
        type: "pan",
        pointerId: remainingId,
        startX: point.x,
        startY: point.y,
        origin: mapTransformRef.current,
      };
      return;
    }

    gestureRef.current = null;
    setIsMapInteracting(false);
    setZoom(mapTransformRef.current.scale);
    if (mapMovedRef.current) {
      suppressMapClickUntilRef.current = Date.now() + 200;
    }
  };

  const handleMapWheel = (event) => {
    if (event.target.closest(".map-controls, .map-selected-card")) return;
    event.preventDefault();
    const viewport = mapViewRef.current;
    if (!viewport) return;

    const rect = viewport.getBoundingClientRect();
    const delta = event.deltaMode === 1
      ? event.deltaY * 16
      : event.deltaMode === 2
        ? event.deltaY * rect.height
        : event.deltaY;
    const current = mapTransformRef.current;
    zoomAtPoint(current.scale * Math.exp(-delta * 0.0012), event.clientX, event.clientY, false);
    window.clearTimeout(zoomSyncTimerRef.current);
    zoomSyncTimerRef.current = window.setTimeout(() => {
      setZoom(mapTransformRef.current.scale);
    }, 120);
  };

  mapWheelHandlerRef.current = handleMapWheel;

  useEffect(() => {
    const viewport = mapViewRef.current;
    if (!viewport) return undefined;

    const wheelListener = (event) => mapWheelHandlerRef.current?.(event);
    viewport.addEventListener("wheel", wheelListener, { passive: false });
    return () => viewport.removeEventListener("wheel", wheelListener);
  }, []);

  const handleMapClickCapture = (event) => {
    if (Date.now() < suppressMapClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressMapClickUntilRef.current = 0;
    }
  };

  const selectLocation = (location) => {
    setListSelectedLocation(location);
    onClearSelection?.();
    if (sheetPosition === "full" && window.matchMedia("(max-width: 600px)").matches) {
      setSheetPosition("half");
    }
  };

  const getSheetSnapHeights = () => {
    const mapHeight = mapViewRef.current?.getBoundingClientRect().height || window.innerHeight;
    return [176, mapHeight * 0.52, Math.max(240, mapHeight - 72)];
  };

  const handleSheetPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const sheet = locationSheetRef.current;
    if (!sheet) return;

    sheetDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: sheet.getBoundingClientRect().height,
      moved: false,
    };
    // Keep receiving movement when the finger leaves the narrow handle.
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
    setIsSheetDragging(true);
  };

  const handleSheetPointerMove = (event) => {
    const drag = sheetDragRef.current;
    const sheet = locationSheetRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !sheet) return;

    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaY) > 5) drag.moved = true;
    if (!drag.moved) return;

    const [collapsed, , expanded] = getSheetSnapHeights();
    const height = Math.max(collapsed, Math.min(expanded, drag.startHeight - deltaY));
    // Snap heights are CSS !important rules, so drag height must also be important.
    sheet.style.setProperty("height", `${height}px`, "important");
    event.preventDefault();
    event.stopPropagation();
  };

  const finishSheetPointer = (event) => {
    const drag = sheetDragRef.current;
    const sheet = locationSheetRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !sheet) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.moved) {
      const height = sheet.getBoundingClientRect().height;
      const snaps = getSheetSnapHeights();
      const nearestIndex = snaps.reduce((closest, value, index) =>
        Math.abs(value - height) < Math.abs(snaps[closest] - height) ? index : closest, 0
      );
      setSheetPosition(["collapsed", "half", "full"][nearestIndex]);
      suppressSheetClickRef.current = true;
      window.setTimeout(() => { suppressSheetClickRef.current = false; }, 250);
    }

    if (drag.moved) {
      window.requestAnimationFrame(() => {
        sheet.style.removeProperty("height");
      });
    } else {
      sheet.style.removeProperty("height");
    }
    sheetDragRef.current = null;
    setIsSheetDragging(false);
  };

  const cycleSheetPosition = () => {
    if (suppressSheetClickRef.current) return;
    setSheetPosition((current) =>
      current === "collapsed" ? "half" : current === "half" ? "full" : "collapsed"
    );
  };

  const clearSelection = () => {
    setListSelectedLocation(null);
    onClearSelection?.();
  };

  const updateSearch = (value) => {
    setSearch(value);
    const query = value.trim().toLowerCase();
    if (query && sheetPosition === "collapsed" && window.matchMedia("(max-width: 600px)").matches) {
      setSheetPosition("half");
    }
    if (query && selectedLocation && !selectedLocation.name.toLowerCase().includes(query)) {
      clearSelection();
    }
  };

  return (
    <main className={`map-page map-sheet-${sheetPosition}`}>
      {/* ================= MAP HEADER ================= */}

      <div className="map-page-header">
        <div>
          <span className="section-label">CAMPUS MAP</span>

          <h1>Find your way.</h1>

          <p>
            Explore buildings and campus locations using
            verified campus information.
          </p>
        </div>

        <div className="map-status">
          <span></span>
          Verified campus data
        </div>
      </div>

      {/* ================= MAP LAYOUT ================= */}

      <section className="map-layout">

        {/* ================= MAP CARD ================= */}

        <div className="map-card">

          <div className="map-card-header">
            <div>
              <span className="map-card-label">
                MANGALAYATAN UNIVERSITY
              </span>

              <h2>Campus map</h2>
            </div>

            <div className="map-card-verified">
              <span></span>
              Verified
            </div>
          </div>

          {/* ================= MAP VIEW ================= */}

          <div
            ref={mapViewRef}
            className={`map-view ${isMapInteracting ? "is-interacting" : ""}`}
            onPointerDown={handleMapPointerDown}
            onPointerMove={handleMapPointerMove}
            onPointerUp={finishMapPointer}
            onPointerCancel={finishMapPointer}
            onClickCapture={handleMapClickCapture}
          >

            <div
              ref={mapImageWrapperRef}
              className="map-image-wrapper"
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: mapLayerSize ? `${mapLayerSize.width}px` : "100%",
                height: mapLayerSize ? `${mapLayerSize.height}px` : "100%",
                marginLeft: mapLayerSize ? `${-mapLayerSize.width / 2}px` : "-50%",
                marginTop: mapLayerSize ? `${-mapLayerSize.height / 2}px` : "-50%",
                transform: `translate3d(${mapTransformRef.current.x}px, ${mapTransformRef.current.y}px, 0) scale(${mapTransformRef.current.scale})`,
              }}
            >
              <img
                ref={mapImageRef}
                src="/mangalayatan-campus-map.jpg"
                alt="Mangalayatan University campus map"
                className="campus-map-image"
                draggable={false}
              />
            </div>

            {/* MAP CONTROLS */}

            <div className="map-controls">

              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= MAX_MAP_SCALE}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <span className="map-control-fallback">+</span><svg className="map-control-svg" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="M12 5v14M5 12h14" /></svg>
              </button>

              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= MIN_MAP_SCALE}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <span className="map-control-fallback">−</span><svg className="map-control-svg" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="M5 12h14" /></svg>
              </button>

              <button
                type="button"
                onClick={resetZoom}
                aria-label="Reset map view"
                title="Reset map view"
              >
                <span className="map-control-fallback">↻</span><svg className="map-control-svg" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="M20 11a8 8 0 1 0 2 5" /><path d="M20 4v7h-7" /></svg>
              </button>

            </div>


          </div>

          {/* Selected location details are kept below the image canvas. */}
            {/* SELECTED LOCATION INFORMATION */}

            {selectedLocation && (
              <div className={`map-selected-card${classroomPanel.open && classroomPanel.locationId === selectedLocation.id ? " is-classroom-view" : ""}`}>
                <div className="map-location-details-view" style={{ display: "contents" }}>

                <div className="map-selected-icon">
                  {getLocationIcon(selectedLocation.type)}
                </div>

                <div className="map-selected-content">
                  <span>{selectedLocation.kind === "room"
                    ? `Room record · ${selectedLocation.block || "Block unavailable"}`
                    : selectedLocation.type || "Campus location"}</span>
                  <strong>{selectedLocation.name}</strong>
                  {selectedLocation.kind !== "room" && selectedLocation.is_verified !== true && (
                    <span className="location-unverified-label">Unverified</span>
                  )}
                  {selectedLocationPhotos.length > 0 && (
                    <div className="map-selected-gallery" aria-label={`${selectedLocation.name} photos`}>
                      {selectedLocationPhotos.map((photo, index) => (
                        <figure className="map-selected-gallery-item" key={`${selectedLocation.id}-${photo.src}-${index}`}>
                          <img src={photo.src} alt={photo.altText} />
                          {photo.caption && <figcaption>{photo.caption}</figcaption>}
                        </figure>
                      ))}
                    </div>
                  )}
                  {selectedLocation.kind === "room" ? (
                    <>
                      <dl className="map-selected-details">
                        {[
                          ["Room number", selectedLocation.roomNumber],
                          ["Block", selectedLocation.block],
                          ["Floor", selectedLocation.floor],
                          ["Room type", selectedLocation.roomType],
                          ["Academic unit", selectedLocation.academicUnit],
                          ["Seating capacity", selectedLocation.seatingCapacity],
                          ["Projector / LCD", selectedLocation.projectorLcd],
                          ["Sharing status", selectedLocation.sharingStatus],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value === null || value === undefined || value === ""
                              ? "Unavailable in source record."
                              : value}</dd>
                          </div>
                        ))}
                      </dl>
                      {selectedLocation.qualityFlags?.length > 0 && (
                        <p className="room-quality-note" role="note">
                          {selectedLocation.qualityFlags.includes("duplicate_block_floor_room")
                            ? "This room number appears more than once on this block and floor. Please confirm with the university administration."
                            : selectedLocation.qualityFlags.includes("duplicate_room_number_in_block")
                              ? "This room number is listed more than once in this block. The floor shown distinguishes this record."
                              : "Some source fields are incomplete; missing values are left unknown."}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <dl className="map-selected-details">
                        <div>
                          <dt>Description</dt>
                          <dd>{selectedLocation.description || "Unavailable in verified records."}</dd>
                        </div>
                        <div>
                          <dt>Zone</dt>
                          <dd>{selectedLocation.zone || "Unavailable in verified records."}</dd>
                        </div>
                      </dl>
                    </>
                  )}

                  <div className="map-selected-actions" aria-label="Location actions">
                    {roomDirectory.status === "ready" && matchingClassrooms.length > 0 && <button type="button" onClick={loadClassrooms}>Find Classrooms</button>}
                    {hasSavedCoordinates && <button type="button" onClick={openDirections}>Get Directions</button>}
                    {selectedLocationPhotos.length > 0 && <button type="button" onClick={openPhotos}>View Photos</button>}
                    <button className="map-ask-ai-button" type="button" onClick={() => onAskAboutLocation?.(selectedLocation)}><svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="m12 2 1.7 6.3L20 10l-6.3 1.7L12 18l-1.7-6.3L4 10l6.3-1.7L12 2Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>Ask About It (AI)</button>
                  </div>

                  {hasSavedCoordinates && (
                    <p className="map-selected-action-note">
                      Directions use saved coordinates as a map pin; the pin may not mark an accessible entrance{selectedLocation.is_verified === true ? "." : " and is unverified."}
                    </p>
                  )}
                  {actionNotice && <p className="map-selected-action-notice" role="status">{actionNotice}</p>}

                  {classroomPanel.open && classroomPanel.locationId === selectedLocation.id && (
                    <section className="map-classroom-panel" aria-live="polite">
                      <div className="map-classroom-panel-heading">
                        <h3>Classrooms</h3>
                        <button type="button" onClick={() => setClassroomPanel((current) => ({ ...current, open: false }))} aria-label="Close classroom list">×</button>
                      </div>
                      {classroomPanel.status === "loading" && <p role="status">Loading rooms linked to this location…</p>}
                      {classroomPanel.status === "error" && (
                        <>
                          <p role="status">{classroomPanel.error}</p>
                          <button type="button" className="map-classroom-retry" onClick={loadClassrooms}>Try again</button>
                        </>
                      )}
                      {classroomPanel.status === "empty" && <p>No room records are linked to this building or block.</p>}
                      {classroomPanel.status === "ready" && (
                        <ul className="map-classroom-list">
                          {classroomPanel.rooms.map((room) => (
                            <li key={room.id}>
                              <strong>{room.roomNumber || "Room number unavailable"}</strong>
                              <span>{room.block || "Block unavailable"}</span>
                              <dl>
                                {[["Floor", room.floor], ["Department", room.academicUnit], ["Room type", room.roomType]]
                                  .filter(([, value]) => value !== null && value !== undefined && value !== "")
                                  .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                              </dl>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </div>

                </div>

                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Close selected location"
                >
                  ×
                </button>

                {classroomPanel.open && classroomPanel.locationId === selectedLocation.id && (
                  <section className="map-classroom-view" style={{ display: "none" }} aria-live="polite">
                    <header className="map-classroom-view-header">
                      <button type="button" onClick={closeClassrooms} aria-label="Back to location details">Back</button>
                      <div>
                        <h3>Classrooms</h3>
                        <span>{selectedLocation.kind === "room" ? selectedLocation.block || "Block unavailable" : selectedLocation.name}</span>
                      </div>
                    </header>
                    <div className="map-classroom-search">
                      <label className="visually-hidden" htmlFor="map-classroom-search-input">Search room or department</label>
                      <input
                        id="map-classroom-search-input"
                        type="text"
                        aria-label="Search room or department"
                        placeholder="Search room or department"
                        value={classroomSearch}
                        onChange={(event) => setClassroomSearch(event.target.value)}
                      />
                      {classroomSearch && (
                        <button type="button" onClick={() => setClassroomSearch("")} aria-label="Clear room search">×</button>
                      )}
                    </div>
                    {classroomPanel.status === "ready" && (
                      <p className="map-classroom-result-count" aria-live="polite">
                        {filteredClassroomRooms.length} {filteredClassroomRooms.length === 1 ? "room" : "rooms"}
                      </p>
                    )}
                    {classroomPanel.status === "loading" && <p className="map-classroom-view-message" role="status">Loading rooms linked to this location…</p>}
                    {classroomPanel.status === "error" && (
                      <div className="map-classroom-view-message" role="status">
                        <p>{classroomPanel.error}</p>
                        <button type="button" className="map-classroom-retry" onClick={loadClassrooms}>Try again</button>
                      </div>
                    )}
                    {classroomPanel.status === "empty" && <p className="map-classroom-view-message">No room records are linked to this building or block.</p>}
                    {classroomPanel.status === "ready" && filteredClassroomRooms.length === 0 && (
                      <p className="map-classroom-view-message" role="status">No rooms match your search.</p>
                    )}
                    {classroomPanel.status === "ready" && filteredClassroomRooms.length > 0 && (
                      <ul className="map-classroom-list">
                        {filteredClassroomRooms.map((room) => (
                          <li key={room.id}>
                            <strong>{room.roomNumber || "Room number unavailable"}</strong>
                            <span>{room.block || "Block unavailable"}</span>
                            <dl>
                              {[["Floor", room.floor], ["Department", room.academicUnit], ["Room type", room.roomType]]
                                .filter(([, value]) => value !== null && value !== undefined && value !== "")
                                .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                            </dl>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            )}
        </div>

        {/* ================= LOCATIONS PANEL ================= */}

        <aside
          ref={locationSheetRef}
          className={`locations-card location-sheet sheet-${sheetPosition} ${isSheetDragging ? "is-sheet-dragging" : ""} ${selectedLocation ? "has-selected-location" : ""}`}
        >

          <button
            type="button"
            className={`location-sheet-handle ${showSheetHintBounce ? "has-first-visit-bounce" : ""}`}
            aria-label={`Locations panel is ${sheetPosition}. Tap to change position or drag to resize.`}
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={finishSheetPointer}
            onPointerCancel={finishSheetPointer}
            onLostPointerCapture={finishSheetPointer}
            onClick={cycleSheetPosition}
          >
            <span className="location-sheet-grip" aria-hidden="true" />
            <span className="location-sheet-cue">
              <span className="location-sheet-chevron" aria-hidden="true" />
              <span>
                {sheetPosition === "collapsed"
                  ? "Swipe up to explore locations"
                  : sheetPosition === "half"
                    ? `Explore campus · ${verifiedCampusLocations.length} locations`
                    : ""}
              </span>
            </span>
          </button>

          <div className="locations-header">

            <div>
              <span className="section-label">
                VERIFIED LOCATIONS
              </span>

              <h2>Explore campus</h2>
            </div>

            <div className="locations-header-actions">
              {selectedLocation && (
                <button
                  type="button"
                  className="clear-map-selection"
                  onClick={clearSelection}
                >
                  Clear selection
                </button>
              )}
              <span className="location-count" aria-label={`${filteredLocations.length} search results`}>
                {filteredLocations.length}
              </span>
            </div>

          </div>

          {/* SEARCH */}

          <div className="location-search">

            <span className="location-search-symbol"><span className="location-search-fallback">⌕</span><svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><circle cx="10.8" cy="10.8" r="6.4" /><path d="m16 16 4.5 4.5" /></svg></span>

            <input
              type="text"
              value={search}
              aria-label="Search campus buildings and rooms"
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Search buildings or rooms..."
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear location search"
              >
                ×
              </button>
            )}

          </div>

          {/* LOCATION LIST */}

          <div className="location-list" aria-live="polite">

            {search && roomSearchState === "loading" && (
              <div className="location-search-empty" role="status">
                Searching room records...
              </div>
            )}

            {search && roomSearchState === "error" && (
              <div className="location-search-empty" role="status">
                {roomSearchSnapshot.query === search.trim()
                  ? roomSearchSnapshot.error
                  : "Room search is unavailable."}
              </div>
            )}

            {search && filteredLocations.length === 0 && !["loading", "error"].includes(roomSearchState) && (
              <div className="location-search-empty">
                No locations match “{search}”.
              </div>
            )}

            {filteredLocations.length > 0 ? (
              filteredLocations.map((location) => (
                <button
                  type="button"
                  ref={location.id === selectedLocation?.id ? selectedListItemRef : null}
                  className={`location-item ${
                    selectedLocation?.id === location.id
                      ? "selected"
                      : ""
                  }`}
                  aria-pressed={selectedLocation?.id === location.id}
                  key={location.id}
                  onClick={() => selectLocation(location)}
                >

                  <div className="location-icon">
                    {getLocationIcon(location.type)}
                  </div>

                  <div className="location-info">

                    <strong>
                      {location.name}
                    </strong>

                    {location.kind !== "room" && location.is_verified !== true && (
                      <span className="location-unverified-label">Unverified</span>
                    )}

                    {location.kind === "room" && (
                      <span>
                        {location.block || "Block unavailable"}
                        {location.floor == null ? " · Floor unavailable" : ` · Floor ${location.floor}`}
                        {location.roomType ? ` · ${location.roomType}` : " · Room type unavailable"}
                      </span>
                    )}

                    <span>
                      {location.type}
                      {location.zone
                        ? ` · ${location.zone}`
                        : ""}
                    </span>

                  </div>

                  {selectedLocation?.id === location.id && (
                    <span className="location-selected-label">Selected</span>
                  )}

                  <span className="location-arrow">
                    →
                  </span>

                </button>
              ))
            ) : (
              <div className="no-results">

                <strong>
                  No location found
                </strong>

                <span>
                  Try another building or facility.
                </span>

              </div>
            )}

          </div>

          {/* TRUST NOTE */}

          <div className="map-trust-note">

            <span>✓</span>

            <p>
              Locations shown here come from
              verified campus data. No location
              is guessed.
            </p>

          </div>

        </aside>

      </section>
      {photoGalleryOpen && selectedLocationPhotos[photoGalleryIndex] && (
        <div
          className="map-photo-viewer-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPhotoGalleryOpen(false);
          }}
        >
          <section className="map-photo-viewer" role="dialog" aria-modal="true" aria-label={`${selectedLocation.name} photo gallery`}>
            <button className="map-photo-viewer-close" type="button" onClick={() => setPhotoGalleryOpen(false)} aria-label="Close photo gallery">×</button>
            <figure>
              <img src={selectedLocationPhotos[photoGalleryIndex].src} alt={selectedLocationPhotos[photoGalleryIndex].altText} />
              {selectedLocationPhotos[photoGalleryIndex].caption && <figcaption>{selectedLocationPhotos[photoGalleryIndex].caption}</figcaption>}
            </figure>
            {selectedLocationPhotos.length > 1 && (
              <div className="map-photo-viewer-controls">
                <button type="button" onClick={() => setPhotoGalleryIndex((index) => (index - 1 + selectedLocationPhotos.length) % selectedLocationPhotos.length)} aria-label="Previous photo">Previous</button>
                <span>{photoGalleryIndex + 1} / {selectedLocationPhotos.length}</span>
                <button type="button" onClick={() => setPhotoGalleryIndex((index) => (index + 1) % selectedLocationPhotos.length)} aria-label="Next photo">Next</button>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}


/* =========================================================
   MAIN APP
   ========================================================= */

function App() {
  const [hasEnteredCampus, setHasEnteredCampus] = useState(false);
  const [isEnteringCampus, setIsEnteringCampus] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [activePage, setActivePage] = useState("home");
  const [mapSelectionId, setMapSelectionId] = useState(null);
  const [assistantBuildingId, setAssistantBuildingId] = useState(null);
  const [assistantLocationContext, setAssistantLocationContext] = useState(null);
  const [campusLocations, setCampusLocations] = useState([]);
  const [roomSearchSnapshot, setRoomSearchSnapshot] = useState({ query: "", status: "idle", results: [] });
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  const [homeScheduleEntries, setHomeScheduleEntries] = useState(readScheduleEntries);
  const [scheduleClock, setScheduleClock] = useState(() => new Date());

  useEffect(() => {
    if (!isEnteringCampus) return undefined;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      setHasEnteredCampus(true);
      setIsEnteringCampus(false);
    }, prefersReducedMotion ? 260 : 1050);
    return () => window.clearTimeout(timer);
  }, [isEnteringCampus]);

  useEffect(() => {
    if (activePage === "home") {
      setHomeScheduleEntries(readScheduleEntries());
    }
  }, [activePage]);

  useEffect(() => {
    const timer = window.setInterval(() => setScheduleClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const query = search.trim();
    if (!query) return undefined;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setRoomSearchSnapshot({ query, status: "loading", results: [] });
      try {
        const results = [];
        let total = Infinity;
        for (let offset = 0; offset < total; offset += 50) {
          const response = await fetch(
            `${API_BASE_URL}/api/rooms?q=${encodeURIComponent(query)}&limit=50&offset=${offset}`,
            { cache: "no-store" }
          );
          const result = await response.json();
          if (!response.ok || result?.success !== true || !Array.isArray(result.data)) {
            throw new Error(response.status >= 500
              ? "The room directory could not be searched. Check the local migration and import."
              : result?.message || "Room search is unavailable.");
          }
          results.push(...result.data);
          total = result.total ?? result.count ?? results.length;
          if (!result.data.length) break;
        }
        if (!cancelled) {
          setRoomSearchSnapshot({ query, status: "ready", results, error: "" });
        }
      } catch (error) {
        if (!cancelled) {
          setRoomSearchSnapshot({ query, status: "error", results: [], error: error.message });
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search]);

  const todayName = scheduleClock.toLocaleDateString("en-US", { weekday: "long" });
  const currentMinutes = scheduleClock.getHours() * 60 + scheduleClock.getMinutes();
  const todayScheduleEntries = homeScheduleEntries
    .filter((entry) => entry.day === todayName)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const homeNextClass = todayScheduleEntries.find((entry) => {
    const [endHour, endMinute] = entry.endTime.split(":").map(Number);
    return endHour * 60 + endMinute > currentMinutes;
  });
  const isHomeClassInProgress = homeNextClass
    ? (() => {
        const [startHour, startMinute] = homeNextClass.startTime.split(":").map(Number);
        const [endHour, endMinute] = homeNextClass.endTime.split(":").map(Number);
        const start = startHour * 60 + startMinute;
        const end = endHour * 60 + endMinute;
        return start <= currentMinutes && currentMinutes < end;
      })()
    : false;
  const homeClassBuilding = homeNextClass?.buildingId
    ? campusLocations.find((location) =>
        location.id === homeNextClass.buildingId && location.is_verified === true
      )
    : null;

  useEffect(() => {
    if (!hasEnteredCampus) return undefined;
    let cancelled = false;

    const loadCampusLocations = async () => {
      try {
        setLocationsLoading(true);
        setLocationsError("");

        const response = await fetch(`${API_BASE_URL}/api/buildings`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load verified campus data.");
        }

        const result = await response.json();

        if (!result.success || !Array.isArray(result.data)) {
          throw new Error("Campus API returned an invalid response.");
        }

        if (!cancelled) {
          setCampusLocations(result.data);
        }
      } catch (error) {
        console.error("Campus locations error:", error);

        if (!cancelled) {
          setLocationsError(
            "Verified campus data could not be loaded. Please make sure the backend is running."
          );
        }
      } finally {
        if (!cancelled) {
          setLocationsLoading(false);
        }
      }
    };

    loadCampusLocations();

    return () => {
      cancelled = true;
    };
  }, [hasEnteredCampus]);

  const buildingSearchResults = campusLocations.filter((location) => {
    const query = search.toLowerCase().trim();

    if (!query) return false;

    const searchableText = [
      location.name,
      location.type,
      location.description,
      location.zone,
      ...(location.keywords || []),
    ]
      .join(" ")
      .toLowerCase();

    return searchableText.includes(query);
  });

  const searchResults = [
    ...(roomSearchSnapshot.query === search.trim() && roomSearchSnapshot.status === "ready" ? roomSearchSnapshot.results : []).map((room) => ({
      ...room,
      kind: "room",
      name: room.roomNumber,
      type: room.roomType || "Room record",
      description: [room.block, room.floor == null ? null : `Floor ${room.floor}`].filter(Boolean).join(" · "),
    })),
    ...buildingSearchResults,
  ];
  const selectedLocationPhotos = selectedLocation?.kind === "room"
    ? []
    : getLocationPhotos(selectedLocation);
  const roomSearchState = !search.trim()
    ? "idle"
    : roomSearchSnapshot.query === search.trim()
      ? roomSearchSnapshot.status
      : "loading";

  const quickPlaces = [
    { name: "Library", type: "Library", icon: "L" },
    { name: "Canteen", type: "Food", icon: "F" },
    { name: "Labs", type: "Lab", icon: "⌘" },
    { name: "Washrooms", type: "Facility", icon: "W" },
  ];

  const getLocationIcon = (type) => {
    if (type === "Library") return "L";
    if (type === "Lab") return "⌘";
    if (type === "Food") return "F";
    if (type === "Facility") return "W";

    return "•";
  };

  const handleQuickPlace = (place, useSearchTerm = false) => {
    setSelectedLocation(null);
    setSearch(useSearchTerm && place.searchTerm ? place.searchTerm : place.name);
  };

  const handleResultClick = (location) => {
    setSelectedLocation(location);
  };

  const clearSearch = () => {
    setSearch("");
    setSelectedLocation(null);
  };

  const scrollToPageTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goHome = () => {
    scrollToPageTop();
    setHomeScheduleEntries(readScheduleEntries());
    setActivePage("home");
    setSearch("");
    setSelectedLocation(null);
  };

  const goMap = () => {
    scrollToPageTop();
    setActivePage("map");
    setSearch("");
    setSelectedLocation(null);
    setMapSelectionId(null);
  };

  const handleViewBuildingOnMap = (building) => {
    if (building?.is_verified !== true || !building.id) return;

    const campusBuilding = campusLocations.find((location) =>
      location.id === building.id &&
      location.is_verified === true
    );
    if (!campusBuilding) return;

    setMapSelectionId(campusBuilding.id);
    setSearch("");
    setSelectedLocation(null);
    scrollToPageTop();
    setActivePage("map");
  };

  const canSelectBuildingOnMap = (building) =>
    building?.is_verified === true &&
    Boolean(building.id) &&
    campusLocations.some((location) =>
      location.id === building.id && location.is_verified === true
    );

  const openAssistantForBuilding = (buildingId) => {
    const building = campusLocations.find((location) =>
      location.id === buildingId && location.is_verified === true
    );
    if (!building) return;

    setAssistantBuildingId(building.id);
    setAssistantLocationContext(null);
    scrollToPageTop();
    setActivePage("ai");
  };

  const openAssistantForLocation = (location) => {
    if (!location) return;
    if (location.is_verified === true && location.id) {
      openAssistantForBuilding(location.id);
      return;
    }
    setAssistantBuildingId(null);
    setAssistantLocationContext({
      id: location.id,
      kind: location.kind === "room" ? "room" : "location",
      name: location.name,
      type: location.type,
      description: location.description,
      zone: location.zone,
      block: location.block,
      floor: location.floor,
      roomNumber: location.roomNumber,
      roomType: location.roomType,
      academicUnit: location.academicUnit,
      latitude: location.latitude !== null && location.latitude !== undefined && location.latitude !== "" && Number.isFinite(Number(location.latitude)) ? Number(location.latitude) : undefined,
      longitude: location.longitude !== null && location.longitude !== undefined && location.longitude !== "" && Number.isFinite(Number(location.longitude)) ? Number(location.longitude) : undefined,
      isVerified: false,
    });
    scrollToPageTop();
    setActivePage("ai");
  };

  const goAI = () => {
    scrollToPageTop();
    setAssistantBuildingId(null);
    setAssistantLocationContext(null);
    setActivePage("ai");
    setSearch("");
    setSelectedLocation(null);
  };

  const enterCampus = (campusId) => {
    if (campusId !== "mangalayatan") return;
    if (!hasEnteredCampus && !isEnteringCampus) setIsEnteringCampus(true);
  };

  if (!hasEnteredCampus) {
    return (
      <LandingPage
        isEntering={isEnteringCampus}
          onEnterCampus={enterCampus}
      />
    );
  }

  return (
    <div className="app">

      {/* =====================================================
          HEADER
          ===================================================== */}

      <header className={`topbar ${activePage === "home" ? "topbar-home" : "topbar-page"}`}>

        <button
          className="brand"
          type="button"
          onClick={goHome}
          aria-label="Go to Campus Guide AI home"
        >

          <div className="brand-icon brand-icon-desktop" aria-hidden="true">C</div>
          <div className="brand-icon brand-icon-mobile" aria-hidden="true" style={{ display: "none" }}>
            <svg viewBox="0 0 48 48" role="img">
              <defs>
                <linearGradient id="campus-cap-gradient" x1="5" y1="38" x2="42" y2="8" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#5fd08f" />
                  <stop offset="1" stopColor="#5fd08f" />
                </linearGradient>
              </defs>
              <path d="m4 18 20-10 20 10-20 10L4 18Z" fill="none" stroke="url(#campus-cap-gradient)" strokeWidth="2.8" strokeLinejoin="round" />
              <path d="M12 22v11c7 6 17 6 24 0V22M43 19v13" fill="none" stroke="url(#campus-cap-gradient)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <div className="brand-lockup">
            <div className="brand-name">Campus Guide <span>AI</span></div>
            <span className="brand-tagline" style={{ display: "none" }}>YOUR CAMPUS GUIDE</span>
          </div>

        </button>

        <nav className="desktop-nav" aria-label="Primary navigation">

          <button
            className={`nav-link ${
              activePage === "home" ? "active" : ""
            }`}
            onClick={goHome}
          >
            Home
          </button>

          <button
            className={`nav-link ${
              activePage === "map" ? "active" : ""
            }`}
            onClick={goMap}
          >
            Map
          </button>

          <button
            className={`nav-link ${
              activePage === "ai" ? "active" : ""
            }`}
            onClick={goAI}
          >
            AI Assistant
          </button>

        </nav>

        <button
          className="profile-button"
          aria-label="Profile"
          type="button"
        >
          •
        </button>

      </header>


      {/* =====================================================
          PAGE CONTENT
          ===================================================== */}

      {activePage === "ai" ? (

        <AIAssistant
          apiBaseUrl={API_BASE_URL}
          onViewOnMap={handleViewBuildingOnMap}
          canViewOnMap={canSelectBuildingOnMap}
          campusLocations={campusLocations}
          selectedBuildingId={assistantBuildingId}
          selectedBuildingName={campusLocations.find((location) =>
            location.id === assistantBuildingId && location.is_verified === true
          )?.name || ""}
          selectedLocationContext={assistantLocationContext}
          onClearBuildingContext={() => { setAssistantBuildingId(null); setAssistantLocationContext(null); }}
        />

      ) : activePage === "map" ? (

        <MapPage
          campusLocations={campusLocations}
          selectedLocationId={mapSelectionId}
          onClearSelection={() => setMapSelectionId(null)}
          onAskAboutLocation={openAssistantForLocation}
        />

      ) : (

        <main className="container">

          {/* ================= CAMPUS LABEL ================= */}

          <div className="campus-label">
            <span className="campus-name-desktop">MANGALAYATAN UNIVERSITY</span>
            <span className="campus-name-mobile" aria-hidden="true" style={{ display: "none" }}>Mangalayatan University</span>

            <div className="verified-badge">
              <i></i>
              Verified campus data
            </div>

          </div>

          {locationsLoading && (
            <div className="map-trust-note" style={{ marginTop: "18px" }}>
              <span>•</span>
              <p>Loading verified campus data…</p>
            </div>
          )}

          {locationsError && (
            <div className="map-trust-note" style={{ marginTop: "18px" }}>
              <span>!</span>
              <p>{locationsError}</p>
            </div>
          )}


          {/* ================= HERO ================= */}

          <section className="hero">

            <h1 className="home-desktop-title">
              Find where you
              <br />
              <span>need to go.</span>
            </h1>

            <p className="home-desktop-copy">
              Find classrooms, buildings and campus facilities
              without wasting time.
            </p>

            <p className="home-mobile-kicker" style={{ display: "none" }}>YOUR CAMPUS GUIDE</p>
            <h1 className="home-mobile-title" style={{ display: "none" }}>Ask. Explore.<br /><span>Navigate.</span></h1>
            <p className="home-mobile-copy" style={{ display: "none" }}>Your AI companion for everything on campus.</p>

          </section>


          {/* ================= SEARCH ================= */}

          <section className="search-section">

            <div className={`search-box${search ? " has-value" : ""}`}>

              <span className="search-symbol">
                <svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="m12 2 1.7 6.3L20 10l-6.3 1.7L12 18l-1.7-6.3L4 10l6.3-1.7L12 2Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>
                <span className="search-symbol-fallback">⌕</span>
              </span>

              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSelectedLocation(null);
                }}
                placeholder="Search a building, classroom, lab..."
              />

              {!search && <span className="mobile-search-placeholder" aria-hidden="true" style={{ display: "none" }}>Search rooms and places...</span>}

              {search && (
                <button
                  className="clear-button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  type="button"
                >
                  ×
                </button>
              )}

              <button
                className="explore-button"
                onClick={() => {
                  if (searchResults.length > 0) {
                    setSelectedLocation(
                      searchResults[0]
                    );
                  }
                }}
                type="button"
              >
                Explore
                <span>→</span>
              </button>

              {search && <button className="mobile-search-submit" style={{ display: "none" }} type="button" aria-label="Explore search results" onClick={() => {
                if (searchResults.length > 0) setSelectedLocation(searchResults[0]);
              }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg></button>}

            </div>


            {/* ================= SEARCH RESULTS ================= */}

            {search && !selectedLocation && (

              <div className="search-results">

                <div className="results-top">

                  <span>
                    SEARCH RESULTS
                  </span>

                  <strong>
                    {searchResults.length}
                  </strong>

                </div>

                {searchResults.length > 0 ? (

                  searchResults.map((location) => (

                    <button
                      className="search-result"
                      key={location.id}
                      onClick={() =>
                        handleResultClick(location)
                      }
                      type="button"
                    >

                      <div className="result-icon">
                        {getLocationIcon(
                          location.type
                        )}
                      </div>

                      <div className="result-info">

                        <strong>
                          {location.name}
                        </strong>

                        <span>
                          {location.kind === "room"
                            ? `${location.block}${location.floor == null ? "" : ` · Floor ${location.floor}`}${location.roomType ? ` · ${location.roomType}` : " · Room type unavailable"}`
                            : `${location.type} · ${location.description}`}
                        </span>

                      </div>

                      <span className="result-arrow">
                        →
                      </span>

                    </button>

                  ))

                ) : roomSearchState === "loading" ? (
                  <div className="no-results" role="status">Searching room records…</div>
                ) : roomSearchState === "error" ? (
                  <div className="no-results" role="status">
                    <strong>Room search is unavailable</strong>
                    <span>{roomSearchSnapshot.query === search.trim() ? roomSearchSnapshot.error : "Check the local room directory setup."}</span>
                  </div>
                ) : (

                  <div className="no-results">

                    <strong>
                      No location found
                    </strong>

                    <span>
                      Try another building, room or facility.
                    </span>

                  </div>

                )}

              </div>

            )}


            {/* ================= LOCATION DETAILS ================= */}

            {selectedLocation && (

              <div className={`location-details${selectedLocationPhotos[0] ? " has-photo" : ""}`}>

                {selectedLocationPhotos[0] && (
                  <figure className="location-photo-frame">
                    <img
                      className="location-photo"
                      src={selectedLocationPhotos[0].src}
                      alt={selectedLocationPhotos[0].altText}
                    />
                    {selectedLocationPhotos[0].caption && (
                      <figcaption>{selectedLocationPhotos[0].caption}</figcaption>
                    )}
                  </figure>
                )}

                <div className="location-details-header">

                  <div className="location-big-icon">
                    {getLocationIcon(
                      selectedLocation.type
                    )}
                  </div>

                  <button
                    className="location-close"
                    onClick={() =>
                      setSelectedLocation(null)
                    }
                    aria-label="Close location"
                    type="button"
                  >
                    ×
                  </button>

                </div>

                <div className="location-details-content">

                  <span className="location-type">
                    {selectedLocation.kind === "room" ? `Room record · ${selectedLocation.block}` : selectedLocation.type}
                  </span>

                  <h2>
                    {selectedLocation.name}
                  </h2>

                  {selectedLocation.kind !== "room" && (
                    <dl className="location-info-grid">
                      <div className="location-info-description">
                        <dt>Description</dt>
                        <dd>
                          {selectedLocation.is_verified === true && selectedLocation.description
                            ? selectedLocation.description
                            : "Unavailable in verified records."}
                        </dd>
                      </div>
                      <div>
                        <dt>Verification</dt>
                        <dd>
                          <span className={`location-verification-pill${selectedLocation.is_verified === true ? " is-verified" : " is-unverified"}`}>
                            {selectedLocation.is_verified === true ? "Verified" : "Unverified"}
                          </span>
                        </dd>
                      </div>
                      <div className={`location-coordinates${selectedLocation.is_verified === true &&
                        Number.isFinite(selectedLocation.latitude) &&
                        selectedLocation.latitude >= -90 && selectedLocation.latitude <= 90 &&
                        Number.isFinite(selectedLocation.longitude) &&
                        selectedLocation.longitude >= -180 && selectedLocation.longitude <= 180
                        ? "" : " is-unavailable"}`}>
                        <dt>Coordinates / map position</dt>
                        <dd>
                          {selectedLocation.is_verified === true &&
                          Number.isFinite(selectedLocation.latitude) &&
                          selectedLocation.latitude >= -90 &&
                          selectedLocation.latitude <= 90 &&
                          Number.isFinite(selectedLocation.longitude) &&
                          selectedLocation.longitude >= -180 &&
                          selectedLocation.longitude <= 180
                            ? `${selectedLocation.latitude}, ${selectedLocation.longitude}`
                            : "Unavailable — no verified coordinates."}
                        </dd>
                      </div>
                      {selectedLocation.is_verified === true && selectedLocation.zone && (
                        <div>
                          <dt>Zone</dt>
                          <dd>{selectedLocation.zone}</dd>
                        </div>
                      )}
                    </dl>
                  )}

                  {selectedLocation.kind === "room" && (
                    <>
                      {selectedLocation.qualityFlags?.length > 0 && (
                        <p className="room-quality-note" role="note">
                          {selectedLocation.qualityFlags.includes("duplicate_block_floor_room")
                            ? "This room number appears more than once on this block and floor. Please confirm with the university administration."
                            : selectedLocation.qualityFlags.includes("duplicate_room_number_in_block")
                              ? "This room number is listed more than once in this block. The floor shown distinguishes this record."
                              : "Some source fields are incomplete; missing values are left unknown."}
                        </p>
                      )}
                      <dl className="room-detail-grid">
                        {[
                          ["Block", selectedLocation.block],
                          ["Floor", selectedLocation.floor],
                          ["Academic unit", selectedLocation.academicUnit],
                          ["Room type", selectedLocation.roomType],
                          ["Seating capacity", selectedLocation.seatingCapacity],
                          ["Projector / LCD", selectedLocation.projectorLcd],
                          ["Sharing status", selectedLocation.sharingStatus],
                        ].filter(([, value]) => value !== null && value !== undefined && value !== "").map(([label, value]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </>
                  )}

                  {selectedLocation.keywords?.length > 0 && (

                    <div className="location-keywords">

                      {selectedLocation.keywords.map(
                        (keyword) => (
                          <span key={keyword}>
                            {keyword}
                          </span>
                        )
                      )}

                    </div>

                  )}

                  {selectedLocation.kind !== "room" && selectedLocation.is_verified === true && (
                    <>
                      <button
                        className="location-map-button"
                        onClick={goMap}
                        type="button"
                      >
                        View on campus map
                        <span>→</span>
                      </button>
                    </>
                  )}

                  <aside className="location-ai-panel">
                    <div className="location-ai-heading">
                      <span className="location-ai-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                          <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M5.99 5.99l2.12 2.12m7.78 7.78 2.12 2.12m0-12.02-2.12 2.12m-7.78 7.78-2.12 2.12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                          <circle cx="12" cy="12" r="3.1" stroke="currentColor" strokeWidth="1.8" />
                        </svg>
                      </span>
                      <span>
                        <strong>Explore this location</strong>
                        <small>Have questions about this place?</small>
                      </span>
                    </div>
                    <button className="location-ai-button" onClick={goAI} type="button">
                      Ask AI about this location
                      <span aria-hidden="true">&rarr;</span>
                    </button>
                  </aside>

                </div>

              </div>

            )}

          </section>


          {/* ================= HOME CONTENT ================= */}

          {!search && (

            <>

              <section className="home-action-grid" aria-label="Quick actions" style={{ display: "none" }}>
                <button className="home-action-card" type="button" onClick={goAI}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1" /><path d="m12 8 1.25 2.75L16 12l-2.75 1.25L12 16l-1.25-2.75L8 12l2.75-1.25L12 8Z" /></svg>
                  <span>AI Assistant</span>
                </button>
                <button className="home-action-card" type="button" onClick={goMap}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" /><path d="M9 3v15m6-12v15" /></svg>
                  <span>Campus Map</span>
                </button>
                <button className="home-action-card" type="button" onClick={() => handleQuickPlace({ name: "Library", searchTerm: "Library" }, true)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" /><path d="M4 6h12m-9 4h9m-9 4h9" /></svg>
                  <span>Library</span>
                </button>
                <button className="home-action-card" type="button" onClick={() => handleQuickPlace({ name: "Labs", searchTerm: "Lab" }, true)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3" /><path d="M8 16h8" /></svg>
                  <span>Labs</span>
                </button>
              </section>

              {/* QUICK DESTINATIONS */}

              <button className="home-map-banner" style={{ display: "none" }} type="button" onClick={goMap}>
                <span className="home-map-banner-image" aria-hidden="true" />
                <span className="home-map-banner-copy"><strong>Explore the campus</strong><small>Buildings and places on the map</small></span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
              </button>

              <section className="quick-section">

                <div className="section-label home-desktop-quick-heading">FIND IT FAST</div>
                <h2 className="home-explore-heading" style={{ display: "none" }}>Explore</h2>

                <div className="quick-grid quick-grid-desktop">

                  {quickPlaces.map((place) => (
                    <button className="quick-card" key={place.name} onClick={() => handleQuickPlace(place)} type="button">
                      <div className="quick-left"><span className="quick-icon">{place.icon}</span><strong>{place.name}</strong></div>
                      <span className="quick-arrow">→</span>
                    </button>
                  ))}

                </div>

                <div className="quick-grid quick-grid-mobile" style={{ display: "none" }}>

                  {[
                    ...quickPlaces.filter((place) => !["Washrooms", "Library", "Labs"].includes(place.name)).map((place) => ({
                      ...place,
                      searchTerm: place.name === "Labs" ? "Lab" : place.name,
                    })),
                    { name: "Hostels", searchTerm: "Hostel" },
                    { name: "Sports", searchTerm: "Sports" },
                  ].map((place) => (

                    <button
                      className="quick-card"
                      key={place.name}
                      onClick={() =>
                        handleQuickPlace(place, true)
                      }
                      type="button"
                    >

                      <div className="quick-left">

                        <span className="quick-icon">
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            {place.name === "Library" ? <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z" /><path d="M4 6h12m-9 4h9m-9 4h9" /></> :
                              place.name === "Canteen" ? <><path d="M4 3v7m3-7v7m-6-3h6m-3 3v11m12-18v18m0-18c3 2 4 6 0 9" /></> :
                                place.name === "Labs" ? <><path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3" /><path d="M8 16h8" /></> :
                                  place.name === "Hostels" ? <><path d="M3 21V7l9-4 9 4v14" /><path d="M8 21v-7h8v7M7 9h.01M12 9h.01M17 9h.01" /></> :
                                    <><path d="M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7l-8-4Z" /><path d="M7 13h10m-5-5v10" /></>}
                          </svg>
                        </span>

                        <strong>
                          {place.name}
                        </strong>

                      </div>

                      <span className="quick-arrow">
                        →
                      </span>

                    </button>

                  ))}

                </div>

              </section>


              {/* NEXT CLASS */}

              <section className="next-class-section">

                <div className="section-heading">

                  <div>

                    <span className="section-label">
                      UP NEXT
                    </span>

                    <h2>
                      Your next class
                    </h2>

                  </div>

                </div>


                {homeNextClass ? (
                  <div className="class-card">
                    <div className="class-time">
                      <strong>{formatScheduleTime(homeNextClass.startTime)}</strong>
                      <span>to {formatScheduleTime(homeNextClass.endTime)}</span>
                    </div>
                    <div className="class-line"></div>
                    <div className="class-details">
                      <span className="upcoming-label">
                        {isHomeClassInProgress ? "IN PROGRESS" : "UPCOMING"}
                      </span>
                      <h3>{homeNextClass.subject}</h3>
                      <p>{homeNextClass.place || "Location not specified"}</p>
                    </div>
                    {homeClassBuilding && (
                      <button className="navigate-button" type="button" onClick={() => handleViewBuildingOnMap(homeClassBuilding)}>
                        View on map <span aria-hidden="true">&rarr;</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="class-card class-card-empty">
                    <div className="class-empty-icon" aria-hidden="true">&#9638;</div>
                    <div className="class-details">
                      <span className="upcoming-label">TODAY</span>
                      <h3>No classes scheduled</h3>
                      <p>Your schedule is clear for today.</p>
                    </div>
                  </div>
                )}

              </section>


              {/* AI ASSISTANT */}

              <section className="ai-section">

                <div className="ai-content">

                  <span className="section-label">
                    CAMPUS ASSISTANT
                  </span>

                  <h2>
                    Can't find something?
                  </h2>

                  <p>
                    Ask Campus AI using verified campus
                    information.
                  </p>

                  <button
                    className="ai-button"
                    onClick={goAI}
                    type="button"
                  >
                    Ask Campus AI
                    <span>→</span>
                  </button>

                </div>

                <div className="ai-symbol">
                  ✦
                </div>

              </section>

            </>

          )}

        </main>

      )}


      {/* =====================================================
          MOBILE NAV
          ===================================================== */}

      <nav className="mobile-nav" aria-label="Primary navigation">

        <button
          className={`mobile-nav-item ${
            activePage === "home" ? "active" : ""
          }`}
          onClick={goHome}
          type="button"
          aria-label="Home"
        >
          <span><svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1V10Z" /></svg><span className="nav-symbol-fallback">⌂</span></span>
          <small>Home</small>
        </button>

        <button
          className={`mobile-nav-item ${
            activePage === "ai" ? "active" : ""
          }`}
          onClick={goAI}
          type="button"
          aria-label="AI"
        >
          <span><svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" /></svg><span className="nav-symbol-fallback">✦</span></span>
          <small>AI</small>
        </button>

        <button
          className={`mobile-nav-item ${
            activePage === "map" ? "active" : ""
          }`}
          onClick={goMap}
          type="button"
          aria-label="Map"
        >
          <span><svg viewBox="0 0 24 24" aria-hidden="true" style={{ display: "none" }}><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" /><path d="M9 3v15m6-12v15" /></svg><span className="nav-symbol-fallback">⌖</span></span>
          <small>Map</small>
        </button>

      </nav>

    </div>
  );
}

export default App;
