// Installe le service worker qui permet d'ajouter l'application à l'écran
// d'accueil et de l'ouvrir sans réseau (voir public/sw.js).
//
// En développement il n'y a rien à servir hors ligne, et un service worker
// resté d'une visite précédente servirait de vieux fichiers par-dessus le
// serveur de Vite : on le retire au lieu de l'installer.
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return

  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => registrations.forEach((r) => r.unregister()))
      .catch(() => {})
    return
  }

  // Après le chargement de la page : l'installation ne dispute pas la bande
  // passante aux fichiers dont la page a besoin tout de suite.
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("service worker non installé :", err)
    })
  })
}
