import axios from 'axios';

const API = axios.create({
  // The live site and its API share one address. Only local development differs.
  baseURL: process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5001/api',
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

API.interceptors.response.use((r) => r, (err) => {
  if (err.response?.status === 401 && localStorage.getItem('token')) window.dispatchEvent(new Event('session-ended'));
  return Promise.reject(err);
});

export const errorText = (err) => err.response?.data?.error
  || (err.response ? 'Something went wrong. Please try again.' : 'No connection. Check your internet and try again.');

// Shrinks a photo on the phone before sending it, to save the seller's data.
export const shrinkPhoto = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('photo'))), 'image/jpeg', 0.8));
};

export const uploadPhoto = async (file) => {
  const body = file.type === 'application/pdf' ? file : await shrinkPhoto(file);
  return (await API.post('/images', body, { params: { name: file.name }, headers: { 'Content-Type': body.type } })).data;
};

export default API;
