// Läuft vor dem ersten Zeichnen, damit das helle Thema nicht erst dunkel aufblitzt.
try {
  if (localStorage.getItem("avatorium-design") === "light") document.documentElement.dataset.theme = "light";
} catch {
  // Ohne Speicherzugriff bleibt es beim dunklen Thema.
}
