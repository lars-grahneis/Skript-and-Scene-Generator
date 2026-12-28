import { useEffect, useState } from "react";
import { dienst } from "@dienst";
import type { Status } from "../../shared/typen.ts";
import { merken } from "./hilfen.ts";
import { ProjektAnsicht } from "./ProjektAnsicht.tsx";
import { adresse, useRoute } from "./route.ts";
import { Start } from "./Start.tsx";

export function DesignUmschalter() {
  const [design, setze] = useState(() => (document.documentElement.dataset["theme"] === "light" ? "light" : "dark"));
  const wechsel = () => {
    const neu = design === "dark" ? "light" : "dark";
    document.documentElement.dataset["theme"] = neu;
    merken.setze("lokal", "design", neu);
    setze(neu);
  };
  return <button type="button" className="knopf leise" data-testid="design-umschalter" onClick={wechsel}>{design === "dark" ? "Hell" : "Dunkel"}<span className="nur-vorlesen">es Design einschalten</span></button>;
}

export const Fuss = () => (
  <footer className="fuss">
    <p>Lars Grahneis, Assistenzarzt Pathologie, Universitätsklinikum des Saarlandes (UKS), Homburg</p>
    <p>Privates Projekt, kein Angebot des UKS.</p>
  </footer>
);

export function App() {
  const route = useRoute();
  const [status, setzeStatus] = useState<Status | null>(null);

  useEffect(() => {
    dienst.status().then(setzeStatus, () => setzeStatus({ claude: { verfuegbar: false, version: null }, codex: { verfuegbar: false, version: null }, heygen: { schluesselVorhanden: false } }));
    // Die Demo beginnt an der Zeitleiste, die Projektliste liegt unter „#/“.
    if (dienst.startId && location.hash === "") location.replace(adresse(dienst.startId, "szenen"));
  }, []);

  return (
    <>
      {dienst.demo && (
        <p className="demo" data-testid="demo-hinweis">
          <strong>Demo.</strong> Ändern ist erlaubt und bleibt nur in diesem Tab. KI- und HeyGen-Aufrufe brauchen die lokale Version.
        </p>
      )}
      {route ? <ProjektAnsicht key={route.id} id={route.id} bereich={route.bereich} status={status} /> : <Start />}
    </>
  );
}
