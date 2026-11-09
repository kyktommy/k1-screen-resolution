import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { App } from "./App";
import { FoldDevicePage } from "./FoldDevicePage";

const rootRoute = createRootRoute();

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: App,
});

const foldDeviceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/fold-device",
  component: FoldDevicePage,
});

const routeTree = rootRoute.addChildren([indexRoute, foldDeviceRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
