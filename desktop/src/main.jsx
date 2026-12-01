import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/base-v2.css";
import "./styles/pro-v3.css";
import { AppRoot } from "./core/legacy-v2.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppRoot />
  </StrictMode>
);
