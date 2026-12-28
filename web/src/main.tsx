import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/martian-mono/index.css";
import "./stil.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

const wurzel = document.getElementById("app");
if (wurzel) createRoot(wurzel).render(<StrictMode><App /></StrictMode>);
