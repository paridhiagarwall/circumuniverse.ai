// Simple API fetch wrapper
import { storeHeaders } from './storefront';
const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('sne_token');
  
  const headers = {
    'Content-Type': 'application/json',
    ...storeHeaders(endpoint),
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    // Dispatch a global event so AuthContext can handle session expiry gracefully
    window.dispatchEvent(new Event('session_expired'));
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || 'API Error');
  }

  return response.json();
};

// Separate from apiFetch because a multipart body needs the browser to set its
// own Content-Type (with the multipart boundary) — apiFetch always forces
// application/json, which would break the upload.
const uploadFile = async (file, endpoint) => {
  const token = localStorage.getItem('sne_token');
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${BASE_URL}/uploads/${endpoint}`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || 'Upload failed');
  }

  return response.json();
};

export const uploadRequirementFile = (file) => uploadFile(file, 'requirement');
export const uploadProductImage = (file) => uploadFile(file, 'product-image');

// Authenticated file download (the JSON-only apiFetch cannot return a binary
// body, and a plain <a href> would not carry the bearer token).
export const downloadFile = async (endpoint, fallbackName) => {
  const token = localStorage.getItem('sne_token');
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || 'Download failed');
  }
  const match = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '');
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = match ? match[1] : fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

// Opens an uploaded attachment (issue #141). Stored attachment URLs are not
// opened directly: the server checks the caller may see that file and returns
// a short-lived link, which also keeps working if the storage bucket is made
// private. The window opens synchronously (browsers block popups opened after
// an await) and is pointed at the link once it arrives.
export const openAttachment = async (url) => {
  const win = window.open('', '_blank');
  try {
    const { url: signed } = await apiFetch(`/uploads/signed-url?url=${encodeURIComponent(url)}`);
    const target = new URL(signed, window.location.origin).href;
    if (win) { win.opener = null; win.location.href = target; } else { window.location.href = target; }
  } catch (err) {
    if (win) win.close();
    alert(err.message || 'Could not open the attachment.');
  }
};
