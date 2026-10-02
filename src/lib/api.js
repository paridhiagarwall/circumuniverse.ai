// Simple API fetch wrapper
const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('sne_token');
  
  const headers = {
    'Content-Type': 'application/json',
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
