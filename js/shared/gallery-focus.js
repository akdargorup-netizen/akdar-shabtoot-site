let _pendingId = null;
export function setGalleryFocus(id) {
_pendingId = id == null ? null : String(id);
}
export function takeGalleryFocus() {
const id = _pendingId;
_pendingId = null;
return id;
}
