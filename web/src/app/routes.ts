import { createBrowserRouter } from "react-router";
import HomePage from "./components/HomePage";
import GobbletGame from "./components/GobbletGame";
import JoinGame from "./components/JoinGame";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: HomePage,
  },
  {
    path: "/game",
    Component: GobbletGame,
  },
  {
    path: "/join",
    Component: JoinGame,
  },
], { basename: import.meta.env.BASE_URL });
