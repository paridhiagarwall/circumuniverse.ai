// Simple API fetch wrapper
const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('sne_token');
  
  const headers = {
    'Content-Type': 'application/json',
    // Skips the Pinggy free-tier browser interstitial, which otherwise intercepts
    // this fetch (real browser User-Agent) and returns its HTML splash page instead
    // of proxying to the API.
    'x-pinggy-no-screen': 'true',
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
export const uploadRequirementFile = async (file) => {
  const token = localStorage.getItem('sne_token');
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${BASE_URL}/uploads/requirement`, {
    method: 'POST',
    headers: {
      'x-pinggy-no-screen': 'true',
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
