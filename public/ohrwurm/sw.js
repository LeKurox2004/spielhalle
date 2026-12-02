// Alter Ohrwurm-Service-Worker: räumt sich selbst weg
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));
