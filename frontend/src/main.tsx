import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { forwardRef, lazy, StrictMode, Suspense, useEffect, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link as RouterLink, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { Shell } from "./components/Shell";
import { Loading } from "./components/ui";
import { api, useSession, type Me } from "./lib/api";
const Bounties = lazy(() => import("./pages/Bounties"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const Events = lazy(() => import("./pages/Events"));
import Login from "./pages/Login";
const NotFound = lazy(() => import("./pages/NotFound"));
const Overview = lazy(() => import("./pages/Overview"));
const Payouts = lazy(() => import("./pages/Payouts"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const Ships = lazy(() => import("./pages/Ships"));
const Tables = lazy(() => import("./pages/Tables"));
import "./styles.css";

const router = createBrowserRouter([
  {
    element: <Shell />,
    hydrateFallbackElement: <Loading />,
    children: [
      { path: "/", element: <Suspense fallback={<Loading />}><Overview /></Suspense> },
      { path: "/bounties", element: <Suspense fallback={<Loading />}><Bounties /></Suspense> },
      { path: "/payouts", element: <Suspense fallback={<Loading />}><Payouts /></Suspense> },
      { path: "/events", element: <Suspense fallback={<Loading />}><Events /></Suspense> },
      { path: "/events/:id", element: <Suspense fallback={<Loading />}><EventDetail /></Suspense> },
      { path: "/ships", element: <Suspense fallback={<Loading />}><Ships /></Suspense> },
      { path: "/tables", element: <Suspense fallback={<Loading />}><Tables /></Suspense> },
      { path: "/settings", element: <Suspense fallback={<Loading />}><SettingsPage /></Suspense> },
      { path: "*", element: <Suspense fallback={<Loading />}><NotFound /></Suspense> },
    ],
  },
]);

/** Astryx links go through the router, except API and auth URLs, which are real page loads. */
const AppLink = forwardRef<HTMLAnchorElement, ComponentProps<"a"> & { to?: string }>(function AppLink({ href, to, ...rest }, ref) {
  const target = to ?? href ?? "/";
  if (/^\/(api|auth|media)/.test(target) || /^[a-z]+:/i.test(target)) return <a ref={ref} href={target} {...rest} />;
  return <RouterLink ref={ref} to={target} {...rest} />;
});

function App() {
  const { me, setMe } = useSession();
  useEffect(() => {
    api.get<Me>("/api/me").then(setMe).catch(() => setMe({ user: null, perms: [], csrf: null, permissions: {} }));
  }, [setMe]);

  if (!me) return null;
  if (!me.user) return <Login />;
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Theme theme={neutralTheme}>
      <LinkProvider component={AppLink}>
        <App />
        <Toaster position="bottom-right" toastOptions={{
          style: {
            background: "var(--color-background-popover)", color: "var(--color-text-primary)",
            border: "1px solid var(--color-border-emphasized)", borderRadius: "var(--radius-container)", fontFamily: "inherit",
          },
          classNames: { description: "!text-secondary" },
        }} />
      </LinkProvider>
    </Theme>
  </StrictMode>,
);
