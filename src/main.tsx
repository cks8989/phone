import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { AuthProvider } from './contexts/AuthContext.tsx';
import App from './App.tsx';

// 모바일 브라우저(특히 iOS Safari)의 두 손가락 핀치 확대 차단 ('화면 확대 허용' 설정이 켜져 있지 않을 때만)
if (typeof document !== 'undefined') {
  const isPinchZoomAllowed = () =>
    document.documentElement.classList.contains('allow-pinch-zoom');

  const preventMultiTouchZoom = (event: TouchEvent) => {
    if (isPinchZoomAllowed()) return;
    if (event.touches.length > 1) {
      event.preventDefault();
    }
  };
  const preventGestureZoom = (event: Event) => {
    if (isPinchZoomAllowed()) return;
    event.preventDefault();
  };

  document.addEventListener('touchstart', preventMultiTouchZoom, { passive: false });
  document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });
  document.addEventListener('gesturestart', preventGestureZoom, { passive: false });
  document.addEventListener('gesturechange', preventGestureZoom, { passive: false });
  document.addEventListener('gestureend', preventGestureZoom, { passive: false });
}

if (!import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
);
